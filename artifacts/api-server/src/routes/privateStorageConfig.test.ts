import assert from "node:assert/strict";
import test from "node:test";
import { resolvePrivateStorageConfig } from "./privateStorageConfig";

test("non-production storage uses only the dedicated development project", () => {
  assert.deepEqual(resolvePrivateStorageConfig({
    NODE_ENV: "development",
    SUPABASE_URL: "https://production.example",
    SUPABASE_SECRET_KEY: "production-key",
    SUPABASE_DEV_URL: "https://development.example/",
    SUPABASE_DEV_SECRET_KEY: "development-key",
  }), { baseUrl: "https://development.example", secret: "development-key" });
});

test("non-production storage fails closed instead of falling back to production credentials", () => {
  assert.equal(resolvePrivateStorageConfig({
    NODE_ENV: "development",
    SUPABASE_URL: "https://production.example",
    SUPABASE_SECRET_KEY: "production-key",
  }), undefined);
});

test("production storage keeps its existing production configuration", () => {
  assert.deepEqual(resolvePrivateStorageConfig({
    NODE_ENV: "production",
    SUPABASE_URL: "https://production.example/",
    SUPABASE_SECRET_KEY: "production-key",
    SUPABASE_DEV_URL: "https://development.example",
    SUPABASE_DEV_SECRET_KEY: "development-key",
  }), { baseUrl: "https://production.example", secret: "production-key" });
});
