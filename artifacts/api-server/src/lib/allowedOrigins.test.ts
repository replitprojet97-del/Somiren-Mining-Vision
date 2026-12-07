import assert from "node:assert/strict";
import test from "node:test";
import { createOriginPolicy } from "./allowedOrigins";

test("production origins are exact and local development cannot leak into production", () => {
  const allow = createOriginPolicy({ extraOrigins: " https://frontend.example.test , ", developmentDomains: ["owned.replit.dev"] });
  for (const origin of ["https://somiren.com", "https://www.somiren.com", "https://frontend.example.test"]) assert.ok(allow(origin));
  for (const origin of ["http://localhost", "https://owned.replit.dev", "https://somiren.com.evil.test", "https://evil.test/somiren.com", "null", "https://somiren.com/path", "https://user:password@somiren.com"]) assert.ok(!allow(origin), origin);
});

test("development trusts this workspace, not arbitrary Replit apps or localhost substrings", () => {
  const allow = createOriginPolicy({ development: true, developmentDomains: ["owned.replit.dev,owned-2.replit.dev"] });
  for (const origin of ["http://localhost", "http://localhost:26247", "http://127.0.0.1", "http://[::1]:8080", "https://owned.replit.dev", "https://owned-2.replit.dev"]) assert.ok(allow(origin), origin);
  for (const origin of ["https://other.replit.dev", "https://other.replit.app", "https://localhost.evil.test", "https://evil.test/localhost", "http://owned.replit.dev", "https://owned.replit.dev:444", "https://owned.replit.dev/", "file://localhost"]) assert.ok(!allow(origin), origin);
});
