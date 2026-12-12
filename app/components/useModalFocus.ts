"use client";

import { useEffect, useRef, type RefObject } from "react";

const modalStack: HTMLElement[] = [];
let previousBodyOverflow = "";
const focusableSelector = 'button, [href], input, select, textarea, summary, [tabindex]';

function available(element: HTMLElement) {
  return element.isConnected && !element.closest('[hidden], [inert]') &&
    element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden";
}

/** Contain keyboard focus in the topmost local dialog and restore its opener. */
export default function useModalFocus<T extends HTMLElement = HTMLDivElement>(
  active: boolean,
  onEscape: () => void,
  scopeKey?: string | null,
  returnFocusRef?: RefObject<HTMLElement | null>,
) {
  const ref = useRef<T>(null);
  const escapeRef = useRef(onEscape);
  useEffect(() => { escapeRef.current = onEscape; }, [onEscape]);

  useEffect(() => {
    const root = ref.current;
    if (!active || !root) return;
    const opener = returnFocusRef?.current ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    if (modalStack.length === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    modalStack.push(root);
    const isTop = () => modalStack[modalStack.length - 1] === root;
    const controls = () => Array.from(root.querySelectorAll<HTMLElement>(focusableSelector))
      .filter((element) => element.tabIndex >= 0 && !element.matches(":disabled") && available(element));
    const focusFirst = () => (controls()[0] ?? root).focus({ preventScroll: true });
    root.tabIndex = -1;
    focusFirst();

    const containFocus = (event: FocusEvent) => {
      if (isTop() && !root.contains(event.target as Node)) focusFirst();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTop() || event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        escapeRef.current();
      } else if (event.key === "Tab") {
        const items = controls();
        const first = items[0];
        const last = items[items.length - 1];
        const current = document.activeElement;
        if (!first || !root.contains(current) || (event.shiftKey ? current === first || current === root : current === last || current === root)) {
          event.preventDefault();
          (event.shiftKey ? last ?? root : first ?? root).focus({ preventScroll: true });
        }
      }
    };
    document.addEventListener("focusin", containFocus);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("focusin", containFocus);
      document.removeEventListener("keydown", onKeyDown);
      const index = modalStack.lastIndexOf(root);
      const wasTop = isTop();
      if (index >= 0) modalStack.splice(index, 1);
      if (modalStack.length === 0) document.body.style.overflow = previousBodyOverflow;
      const parent = modalStack[modalStack.length - 1];
      if (wasTop && opener && available(opener) && (!parent || parent.contains(opener))) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [active, scopeKey, returnFocusRef]);

  return ref;
}
