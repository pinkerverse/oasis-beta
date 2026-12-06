import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

// Exercise the actual dashboard effect with deferred, read-only API responses.
// No browser session, production records or added test dependencies are needed.
const source = ts.createSourceFile("page.tsx", readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let loader = "";
const displayExpressions: string[] = [];
function visit(node: ts.Node) {
  if (ts.isCallExpression(node) && node.expression.getText(source) === "useEffect" && node.arguments[0]?.getText(source).includes("async function loadLearnerObservations()")) {
    loader = node.arguments[0].getText(source);
  }
  if (ts.isVariableDeclaration(node) && ["learnerEvidencePending", "learnerEvidenceFailed", "learnerEvidenceReady"].includes(node.name.getText(source))) {
    displayExpressions.push(`const ${node.getText(source)};`);
  }
  ts.forEachChild(node, visit);
}
visit(source);
assert.ok(loader, "Dashboard evidence loader must exist");
const display = new Function("selectedChildren", "learnerEvidenceLoad", "learnerEvidenceRefreshKey", `const showLearnerOverview = selectedChildren.length === 1; ${displayExpressions.join("\n")} return { pending: learnerEvidencePending, failed: learnerEvidenceFailed, ready: learnerEvidenceReady };`);

function fixture() {
  const state = {
    observations: [] as Array<{ id: string }>,
    sources: { teacherNotes: [] as Array<{ id: string }> },
    baseline: null as { id: string } | null,
    load: { status: "idle" } as { status: string } | null,
    snapshot: "Baseline",
  };
  const requests: Array<{ url: string; signal: AbortSignal; resolve: (response: unknown) => void; reject: (error: Error) => void }> = [];
  const mocks = {
    selectedChildren: ["learner-a"], learnerEvidenceRefreshKey: 0, AbortController,
    console: { error() {} },
    setLearnerObservations: (value: typeof state.observations) => { state.observations = value; },
    setLearnerOverviewSources: (value: typeof state.sources) => { state.sources = value; },
    setLearnerBaseline: (value: typeof state.baseline) => { state.baseline = value; },
    setLearnerEvidenceLoad: (value: typeof state.load) => { state.load = value; },
    setSnapshotFrom: (update: (current: string) => string) => { state.snapshot = update("Baseline"); },
    fetch: (url: string, options: { signal: AbortSignal; method?: string }) => {
      assert.equal(options.method, undefined, "Evidence loading must only read");
      return new Promise((resolve, reject) => requests.push({ url, signal: options.signal, resolve, reject }));
    },
  };
  const code = ts.transpileModule(`return (${loader})();`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const cleanup = new Function(...Object.keys(mocks), code)(...Object.values(mocks));
  function respond(index: number, body: unknown, ok = true) {
    requests[index].resolve({ ok, json: async () => body });
  }
  return { state, requests, cleanup, respond };
}
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

test("first selection, learner switch and retry cannot show old or empty progress", () => {
  const ready = { learnerId: "learner-a", refreshKey: 0, status: "ready" };
  for (const [ids, load, key] of [[["learner-a"], null, 0], [["learner-b"], ready, 0], [["learner-a"], ready, 1]] as const) {
    assert.deepEqual(display(ids, load, key), { pending: true, failed: false, ready: false });
  }
});

test("progress waits for journal, private evidence AND baseline before rendering", async () => {
  const f = fixture();
  assert.equal(f.requests.length, 3);
  f.respond(0, { entries: [{ id: "observation" }] });
  f.respond(1, { teacherNotes: [{ id: "note" }] });
  await settle();
  assert.equal(f.state.load?.status, "loading");
  f.respond(2, { baseline: { id: "baseline" } });
  await settle();
  assert.equal(f.state.load?.status, "ready");
  assert.equal(f.state.observations[0].id, "observation");
  assert.equal(f.state.sources.teacherNotes[0].id, "note");
  assert.equal(f.state.baseline?.id, "baseline");
});

test("successful empty evidence is distinct from any failed source", async () => {
  const empty = fixture();
  empty.respond(0, { entries: [] }); empty.respond(1, {}); empty.respond(2, { baseline: null });
  await settle();
  assert.equal(empty.state.load?.status, "ready");
  assert.deepEqual(empty.state.observations, []);
  for (let failedSource = 0; failedSource < 3; failedSource++) {
    const f = fixture();
    for (let index = 0; index < 3; index++) f.respond(index, {}, index !== failedSource);
    await settle();
    assert.deepEqual(display(["learner-a"], f.state.load, 0), { pending: false, failed: true, ready: false });
  }
});

test("network failure gives a retryable error; late cancelled responses cannot replace the selected learner", async () => {
  const failed = fixture();
  failed.requests[0].reject(new Error("Network unavailable"));
  await settle();
  assert.equal(failed.state.load?.status, "error");
  const cancelled = fixture();
  cancelled.cleanup();
  assert.ok(cancelled.requests.every((request) => request.signal.aborted));
  cancelled.respond(0, { entries: [{ id: "old-learner-record" }] });
  cancelled.respond(1, {}); cancelled.respond(2, { baseline: null });
  await settle();
  assert.deepEqual(cancelled.state.observations, []);
  assert.notEqual(cancelled.state.load?.status, "ready");
});
