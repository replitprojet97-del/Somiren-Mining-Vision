import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import { createJsonBodyParser, jsonBodyErrorHandler } from "./requestBody";

test("only authenticated administration document routes receive the larger JSON allowance", async () => {
  const app = express();
  let authorized = 0;
  app.use(createJsonBodyParser((req, res, next) => {
    authorized++;
    if (req.get("x-unit-admin") !== "yes") { res.status(403).json({ error: "Forbidden" }); return; }
    next();
  }), jsonBodyErrorHandler);
  app.post("/{*path}", (req, res) => { res.json({ length: req.body.value?.length ?? 0 }); });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = (server.address() as { port: number }).port;
  try {
    const call = async (path: string, body: string, admin = false) => {
      const r = await fetch(`http://127.0.0.1:${port}${path}`, { method: "POST", headers: {
        "Content-Type": "application/json", ...(admin ? { "x-unit-admin": "yes" } : {}),
      }, body });
      return { status: r.status, data: await r.json() as { length?: number; error?: string } };
    };
    const large = JSON.stringify({ value: "é".repeat(50000) });
    assert.equal((await call("/api/auth/login", large, true)).status, 413);
    assert.equal(authorized, 0, "Ordinary requests must not use the document authentication branch");
    for (const path of ["/api/admin/document-management/templates/2/render?format=pdf", "/api/admin/document-management/documents/generated", "/api/admin/document-assignments"]) {
      assert.equal((await call(path, large)).status, 403);
      const result = await call(path, large, true);
      assert.equal(result.status, 200);
      assert.equal(result.data.length, 50000);
    }
    assert.equal((await call("/api/admin/document-management/templates/2/render", JSON.stringify({ value: "a".repeat(1100000) }), true)).status, 413);
    const malformed = await call("/api/admin/document-management/templates/2/render", "{bad-json", true);
    assert.equal(malformed.status, 400);
    assert.ok(malformed.data.error?.includes("JSON"));
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
