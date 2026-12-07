import assert from "node:assert/strict";
import test from "node:test";
import { effectiveWorkspacePermissions } from "./messagingPolicy";

test("both collaborator roles receive messaging even when it was removed from saved permissions", () => {
  for (const role of ["COLLABORATOR", "EXECUTIVE_ASSISTANT_STRATEGIC_ADVISOR"]) {
    const saved = ["workspace:read"];
    assert.deepEqual(effectiveWorkspacePermissions(role, saved), ["workspace:read", "USE_INTERNAL_MESSAGING"]);
    assert.deepEqual(saved, ["workspace:read"]);
    assert.deepEqual(effectiveWorkspacePermissions(role, ["USE_INTERNAL_MESSAGING"]), ["USE_INTERNAL_MESSAGING"]);
  }
});

test("default messaging grants neither workspace access nor administrative privileges", () => {
  assert.deepEqual(effectiveWorkspacePermissions("COLLABORATOR", []), ["USE_INTERNAL_MESSAGING"]);
  assert.deepEqual(effectiveWorkspacePermissions("UNKNOWN", []), []);
  assert.deepEqual(effectiveWorkspacePermissions("ADMIN", ["MANAGE_USERS"]), ["MANAGE_USERS"]);
});
