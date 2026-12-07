import assert from "node:assert/strict";
import test from "node:test";
import { canAccessAdministration, privateEntry } from "./private-entry";

test("private entry follows existing role and delegated account-management permissions", () => {
  assert.equal(privateEntry({ role: "ADMIN", permissions: [] }), "/admin");
  assert.equal(privateEntry({ role: "COLLABORATOR", permissions: ["MANAGE_USERS"] }), "/admin");
  assert.equal(privateEntry({ role: "COLLABORATOR", permissions: ["MANAGE_PERMISSIONS"] }), "/admin");
  assert.equal(privateEntry({ role: "EXECUTIVE_ASSISTANT_STRATEGIC_ADVISOR", permissions: ["workspace:write"] }), "/espace-collaborateur");
  assert.equal(canAccessAdministration({ role: "COLLABORATOR", permissions: ["workspace:read", "MANAGE_ASSIGNED_TASKS"] }), false);
});
