import assert from "node:assert/strict";
import test from "node:test";
import { resolveAdminLoginPassword } from "./adminLoginConfig";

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
