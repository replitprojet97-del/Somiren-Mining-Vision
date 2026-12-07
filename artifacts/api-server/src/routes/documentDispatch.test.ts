import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";

const testUrl = process.env.TEST_DATABASE_URL;
const disposable = testUrl && (() => {
  const url = new URL(testUrl);
  return ["localhost", "127.0.0.1", "::1"].includes(url.hostname) && url.pathname === "/postgres";
})();

test("document dispatch is atomic, private, version-checked and idempotent", {
  skip: !disposable && "Requires a disposable local TEST_DATABASE_URL",
}, async () => {
  const schema = `documents_${randomBytes(8).toString("hex")}`;
  const url = new URL(testUrl!);
  url.searchParams.set("options", `-csearch_path=${schema}`);
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = url.toString();
  const { pool } = await import("@workspace/db");
  let server: ReturnType<ReturnType<typeof express>["listen"]> | undefined;
  try {
    await pool.query(`CREATE SCHEMA "${schema}"`);
    const migration = spawnSync("pnpm", ["--filter", "@workspace/scripts", "exec", "tsx", "../lib/db/src/migrate.ts"], {
      cwd: process.cwd(), env: { ...process.env, NODE_ENV: "development", NURIA_EMAIL: "", ADMIN_PASSWORD: "" }, encoding: "utf8",
    });
    assert.equal(migration.status, 0, migration.stderr);
    const tokens = new Map<number, string>();
    for (const [id, role, permissions, active] of [
      [3201, "ADMIN", ["workspace:read", "MANAGE_USERS", "MANAGE_PERMISSIONS"], true],
      [3202, "COLLABORATOR", ["workspace:read"], true],
      [3203, "COLLABORATOR", ["workspace:read"], true],
      [3204, "COLLABORATOR", ["workspace:read", "MANAGE_USERS"], true],
      [3205, "COLLABORATOR", ["workspace:read"], false],
    ] as const) {
      await pool.query("INSERT INTO collaborators(id,email,full_name,role,permissions,is_active) VALUES($1,$2,$3,$4,$5,$6)",
        [id, `document-${id}@example.test`, `Test ${id}`, role, JSON.stringify(permissions), active]);
      const token = randomBytes(32).toString("hex");
      tokens.set(id, token);
      await pool.query("INSERT INTO collaborator_sessions(collaborator_id,token_hash,expires_at) VALUES($1,$2,NOW()+INTERVAL '1 hour')", [id, createHash("sha256").update(token).digest("hex")]);
    }
    await pool.query(`INSERT INTO workspace_cases(id,reference,title,summary,assignee_id,status) VALUES
      (3201,'TEST-OPEN','Open case','Test',3202,'in_progress'),(3202,'TEST-CLOSED','Closed case','Test',3202,'completed');
      INSERT INTO workspace_tasks(id,title,description,assignee_id,case_id,status) VALUES
      (3201,'Existing task','Test',3202,3201,'in_progress'),(3202,'Other task','Test',3203,NULL,'pending');
      INSERT INTO workspace_documents(id,title,manual_content,uploaded_by_id) VALUES(3201,'TEST DOCUMENT','Approved source text',3201);`);
    const [{ default: dispatch }, { default: admin }, { default: workspace }] = await Promise.all([
      import("./documentDispatch"), import("./adminWorkspace"), import("./workspace"),
    ]);
    const app = express();
    app.use(express.json(), cookieParser(), dispatch, admin, workspace);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const port = (server.address() as { port: number }).port;
    const call = async (actor: number | null, path: string, body?: object) => {
      const r = await fetch(`http://127.0.0.1:${port}${path}`, {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json", ...(actor ? { cookie: `somiren_collaborator_session=${tokens.get(actor)}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: r.status, data: await r.json() as Record<string, any> };
    };
    const endpoint = "/admin/document-management/documents/3201/dispatch";
    const input = { requestId: randomUUID(), expectedAssetId: null, instruction: "Review this test document", recipients: [{ collaboratorId: 3202 }, { collaboratorId: 3203 }], newTask: { title: "Review", priority: "high", dueAt: null } };
    assert.equal((await call(null, endpoint, input)).status, 401);
    assert.equal((await call(3202, endpoint, input)).status, 403);
    assert.equal((await call(3204, endpoint, input)).status, 403);
    for (const path of ["/admin/dashboard", "/admin/cases", "/admin/requests", "/admin/activity", "/admin/notifications", "/admin/security"]) {
      assert.equal((await call(3204, path)).status, 403, `Delegated user manager could access ${path}`);
    }
    assert.equal((await call(3204, "/admin/collaborators")).status, 200);
    assert.equal((await call(3204, "/admin/roles")).status, 200);
    assert.equal((await call(3201, endpoint, { ...input, expectedAssetId: randomUUID() })).status, 409);
    assert.equal((await call(3201, endpoint, { ...input, recipients: [{ collaboratorId: 3202 }, { collaboratorId: 3205 }] })).status, 400);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM workspace_document_assignments")).rows[0].n, 0);
    assert.equal((await call(3201, endpoint, { ...input, recipients: [{ collaboratorId: 3202, caseId: 3202 }] })).status, 409);
    assert.equal((await call(3201, endpoint, { ...input, newTask: undefined, recipients: [{ collaboratorId: 3202, taskId: 3202 }] })).status, 400);
    const [first, retry] = await Promise.all([call(3201, endpoint, input), call(3201, endpoint, input)]);
    assert.equal(first.status, 200, JSON.stringify(first.data));
    assert.equal(retry.status, 200, JSON.stringify(retry.data));
    assert.deepEqual(first.data, retry.data);
    assert.equal(first.data.deliveries.length, 2);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM workspace_document_assignments")).rows[0].n, 2);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM workspace_notifications")).rows[0].n, 2);
    const taskIds = first.data.deliveries.map((d: any) => d.taskId);
    const created = await pool.query("SELECT assignee_id,status FROM workspace_tasks WHERE id = ANY($1::int[]) ORDER BY assignee_id", [taskIds]);
    assert.deepEqual(created.rows, [{ assignee_id: 3202, status: "pending" }, { assignee_id: 3203, status: "pending" }]);
    assert.equal((await call(3201, endpoint, { ...input, instruction: "Changed" })).status, 409);
    assert.equal((await pool.query("SELECT manual_content,case_id,task_id FROM workspace_documents WHERE id=3201")).rows[0].manual_content, "Approved source text");
    const received = await call(3202, "/workspace/documents/received");
    assert.equal(received.status, 200);
    const receivedText = JSON.stringify(received.data);
    assert.ok(receivedText.includes("TEST DOCUMENT"));
    assert.ok(!receivedText.includes(`"collaboratorId":3203`), "Recipients must not see another person's attribution");
    // Linking a document must not silently turn a read-only task into an editable one.
    await pool.query("UPDATE collaborators SET permissions='[\"workspace:read\"]'::jsonb WHERE id=3202");
    const linked = await call(3201, endpoint, { requestId: randomUUID(), expectedAssetId: null, instruction: "", recipients: [{ collaboratorId: 3202, taskId: 3201 }] });
    assert.equal(linked.status, 200);
    const perms = (await pool.query("SELECT permissions FROM collaborators WHERE id=3202")).rows[0].permissions;
    assert.ok(!perms.includes("MANAGE_ASSIGNED_TASKS"));
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await pool.end();
    if (previous === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previous;
  }
});
