import assert from "node:assert/strict";
import test from "node:test";
import {
  INITIAL_ADMIN_ACCOUNT_EMAIL,
  matchesInitialAdministrator,
  resolveAdminAccountEmail,
  resolveAdminLoginEmail,
  resolveAdminLoginPassword,
} from "./adminLoginConfig";

test("development admin login uses only its development password", () => {
  assert.equal(resolveAdminLoginPassword({
    NODE_ENV: "development",
    ADMIN_PASSWORD: "production-password",
    DEV_ADMIN_PASSWORD: "development-password",
  }), "development-password");
});

test("development admin login fails closed without a development password", () => {
  assert.equal(resolveAdminLoginPassword({
    NODE_ENV: "development",
    ADMIN_PASSWORD: "production-password",
  }), undefined);
});

test("production admin login keeps its existing password configuration", () => {
  assert.equal(resolveAdminLoginPassword({
    NODE_ENV: "production",
    ADMIN_PASSWORD: "production-password",
    DEV_ADMIN_PASSWORD: "development-password",
  }), "production-password");
});

test("configured administrator sign-in email aliases the protected initial account", () => {
  const env = {
    ADMIN_LOGIN_EMAIL: "SomirenUltime@Administrateur.com",
    NODE_ENV: "development",
    DEV_ADMIN_PASSWORD: "development-only-example",
  };

  assert.equal(resolveAdminLoginEmail(env), "somirenultime@administrateur.com");
  assert.equal(resolveAdminAccountEmail("somirenultime@administrateur.com", env), INITIAL_ADMIN_ACCOUNT_EMAIL);
  assert.equal(resolveAdminAccountEmail("admin@somiren.local", env), undefined);
  assert.equal(resolveAdminAccountEmail("someone@example.test", env), "someone@example.test");
});

test("common sign-in preserves only the original uninitialised administrator credential", () => {
  const initial = { email: "admin@somiren.local", role: "ADMIN", passwordHash: null };
  const env = { NODE_ENV: "development", DEV_ADMIN_PASSWORD: "development-only-example", ADMIN_PASSWORD: "production-only-example" };
  assert.equal(matchesInitialAdministrator(initial, "development-only-example", env), true);
  assert.equal(matchesInitialAdministrator(initial, "production-only-example", env), false);
  assert.equal(matchesInitialAdministrator(initial, "incorrect", env), false);
  assert.equal(matchesInitialAdministrator({ ...initial, role: "COLLABORATOR" }, "development-only-example", env), false);
  assert.equal(matchesInitialAdministrator({ ...initial, email: "named-admin@example.test" }, "development-only-example", env), false);
  assert.equal(matchesInitialAdministrator({ ...initial, passwordHash: "existing-hash" }, "development-only-example", env), false);
  assert.equal(matchesInitialAdministrator(initial, "", { NODE_ENV: "production", DEV_ADMIN_PASSWORD: "unused" }), false);
});
