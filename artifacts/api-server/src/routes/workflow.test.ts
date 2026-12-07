import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import { actionNeedsMessage, nextWorkflowStatus, workflowActions, workflowState } from "../lib/workflowPolicy";

test("workflow policy preserves legacy states and separates submission from validation", () => {
  assert.equal(workflowState("todo"), "pending");
  assert.equal(workflowState("active"), "in_progress");
  assert.deepEqual(workflowActions("todo", false), ["accept", "clarify"]);
  assert.deepEqual(workflowActions("completed", false), []);
  assert.deepEqual(workflowActions("submitted", true), ["validate", "revise"]);
  assert.equal(nextWorkflowStatus("submit"), "submitted");
  assert.equal(nextWorkflowStatus("answer"), "pending");
  assert.ok(actionNeedsMessage("revise"));
});

const testUrl = process.env.TEST_DATABASE_URL;
const disposable = testUrl && (() => {
  const url = new URL(testUrl);
  return ["localhost", "127.0.0.1", "::1"].includes(url.hostname) && url.pathname === "/postgres";
})();

test("task and case lifecycle, authorization, notifications, legacy preservation and concurrency", {
  skip: !disposable && "Requires a disposable local TEST_DATABASE_URL",
}, async t => {
  const schema = `workflow_${randomBytes(8).toString("hex")}`;
  const url = new URL(testUrl!);
  url.searchParams.set("options", `-csearch_path=${schema}`);
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = url.toString();
  const { pool } = await import("@workspace/db");
  let server: ReturnType<ReturnType<typeof express>["listen"]> | undefined;
  const migrate = () => {
    const result = spawnSync("pnpm", ["--filter", "@workspace/scripts", "exec", "tsx", "../lib/db/src/migrate.ts"], {
      cwd: process.cwd(), env: { ...process.env, NODE_ENV: "development", NURIA_EMAIL: "", ADMIN_PASSWORD: "" }, encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
  };
  try {
    await pool.query(`CREATE SCHEMA "${schema}"`);
    migrate();
    const permissions = ["workspace:read", "workspace:write", "VIEW_ASSIGNED_TASKS", "MANAGE_ASSIGNED_TASKS", "VIEW_ASSIGNED_CASES", "MANAGE_ASSIGNED_CASES"];
    for (const [id, role, perms, active] of [
      [901, "EXECUTIVE_ASSISTANT_STRATEGIC_ADVISOR", permissions, true],
      [902, "ADMIN", ["workspace:read"], true],
      [903, "COLLABORATOR", permissions, true],
      [904, "COLLABORATOR", ["workspace:read", "VIEW_ASSIGNED_TASKS"], true],
      [905, "COLLABORATOR", permissions, false],
      [906, "COLLABORATOR", ["workspace:read", "MANAGE_USERS"], true],
      [907, "COLLABORATOR", permissions, false],
    ] as const) {
      await pool.query("INSERT INTO collaborators(id,email,full_name,role,permissions,password_hash,is_active) VALUES($1,$2,$3,$4,$5,'unused',$6)", [id, `workflow-${id}@example.test`, `Test ${id}`, role, JSON.stringify(perms), active]);
    }
    await pool.query(`INSERT INTO workspace_cases(id,reference,title,summary,assignee_id,status) VALUES
      (901,'TEST-CASE','Case','Summary',901,'pending'),(902,'TEST-LEGACY','Legacy','Summary',901,'active'),
      (903,'TEST-DONE','Completed legacy','Summary',901,'completed');
      INSERT INTO workspace_tasks(id,title,description,assignee_id,case_id,status) VALUES
      (901,'Task','Description',901,901,'pending'), (902,'Legacy task','Description',901,902,'completed'),
      (904,'Read-only task','Description',904,NULL,'pending');`);
    migrate();
    assert.deepEqual((await pool.query("SELECT status FROM workspace_cases WHERE id IN (902,903) ORDER BY id")).rows.map(r => r.status), ["active", "completed"]);
    const tokens = new Map<number, string>();
    for (const id of [901, 902, 903, 904, 905, 906, 907]) {
      const token = randomBytes(32).toString("hex");
      tokens.set(id, token);
      await pool.query("INSERT INTO collaborator_sessions(collaborator_id,token_hash,expires_at) VALUES($1,$2,NOW()+INTERVAL '1 hour')", [id, createHash("sha256").update(token).digest("hex")]);
    }
    const [{ default: workflow }, { default: workspace }, { default: adminTasks }, { default: adminWorkspace }] = await Promise.all([
      import("./workflow"), import("./workspace"), import("./adminTasks"), import("./adminWorkspace"),
    ]);
    const app = express();
    app.use(express.json(), cookieParser(), workflow, adminTasks, adminWorkspace, workspace);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const port = (server.address() as { port: number }).port;
    const call = async (actor: number | null, path: string, body?: object, method = body ? "POST" : "GET") => {
      const response = await fetch(`http://127.0.0.1:${port}${path}`, {
        method, headers: { "Content-Type": "application/json", ...(actor ? { cookie: `somiren_collaborator_session=${tokens.get(actor)}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: response.status, data: response.status === 204 ? {} : await response.json() as Record<string, any> };
    };
    const path = (kind: string, admin = false, id = 901) => `/${admin ? "admin" : "workspace"}/work-items/${kind}/${id}/workflow`;
    const act = (actor: number, kind: string, action: string, expectedStatus: string, message = "", id = 901) =>
      call(actor, path(kind, actor === 902, id), { action, expectedStatus, message });

    await t.test("ownership, active accounts and exact Direction role", async () => {
      assert.equal((await call(null, path("task"))).status, 401);
      assert.equal((await call(903, path("task"))).status, 404);
      assert.equal((await call(905, path("task"))).status, 401);
      assert.equal((await call(906, path("task", true))).status, 403);
      assert.deepEqual((await call(904, path("task", false, 904))).data.actions, []);
      assert.equal((await act(904, "task", "accept", "pending", "", 904)).status, 403);
      assert.equal((await call(903, "/workspace/workflow-summary")).data.items.length, 0);
    });
    await t.test("clarifications are required and a reply is not acceptance", async () => {
      assert.equal((await act(901, "task", "submit", "pending")).status, 409);
      assert.equal((await act(901, "task", "clarify", "pending", "  ")).status, 400);
      assert.equal((await act(901, "task", "clarify", "pending", "Quelle échéance ?")).data.status, "clarification_requested");
      assert.equal((await act(902, "task", "answer", "clarification_requested", "À remettre vendredi.")).data.status, "pending");
      assert.equal((await act(901, "task", "accept", "pending")).data.status, "in_progress");
      assert.equal((await call(901, path("case"))).data.status, "pending");
    });
    await t.test("old endpoints cannot bypass submission and validation", async () => {
      assert.equal((await call(901, "/workspace/tasks/901", { status: "completed" }, "PATCH")).status, 409);
      assert.equal((await call(902, "/admin/tasks/901", { status: "completed" }, "PATCH")).status, 409);
      assert.equal((await call(901, "/workspace/cases/901", { status: "completed" }, "PATCH")).status, 409);
      assert.equal((await call(902, "/admin/cases/901", { status: "completed" }, "PATCH")).status, 409);
      assert.equal((await call(901, "/workspace/cases/901", { progress: 100 }, "PATCH")).status, 409);
    });
    await t.test("case acceptance never accepts tasks and open tasks block case submission", async () => {
      assert.equal((await act(901, "case", "accept", "pending")).data.status, "in_progress");
      assert.equal((await act(901, "case", "submit", "in_progress")).status, 409);
      assert.equal((await call(901, path("case"))).data.openTaskCount, 1);
    });
    await t.test("concurrent duplicate actions record exactly once", async () => {
      const results = await Promise.all([act(901, "task", "submit", "in_progress", "Livré"), act(901, "task", "submit", "in_progress", "Livré")]);
      assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
      assert.equal((await pool.query("SELECT count(*)::int count FROM workspace_activity_logs WHERE entity_type='task' AND entity_id=901 AND action='workflow:submit'")).rows[0].count, 1);
    });
    await t.test("Direction can request corrections and validate the resubmitted work", async () => {
      assert.equal((await act(901, "task", "validate", "submitted")).status, 409);
      assert.equal((await act(902, "task", "revise", "submitted")).status, 400);
      assert.equal((await act(902, "task", "revise", "submitted", "Compléter la conclusion.")).data.status, "revision_required");
      assert.equal((await act(901, "task", "resume", "revision_required")).data.status, "in_progress");
      assert.equal((await act(901, "task", "submit", "in_progress", "Conclusion complétée.")).data.status, "submitted");
      assert.equal((await act(902, "task", "validate", "submitted")).data.status, "completed");
      assert.equal((await call(901, path("case"))).data.status, "in_progress");
      assert.equal((await call(901, path("case"))).data.openTaskCount, 0);
    });
    await t.test("case submission locks linked tasks until case reopened, then explicit case validation", async () => {
      assert.equal((await act(901, "case", "submit", "in_progress")).data.status, "submitted");
      assert.equal((await act(902, "task", "reopen", "completed", "Reprendre.")).status, 409);
      assert.equal((await call(902, "/admin/tasks", { title: "Extra", assigneeId: 901, caseId: 901 })).status, 400);
      assert.equal((await call(902, "/admin/tasks/901", undefined, "DELETE")).status, 409);
      assert.equal((await call(901, "/workspace/tasks", { title: "Extra", caseId: 901 })).status, 409);
      assert.equal((await act(902, "case", "validate", "submitted")).data.status, "completed");
      const c = (await pool.query("SELECT status,progress FROM workspace_cases WHERE id=901")).rows[0];
      assert.deepEqual(c, { status: "completed", progress: 100 });
      assert.equal((await act(902, "case", "reopen", "completed", "Revoir le dossier.")).data.status, "revision_required");
      assert.equal((await act(902, "task", "reopen", "completed", "Revoir la tâche.")).data.status, "revision_required");
      assert.equal((await act(901, "case", "resume", "revision_required")).data.status, "in_progress");
      assert.equal((await act(901, "case", "submit", "in_progress")).status, 409);
    });
    await t.test("history and targeted notifications preserve questions and management decisions", async () => {
      const history = (await call(901, path("task"))).data.history;
      assert.ok(history.some((h: any) => h.message === "Quelle échéance ?" && h.author === "Test 901"));
      assert.ok(history.some((h: any) => h.message === "À remettre vendredi." && h.author === "Test 902"));
      const notifications = (await pool.query("SELECT collaborator_id,target_path FROM workspace_notifications")).rows;
      assert.ok(notifications.some(n => n.collaborator_id === 902 && n.target_path === "/admin?view=tasks&item=901"));
      assert.ok(notifications.some(n => n.collaborator_id === 901 && n.target_path === "/espace-collaborateur/tasks?item=901"));
      assert.equal(notifications.some(n => n.collaborator_id === 903), false);
    });
    await t.test("new assignments start pending and notify the owner without extra permission setup", async () => {
      const c = await call(902, "/admin/cases", { reference: "NEW-CASE", title: "New case", summary: "Summary", assigneeId: 904 });
      assert.equal(c.status, 201);
      assert.equal(c.data.case.status, "pending");
      const task = await call(902, "/admin/tasks", { title: "New task", assigneeId: 904, caseId: c.data.case.id });
      assert.equal(task.status, 201);
      assert.equal(task.data.task.status, "pending");
      assert.equal((await call(904, path("case", false, c.data.case.id))).data.actions.includes("accept"), true);
    });
    await t.test("suspended collaborators can receive work; admin deletion removes account and linked data", async () => {
      assert.equal((await call(902, "/admin/collaborators/902", undefined, "DELETE")).status, 400);
      assert.equal((await call(902, "/admin/collaborators/906", undefined, "DELETE")).status, 403);
      const c = await call(902, "/admin/cases", { reference: "SUSPENDED-CASE", title: "Suspended recipient case", summary: "Queued while access is suspended", assigneeId: 905 });
      assert.equal(c.status, 201);
      assert.equal(c.data.case.assigneeId, 905);
      const task = await call(902, "/admin/tasks", { title: "Suspended recipient task", assigneeId: 905, caseId: c.data.case.id });
      assert.equal(task.status, 201);
      assert.equal(task.data.task.assigneeId, 905);
      assert.equal((await call(905, path("case", false, c.data.case.id))).status, 401);
      const unassignedTask = await call(902, "/admin/tasks", { title: "Task reassigned to suspended user", assigneeId: 904 });
      assert.equal(unassignedTask.status, 201);
      const taskUpdate = await call(902, `/admin/tasks/${unassignedTask.data.task.id}`, { assigneeId: 905 }, "PATCH");
      assert.equal(taskUpdate.status, 200);
      assert.equal(taskUpdate.data.task.assigneeId, 905);
      const assignedDoc = await call(902, "/admin/document-assignments", {
        collaboratorId: 905, title: "Document lié au compte supprimé", manualContent: "Contenu temporaire",
      });
      assert.equal(assignedDoc.status, 201);

      const cascadeDelete = await call(902, "/admin/collaborators/905", undefined, "DELETE");
      assert.equal(cascadeDelete.status, 204);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM collaborators WHERE id=905")).rows[0].count, 0);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM workspace_cases WHERE assignee_id=905")).rows[0].count, 0);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM workspace_tasks WHERE assignee_id=905")).rows[0].count, 0);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM workspace_document_assignments WHERE collaborator_id=905")).rows[0].count, 0);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM workspace_documents WHERE id=$1", [assignedDoc.data.document.id])).rows[0].count, 0);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM workspace_activity_logs WHERE collaborator_id=902 AND entity_id=905 AND action='deleted'")).rows[0].count, 1);

      const deleted = await call(902, "/admin/collaborators/907", undefined, "DELETE");
      assert.equal(deleted.status, 204);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM collaborators WHERE id=907")).rows[0].count, 0);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM workspace_activity_logs WHERE collaborator_id=902 AND entity_id=907 AND action='deleted'")).rows[0].count, 1);
    });
    await t.test("deleting a case removes associated tasks and attached documents, and deleting a task removes its attached documents", async () => {
      const c = await call(902, "/admin/cases", { reference: "DEL-CASE-1", title: "Case to delete", summary: "Cascade delete check", assigneeId: 904 });
      assert.equal(c.status, 201);
      const caseId = c.data.case.id;
      const t1 = await call(902, "/admin/tasks", { title: "Task 1 to delete with docs", assigneeId: 904, caseId });
      const t2 = await call(902, "/admin/tasks", { title: "Task 2 to delete with case", assigneeId: 904, caseId });
      assert.equal(t1.status, 201);
      assert.equal(t2.status, 201);
      const docOnCase = await call(902, "/admin/document-assignments", {
        collaboratorId: 904, caseId, title: "Doc attached to case", manualContent: "Case document body",
      });
      assert.equal(docOnCase.status, 201);
      const docOnTask1 = await pool.query(
        "INSERT INTO workspace_documents(case_id,task_id,title,manual_content,uploaded_by_id) VALUES($1,$2,'Doc on task 1','Body',902) RETURNING id",
        [caseId, t1.data.task.id],
      );
      const docOnTask2 = await pool.query(
        "INSERT INTO workspace_documents(task_id,title,manual_content,uploaded_by_id) VALUES($1,'Doc on task 2','Body',902) RETURNING id",
        [t2.data.task.id],
      );
      // Deleting task 1 removes its attached document
      const delTask1 = await call(902, `/admin/tasks/${t1.data.task.id}`, undefined, "DELETE");
      assert.equal(delTask1.status, 200);
      assert.equal(delTask1.data.deletedDocumentsCount, 1);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM workspace_documents WHERE id=$1", [docOnTask1.rows[0].id])).rows[0].count, 0);

      // Non-admin cannot delete a case
      assert.equal((await call(904, `/admin/cases/${caseId}`, undefined, "DELETE")).status, 403);
      // Admin deletes the case: removes remaining task 2, docOnCase (+ assignment), and docOnTask2
      const delCase = await call(902, `/admin/cases/${caseId}`, undefined, "DELETE");
      assert.equal(delCase.status, 200);
      assert.equal(delCase.data.deletedTasksCount, 1);
      assert.equal(delCase.data.deletedDocumentsCount, 2);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM workspace_cases WHERE id=$1", [caseId])).rows[0].count, 0);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM workspace_tasks WHERE id=$1", [t2.data.task.id])).rows[0].count, 0);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM workspace_documents WHERE id IN ($1, $2)", [docOnCase.data.document.id, docOnTask2.rows[0].id])).rows[0].count, 0);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM workspace_document_assignments WHERE id=$1", [docOnCase.data.assignment.id])).rows[0].count, 0);
      assert.equal((await call(902, `/admin/cases/${caseId}`, undefined, "DELETE")).status, 404);
    });
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await pool.end();
    if (previous === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previous;
  }
});
