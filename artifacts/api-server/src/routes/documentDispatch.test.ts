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
      [3201, "ADMIN", ["workspace:read", "MANAGE_USERS", "MANAGE_PERMISSIONS", "USE_INTERNAL_MESSAGING"], true],
      [3202, "COLLABORATOR", ["workspace:read"], true],
      [3203, "COLLABORATOR", ["workspace:read"], true],
      [3204, "COLLABORATOR", ["workspace:read", "MANAGE_USERS"], true],
      [3205, "COLLABORATOR", [
        "workspace:read", "USE_INTERNAL_MESSAGING", "VIEW_ASSIGNED_DOCUMENTS", "VIEW_ASSIGNED_CASES",
        "VIEW_ASSIGNED_TASKS", "VIEW_EXECUTIVE_REQUESTS", "PARTICIPATE_IN_MEETINGS", "CAN_USE_VIDEO_CONFERENCE",
      ], false],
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
    const call = async (actor: number | null, path: string, body?: object, method?: string) => {
      const r = await fetch(`http://127.0.0.1:${port}${path}`, {
        method: method ?? (body ? "POST" : "GET"),
        headers: { "Content-Type": "application/json", ...(actor ? { cookie: `somiren_collaborator_session=${tokens.get(actor)}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const text = await r.text();
      return { status: r.status, data: text ? JSON.parse(text) as Record<string, any> : {} };
    };
    const endpoint = "/admin/document-management/documents/3201/dispatch";
    const input = { requestId: randomUUID(), expectedAssetId: null, instruction: "Review this test document", recipients: [{ collaboratorId: 3202 }, { collaboratorId: 3203 }, { collaboratorId: 3205 }], newTask: { title: "Review", priority: "high", dueAt: null } };
    assert.equal((await call(null, endpoint, input)).status, 401);
    assert.equal((await call(3202, endpoint, input)).status, 403);
    assert.equal((await call(3204, endpoint, input)).status, 403);
    for (const path of ["/admin/dashboard", "/admin/cases", "/admin/requests", "/admin/activity", "/admin/notifications", "/admin/security"]) {
      assert.equal((await call(3204, path)).status, 403, `Delegated user manager could access ${path}`);
    }
    assert.equal((await call(3204, "/admin/collaborators")).status, 200);
    assert.equal((await call(3204, "/admin/roles")).status, 200);
    assert.equal((await call(3201, endpoint, { ...input, expectedAssetId: randomUUID() })).status, 409);
    assert.equal((await call(3201, endpoint, { ...input, recipients: [{ collaboratorId: 3202 }, { collaboratorId: 3201 }] })).status, 400);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM workspace_document_assignments")).rows[0].n, 0);
    assert.equal((await call(3201, endpoint, { ...input, recipients: [{ collaboratorId: 3202, caseId: 3202 }] })).status, 409);
    assert.equal((await call(3201, endpoint, { ...input, newTask: undefined, recipients: [{ collaboratorId: 3202, taskId: 3202 }] })).status, 400);
    const queuedCase = await call(3201, "/admin/cases", {
      reference: "TEST-QUEUED", title: "Prepared case", summary: "Visible after reactivation", assigneeId: 3205,
    });
    assert.equal(queuedCase.status, 201, JSON.stringify(queuedCase.data));
    const queuedTask = await call(3201, "/admin/tasks", {
      assigneeId: 3205, caseId: queuedCase.data.case.id, title: "Prepared task", description: "Visible after reactivation",
    });
    assert.equal(queuedTask.status, 201, JSON.stringify(queuedTask.data));
    const simpleAssignment = await call(3201, "/admin/document-assignments", {
      collaboratorId: 3205, title: "Prepared while suspended", manualContent: "Visible after reactivation",
    });
    assert.equal(simpleAssignment.status, 201, JSON.stringify(simpleAssignment.data));
    const request = await call(3201, "/admin/requests", { assigneeId: 3205, title: "Prepared request" });
    assert.equal(request.status, 201, JSON.stringify(request.data));
    const blockedConversationAccess = await call(3205, "/workspace/conversations");
    assert.equal(blockedConversationAccess.status, 401, "Suspended recipients must not access messages");
    const conversation = await call(3201, "/admin/conversations", {
      collaboratorId: 3205, subject: "Prepared message", initialMessage: "Visible after reactivation",
    });
    assert.equal(conversation.status, 201, JSON.stringify(conversation.data));
    const future = new Date(Date.now() + 60 * 60 * 1000);
    const meeting = await call(3201, "/admin/meetings", {
      title: "Prepared meeting", startsAt: future.toISOString(), participantIds: [3205], authorizeVideoParticipants: true,
    });
    assert.equal(meeting.status, 201, JSON.stringify(meeting.data));
    const videoAuthorization = await call(3201, "/admin/video-authorizations", {
      meetingTitle: "Prepared video call", meetingUrl: "https://example.test/meeting",
      startsAt: future.toISOString(), expiresAt: new Date(future.getTime() + 60 * 60 * 1000).toISOString(),
      collaboratorIds: [3205],
    });
    assert.equal(videoAuthorization.status, 201, JSON.stringify(videoAuthorization.data));
    const [first, retry] = await Promise.all([call(3201, endpoint, input), call(3201, endpoint, input)]);
    assert.equal(first.status, 200, JSON.stringify(first.data));
    assert.equal(retry.status, 200, JSON.stringify(retry.data));
    assert.deepEqual(first.data, retry.data);
    assert.equal(first.data.deliveries.length, 3);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM workspace_document_assignments")).rows[0].n, 4);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM workspace_notifications")).rows[0].n, 10);
    const taskIds = first.data.deliveries.map((d: any) => d.taskId);
    const created = await pool.query("SELECT assignee_id,status FROM workspace_tasks WHERE id = ANY($1::int[]) ORDER BY assignee_id", [taskIds]);
    assert.deepEqual(created.rows, [{ assignee_id: 3202, status: "pending" }, { assignee_id: 3203, status: "pending" }, { assignee_id: 3205, status: "pending" }]);
    assert.equal((await call(3201, endpoint, { ...input, instruction: "Changed" })).status, 409);
    assert.equal((await pool.query("SELECT manual_content,case_id,task_id FROM workspace_documents WHERE id=3201")).rows[0].manual_content, "Approved source text");
    const received = await call(3202, "/workspace/documents/received");
    assert.equal(received.status, 200);
    const receivedText = JSON.stringify(received.data);
    assert.ok(receivedText.includes("TEST DOCUMENT"));
    assert.ok(!receivedText.includes(`"collaboratorId":3203`), "Recipients must not see another person's attribution");
    assert.equal((await call(3205, "/workspace/documents/received")).status, 401, "Suspended recipients must not access assigned documents");
    await pool.query("UPDATE collaborators SET is_active=true WHERE id=3205");
    const restoredToken = randomBytes(32).toString("hex");
    tokens.set(3205, restoredToken);
    await pool.query("INSERT INTO collaborator_sessions(collaborator_id,token_hash,expires_at) VALUES(3205,$1,NOW()+INTERVAL '1 hour')",
      [createHash("sha256").update(restoredToken).digest("hex")]);
    const restoredDocuments = await call(3205, "/workspace/documents/received");
    assert.equal(restoredDocuments.status, 200);
    assert.ok(JSON.stringify(restoredDocuments.data).includes("TEST DOCUMENT"), "Reactivated recipients must see their queued documents");
    const restoredConversations = await call(3205, "/workspace/conversations");
    assert.equal(restoredConversations.status, 200);
    assert.ok(JSON.stringify(restoredConversations.data).includes("Prepared message"), "Reactivated recipients must see queued messages");
    // Linking a document must not silently turn a read-only task into an editable one.
    await pool.query("UPDATE collaborators SET permissions='[\"workspace:read\"]'::jsonb WHERE id=3202");
    const linked = await call(3201, endpoint, { requestId: randomUUID(), expectedAssetId: null, instruction: "", recipients: [{ collaboratorId: 3202, taskId: 3201 }] });
    assert.equal(linked.status, 200);
    const perms = (await pool.query("SELECT permissions FROM collaborators WHERE id=3202")).rows[0].permissions;
    assert.ok(!perms.includes("MANAGE_ASSIGNED_TASKS"));

    // Replacing and deleting an assigned document sent by mistake.
    const assignmentId = simpleAssignment.data.assignment.id;
    assert.equal((await call(3202, `/admin/document-assignments/${assignmentId}`, { title: "Unauthorized" }, "PATCH")).status, 403);
    assert.equal((await call(3202, `/admin/document-assignments/${assignmentId}`, undefined, "DELETE")).status, 403);
    const invalidEmpty = await call(3201, `/admin/document-assignments/${assignmentId}`, { manualContent: "" }, "PATCH");
    assert.equal(invalidEmpty.status, 400);
    const replaced = await call(3201, `/admin/document-assignments/${assignmentId}`, {
      title: "Version corrigée", manualContent: "Contenu corrigé envoyé par la Direction", instruction: "Utiliser cette version",
    }, "PATCH");
    assert.equal(replaced.status, 200, JSON.stringify(replaced.data));
    assert.equal(replaced.data.document.title, "Version corrigée");
    assert.equal(replaced.data.assignment.instruction, "Utiliser cette version");
    const afterReplace = await call(3205, "/workspace/documents/received");
    assert.equal(afterReplace.status, 200);
    assert.ok(JSON.stringify(afterReplace.data).includes("Version corrigée"));
    assert.ok(!JSON.stringify(afterReplace.data).includes("Prepared while suspended"));

    const removed = await call(3201, `/admin/document-assignments/${assignmentId}`, undefined, "DELETE");
    assert.equal(removed.status, 204);
    assert.equal((await call(3201, `/admin/document-assignments/${assignmentId}`, undefined, "DELETE")).status, 404);
    const afterDelete = await call(3205, "/workspace/documents/received");
    assert.equal(afterDelete.status, 200);
    assert.ok(!JSON.stringify(afterDelete.data).includes("Version corrigée"));
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM workspace_documents WHERE id=$1", [simpleAssignment.data.document.id])).rows[0].n, 0);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await pool.end();
    if (previous === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previous;
  }
});
