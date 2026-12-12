import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";

// Exercise the actual hook's DOM event handling without adding a test library.
function harness() {
  type FakeEvent = { target?: Element; key?: string; shiftKey?: boolean; defaultPrevented?: boolean; preventDefault?: () => void; stopPropagation?: () => void };
  type Listener = (event: FakeEvent) => void;
  type Cleanup = void | (() => void);
  const listeners = new Map<string, Set<Listener>>();
  const doc = { body: { style: { overflow: "auto" } }, activeElement: null as Element | null,
    addEventListener(type: string, fn: Listener) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type)!.add(fn); },
    removeEventListener(type: string, fn: Listener) { listeners.get(type)?.delete(fn); } };
  function fire(type: string, event: FakeEvent) { for (const fn of [...(listeners.get(type) ?? [])]) fn(event); }
  class Element {
    isConnected = true; tabIndex = 0; hidden = false; disabled = false; children: Element[] = [];
    closest() { return this.hidden ? this : null; }
    getClientRects() { return this.hidden ? [] : [{}]; }
    matches() { return this.disabled; }
    contains(element: Element): boolean { return element === this || this.children.some(child => child.contains(element)); }
    querySelectorAll() { return this.children; }
    focus() { doc.activeElement = this; fire("focusin", { target: this }); }
  }
  let effects: Array<() => Cleanup> = [];
  const exports = {} as {
    default: (active: boolean, close: () => void, scopeKey?: string, returnFocusRef?: { current: Element }) => { current: Element | null };
  };
  const compiled = ts.transpileModule(readFileSync(new URL("../app/components/useModalFocus.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  runInNewContext(compiled, { exports, document: doc, HTMLElement: Element,
    getComputedStyle: () => ({ visibility: "visible" }),
    require: () => ({ useRef: (current: unknown) => ({ current }), useEffect: (effect: () => Cleanup) => effects.push(effect) }),
  });
  function mount(root: Element, close = () => {}, returnFocusTo?: Element) {
    effects = [];
    const ref = exports.default(true, close, undefined, returnFocusTo ? { current: returnFocusTo } : undefined);
    ref.current = root;
    const cleanup = effects.map(effect => effect()).filter((fn): fn is () => void => typeof fn === "function");
    return () => cleanup.forEach(fn => fn());
  }
  function key(key: string, shiftKey = false) {
    const event = { key, shiftKey, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} };
    fire("keydown", event);
    return event;
  }
  return { Element, doc, mount, key };
}

test("modal focus wraps in both directions, excludes hidden/disabled controls and restores the opener", () => {
  const { Element, doc, mount, key } = harness();
  const opener = new Element(), root = new Element(), first = new Element(), last = new Element(), hidden = new Element(), disabled = new Element();
  hidden.hidden = true; disabled.disabled = true; root.children = [hidden, first, last, disabled]; opener.focus();
  const unmount = mount(root);
  assert.equal(doc.activeElement, first);
  assert.equal(doc.body.style.overflow, "hidden");
  key("Tab", true); assert.equal(doc.activeElement, last);
  key("Tab"); assert.equal(doc.activeElement, first);
  opener.focus(); assert.equal(doc.activeElement, first);
  unmount(); assert.equal(doc.activeElement, opener);
  assert.equal(doc.body.style.overflow, "auto");
});

test("nested review handles Escape alone, restores its inbox trigger, and keeps the parent trap active", () => {
  const { Element, doc, mount, key } = harness();
  const opener = new Element(), inbox = new Element(), trigger = new Element(), review = new Element(), close = new Element();
  inbox.children = [trigger]; review.children = [close]; opener.focus();
  let parentCloses = 0, reviewCloses = 0;
  const closeInbox = mount(inbox, () => { parentCloses++; });
  const closeReview = mount(review, () => { reviewCloses++; });
  assert.equal(doc.activeElement, close);
  trigger.focus(); assert.equal(doc.activeElement, close);
  key("Escape"); assert.equal(reviewCloses, 1); assert.equal(parentCloses, 0);
  closeReview(); assert.equal(doc.activeElement, trigger); assert.equal(doc.body.style.overflow, "hidden");
  opener.focus(); assert.equal(doc.activeElement, trigger);
  closeInbox(); assert.equal(doc.activeElement, opener); assert.equal(doc.body.style.overflow, "auto");
});

test("empty dialogs retain keyboard focus and removed openers are not refocused", () => {
  const { Element, doc, mount, key } = harness();
  const opener = new Element(), root = new Element(); opener.focus();
  const unmount = mount(root); assert.equal(doc.activeElement, root);
  assert.equal(key("Tab").defaultPrevented, true); assert.equal(doc.activeElement, root);
  opener.isConnected = false; unmount(); assert.notEqual(doc.activeElement, opener);
});

test("a nested form restores its trigger even when the parent is hidden on entry", () => {
  const { Element, doc, mount } = harness();
  const external = new Element(), focus = new Element(), headingAction = new Element();
  const trigger = new Element(), form = new Element(), close = new Element();
  focus.children = [headingAction, trigger];
  form.children = [close];
  external.focus();
  const closeFocus = mount(focus);
  trigger.hidden = true;
  const closeForm = mount(form, undefined, trigger);
  assert.equal(doc.activeElement, close);
  trigger.hidden = false;
  closeForm();
  assert.equal(doc.activeElement, trigger);
  closeFocus();
  assert.equal(doc.activeElement, external);
});
