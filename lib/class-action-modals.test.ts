import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const dirname = path.dirname(fileURLToPath(import.meta.url));

function source(relativePath: string) {
  return fs.readFileSync(path.join(dirname, relativePath), "utf8");
}

test("classroom actions use direct shared modals instead of an embedded dashboard", () => {
  const header = source("../app/components/OasisHeader.tsx");
  const modals = source("../app/components/ClassActionModals.tsx");

  assert.match(header, /<ClassActionModals/);
  assert.doesNotMatch(header, /embeddedPanelHref|<iframe|Opening…/);
  assert.match(modals, /function ObservationModal/);
  assert.match(modals, /<TeacherNoteModal/);
  assert.match(modals, /function FocusModal/);
  assert.match(modals, /createPortal/);
  assert.match(modals, /document\.body/);
  assert.match(modals, /closeModalOnBackdropPress/);
  assert.match(modals, /useModalFocus/);
});

test("Today’s Focus keeps the detailed daily teaching flow", () => {
  const modals = source("../app/components/ClassActionModals.tsx");
  const wholeClass = source("../app/components/WholeClassDailyFocus.tsx");

  assert.match(modals, /<WholeClassDailyFocus/);
  assert.match(source("../app/page.tsx"), /<WholeClassDailyFocus/);
  assert.match(wholeClass, /Whole-class daily focus/);
  assert.match(wholeClass, /3–5 minutes/);
  assert.match(wholeClass, /Why OASIS chose this/);
  assert.match(modals, /Choose an option for today/);
  assert.match(modals, /Why this priority &amp; framework link/);
  assert.match(modals, /Journal observation/);
  assert.match(modals, /Quick teacher note/);
});

test("the shared modal context is small, scoped and reused across navigation", () => {
  const modals = source("../app/components/ClassActionModals.tsx");
  const route = source("../app/api/class-actions/context/route.ts");

  assert.match(modals, /let cachedContext: ClassActionContext \| null = null/);
  assert.match(modals, /if \(!force && cachedContext\) return cachedContext/);
  assert.match(modals, /fetch\("\/api\/class-actions\/context"/);
  assert.match(route, /getCurrentWorkspaceContext\(\)/);
  assert.match(route, /\.eq\("school_id", context\.schoolId\)/);
  assert.match(route, /\.eq\("workspace_id", context\.workspaceId\)/);
  assert.match(route, /\.eq\("review_status", "confirmed"\)/);
  assert.match(route, /Cache-Control": "private, no-store"/);
});

test("an Observe priority keeps its area, statement and activity on the same framework objective", () => {
  const route = source("../app/api/class-actions/context/route.ts");

  assert.match(
    route,
    /const frameworkStatement =\s*statement\?\.text \|\|\s*\(latestStatementBelongsToSelectedArea/
  );
  assert.match(
    route,
    /latest\?\.match\.strand === selectedArea\?\.name/
  );
  assert.doesNotMatch(
    route,
    /latestStatement\?\.statementText \|\| statement\?\.text/
  );
});

test("observation capture and retry hand processing off to the server", () => {
  const modals = source("../app/components/ClassActionModals.tsx");
  const page = source("../app/page.tsx");
  const inbox = source("../app/components/ObservationInboxModal.tsx");
  const route = source("../app/api/observation-inbox/route.ts");

  assert.match(modals, /fetch\("\/api\/observation-inbox", \{/);
  assert.doesNotMatch(modals, /fetch\("\/api\/analyse-observation"/);
  const quickCapture = page.slice(page.indexOf("async function saveQuickObservationToInbox()"));
  assert.doesNotMatch(quickCapture.slice(0, quickCapture.indexOf("\n}")), /fetch\("\/api\/analyse-observation"/);
  assert.match(inbox, /action: "processing_retry"/);
  assert.doesNotMatch(inbox, /fetch\("\/api\/analyse-observation"/);
  assert.match(route, /after\(async \(\) => \{[\s\S]*?runObservationAnalysisJobs\(ids\)/);
  assert.match(modals, /oasis:observation-inbox-updated/);
});


test("observation analysis discards next steps if no learner evidence match survives validation", () => {
  const analyzer = source("./analyse-observation-server.ts");
  assert.match(analyzer, /OBSERVATION_ANALYSIS_MODEL \|\| "gpt-5\.4"/);
  assert.match(analyzer, /const frameworkMatches = validateFrameworkMatches\(rawAnalysis.frameworkMatches, learner.id\);\s*const nextSteps =\s*frameworkMatches.length > 0 && Array.isArray\(rawAnalysis.nextSteps\)/);
});
