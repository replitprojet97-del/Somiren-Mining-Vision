import { Router, type IRouter, type Request, type Response } from "express";
import { and, asc, desc, eq, like, ne } from "drizzle-orm";
import { z } from "zod";
import { activityLogsTable, casesTable, collaboratorsTable, db, notificationsTable, tasksTable } from "@workspace/db";
import { ActOnWorkItemWorkflowBody, GetWorkItemWorkflowResponse } from "@workspace/api-zod";
import { getWorkspaceActor } from "./collaboratorAuth";
import { actionNeedsMessage, nextWorkflowStatus, workflowActions, workflowState } from "../lib/workflowPolicy";

const router: IRouter = Router();
const params = z.object({ scope: z.enum(["workspace", "admin"]), kind: z.enum(["task", "case"]), id: z.coerce.number().int().positive() });
type Actor = NonNullable<Awaited<ReturnType<typeof getWorkspaceActor>>>;

async function authorize(req: Request, res: Response, scope: string): Promise<Actor | undefined> {
  const actor = await getWorkspaceActor(req);
  if (!actor) { res.status(401).json({ error: "Authentication required" }); return; }
  if (scope === "admin" ? actor.role !== "ADMIN" : !actor.permissions.includes("workspace:read")) {
    res.status(403).json({ error: "Accès non autorisé." }); return;
  }
  return actor;
}

const actionTitles: Record<string, string> = {
  accept: "Travail accepté", clarify: "Précisions demandées", submit: "Travail à valider",
  answer: "Précisions apportées", revise: "Corrections demandées", validate: "Travail validé",
  resume: "Travail repris", reopen: "Travail à reprendre",
};

router.get("/:scope/workflow-summary", async (req, res): Promise<void> => {
  const scope = z.enum(["workspace", "admin"]).safeParse(req.params.scope);
  if (!scope.success) { res.status(404).end(); return; }
  const actor = await authorize(req, res, scope.data);
  if (!actor) return;
  const admin = scope.data === "admin";
  const tasks = admin || actor.permissions.includes("VIEW_ASSIGNED_TASKS")
    ? await db.select().from(tasksTable).where(admin ? undefined : eq(tasksTable.assigneeId, actor.id)) : [];
  const cases = admin || actor.permissions.includes("VIEW_ASSIGNED_CASES")
    ? await db.select().from(casesTable).where(admin ? undefined : eq(casesTable.assigneeId, actor.id)) : [];
  const counts: Record<string, number> = { pending: 0, clarification_requested: 0, in_progress: 0, revision_required: 0, submitted: 0, overdue: 0 };
  for (const item of [...tasks.map(t => ({ ...t, due: t.dueAt })), ...cases.map(c => ({ ...c, due: c.dueDate }))]) {
    const state = workflowState(item.status);
    if (state in counts) counts[state]++;
    if (state !== "completed" && item.due && item.due < new Date()) counts.overdue++;
  }
  res.json({ counts, items: [
    ...tasks.map(t => ({ id: t.id, kind: "task", title: t.title, status: t.status, due: t.dueAt })),
    ...cases.map(c => ({ id: c.id, kind: "case", title: c.title, status: c.status, due: c.dueDate })),
  ] });
});

router.route("/:scope/work-items/:kind/:id/workflow")
  .all(async (req, res, next): Promise<void> => {
    const parsed = params.safeParse(req.params);
    if (!parsed.success) { res.status(400).json({ error: "Élément invalide." }); return; }
    const actor = await authorize(req, res, parsed.data.scope);
    if (!actor) return;
    const admin = parsed.data.scope === "admin";
    const area = parsed.data.kind === "task" ? "TASKS" : "CASES";
    if (!admin && !actor.permissions.includes(`VIEW_ASSIGNED_${area}`)) {
      res.status(403).json({ error: "Permission de consultation requise." }); return;
    }
    if (req.method === "POST" && !admin && !actor.permissions.includes(`MANAGE_ASSIGNED_${area}`)) {
      res.status(403).json({ error: "Permission de traitement requise." }); return;
    }
    res.locals.workflow = { ...parsed.data, actor, admin };
    next();
  })
  .get(async (_req, res): Promise<void> => {
    const { scope, kind, id, actor, admin } = res.locals.workflow as { scope: string; kind: "task" | "case"; id: number; actor: Actor; admin: boolean };
    const table = kind === "task" ? tasksTable : casesTable;
    const [item] = await db.select().from(table).where(and(eq(table.id, id), admin ? undefined : eq(table.assigneeId, actor.id)));
    if (!item) { res.status(404).json({ error: "Élément introuvable." }); return; }
    const history = await db.select({
      id: activityLogsTable.id, action: activityLogsTable.action, author: collaboratorsTable.fullName,
      createdAt: activityLogsTable.createdAt, details: activityLogsTable.details,
    }).from(activityLogsTable).innerJoin(collaboratorsTable, eq(activityLogsTable.collaboratorId, collaboratorsTable.id))
      .where(and(eq(activityLogsTable.entityType, kind), eq(activityLogsTable.entityId, id), like(activityLogsTable.action, "workflow:%")))
      .orderBy(asc(activityLogsTable.createdAt), asc(activityLogsTable.id));
    // After reassignment, previous collaborators' private exchanges are not exposed to the new owner.
    const assignment = await db.select({ id: activityLogsTable.id }).from(activityLogsTable)
      .where(and(eq(activityLogsTable.entityType, kind), eq(activityLogsTable.entityId, id), eq(activityLogsTable.action, "reassigned")))
      .orderBy(desc(activityLogsTable.id)).limit(1);
    const openTasks = kind === "case" ? await db.select({ id: tasksTable.id }).from(tasksTable).where(and(eq(tasksTable.caseId, id), ne(tasksTable.status, "completed"))) : [];
    const mayAct = admin || actor.permissions.includes(`MANAGE_ASSIGNED_${kind === "task" ? "TASKS" : "CASES"}`);
    res.json(GetWorkItemWorkflowResponse.parse({
      status: item.status,
      actions: mayAct ? workflowActions(item.status, admin).filter(action => action !== "submit" || !openTasks.length) : [],
      openTaskCount: openTasks.length,
      history: history.filter(event => scope === "admin" || !assignment.length || event.id > assignment[0].id)
        .map(event => ({
          id: event.id, action: event.action.replace("workflow:", ""), author: event.author,
          message: typeof event.details.message === "string" ? event.details.message : "", createdAt: event.createdAt,
        })),
    }));
  })
  .post(async (req, res): Promise<void> => {
    const body = ActOnWorkItemWorkflowBody.strict().safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "Action invalide." }); return; }
    const { action, expectedStatus } = body.data;
    const message = body.data.message?.trim() ?? "";
    if (actionNeedsMessage(action) && !message) { res.status(400).json({ error: "Précisez votre demande ou votre réponse." }); return; }
    const { kind, id, actor, admin } = res.locals.workflow as { kind: "task" | "case"; id: number; actor: Actor; admin: boolean };
    const result = await db.transaction(async tx => {
      const table = kind === "task" ? tasksTable : casesTable;
      // Lock the parent first, like assignment operations, to serialize changes to a case's tasks.
      const [snapshot] = await tx.select().from(table).where(and(eq(table.id, id), admin ? undefined : eq(table.assigneeId, actor.id)));
      if (!snapshot) return { error: "Élément introuvable.", code: 404 };
      const parentId = kind === "task" ? (snapshot as typeof tasksTable.$inferSelect).caseId : id;
      let parent: typeof casesTable.$inferSelect | undefined;
      if (parentId) [parent] = await tx.select().from(casesTable).where(eq(casesTable.id, parentId)).for("update");
      const [item] = await tx.select().from(table).where(and(eq(table.id, id), admin ? undefined : eq(table.assigneeId, actor.id))).for("update");
      if (!item) return { error: "Élément introuvable.", code: 404 };
      if (kind === "task" && (item as typeof tasksTable.$inferSelect).caseId !== parentId) return { error: "L’attribution a changé. Actualisez la page.", code: 409 };
      if (item.status !== expectedStatus) return { error: "Cet élément a changé. Actualisez avant de continuer.", code: 409 };
      if (!workflowActions(item.status, admin).includes(action)) return { error: "Cette action n’est pas disponible à cette étape.", code: 409 };
      if (kind === "task" && parent && ["submitted", "completed"].includes(parent.status)) {
        return { error: "Le dossier est soumis ou clôturé. La Direction doit le rouvrir avant de modifier ses tâches.", code: 409 };
      }
      if (kind === "case" && ["submit", "validate"].includes(action)) {
        const open = await tx.select({ id: tasksTable.id }).from(tasksTable).where(and(eq(tasksTable.caseId, id), ne(tasksTable.status, "completed")));
        if (open.length) return { error: "Toutes les tâches du dossier doivent être validées par la Direction.", code: 409 };
      }
      const status = nextWorkflowStatus(action);
      await tx.update(table).set({ status, updatedAt: new Date(), ...(kind === "case" && action === "validate" ? { progress: 100 } : {}) }).where(eq(table.id, id));
      await tx.insert(activityLogsTable).values({
        collaboratorId: actor.id, entityType: kind, entityId: id, action: `workflow:${action}`,
        details: { message, fromStatus: item.status, toStatus: status },
      });
      if (kind === "task" && parentId) {
        const children = await tx.select({ status: tasksTable.status }).from(tasksTable).where(eq(tasksTable.caseId, parentId));
        const progress = Math.floor(children.filter(t => t.status === "completed").length * 100 / children.length);
        await tx.update(casesTable).set({ progress, updatedAt: new Date() }).where(eq(casesTable.id, parentId));
      }
      const recipients = admin ? [{ id: item.assigneeId }] : await tx.select({ id: collaboratorsTable.id }).from(collaboratorsTable)
        .where(and(eq(collaboratorsTable.role, "ADMIN"), eq(collaboratorsTable.isActive, true)));
      if (recipients.length) await tx.insert(notificationsTable).values(recipients.map(recipient => ({
        collaboratorId: recipient.id, title: actionTitles[action]!,
        body: `${actor.fullName} — ${item.title}${message ? ` : ${message}` : ""}`,
        targetPath: admin ? `/espace-collaborateur/${kind === "task" ? "tasks" : "cases"}?item=${id}`
          : `/admin?view=${kind === "task" ? "tasks" : "cases"}&item=${id}`,
      })));
      return { status };
    });
    if ("error" in result) { res.status(result.code ?? 409).json({ error: result.error }); return; }
    res.json(GetWorkItemWorkflowResponse.parse({ status: result.status, actions: [], history: [], openTaskCount: 0 }));
  });

export default router;
