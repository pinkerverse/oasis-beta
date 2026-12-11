import assert from "node:assert/strict";
import test from "node:test";

import { safeAuthNextPath } from "./auth-redirect.ts";

test("preserves school, beta, recovery and existing internal destinations", () => {
  for (const path of [
    "/",
    "/accept-invitation",
    "/accept-invitation?kind=beta",
    "/reset-password",
    "/settings?section=team#invitations",
  ]) {
    assert.equal(safeAuthNextPath(path, "/"), path);
  }
});

test("rejects external destinations including URL parser normalisation bypasses", () => {
  for (const path of [
    "https://outside.example",
    "//outside.example",
    "/\\outside.example",
    "/\t/outside.example",
    "/\n/outside.example",
    "/\r/outside.example",
    "javascript:alert(1)",
    " /accept-invitation",
    "accept-invitation",
    "",
    null,
  ]) {
    for (const fallback of ["/", "/accept-invitation", "/reset-password"]) {
      const result = safeAuthNextPath(path, fallback);
      assert.equal(result, fallback, JSON.stringify(path));
      assert.equal(new URL(result, "https://useoasis.app").origin, "https://useoasis.app");
    }
  }
});

test("rejects an attack after decoding the callback query parameter once", () => {
  for (const encoded of ["%2F%5Coutside.example", "%2F%09%2Foutside.example"]) {
    const request = new URL(`https://useoasis.app/auth/confirm?next=${encoded}`);
    assert.equal(safeAuthNextPath(request.searchParams.get("next"), "/accept-invitation"), "/accept-invitation");
  }
});
