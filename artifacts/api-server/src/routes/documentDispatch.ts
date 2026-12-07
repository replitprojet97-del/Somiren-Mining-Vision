import { createHash } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { DispatchAdminDocumentBody } from "@workspace/api-zod";
import {
  activityLogsTable, casesTable, collaboratorsTable, db, documentAssignmentsTable,
  documentsTable, notificationsTable, tasksTable,
} from "@workspace/db";
import { requireAdminAccess, requireConfidentialAdmin } from "./adminWorkspace";
import { syncCaseProgress } from "../lib/workflowLocks";

const router: IRouter = Router();
type Delivery = { collaboratorId: number; documentId: number; assignmentId: number; taskId: number | null };
type DispatchResult = { error: string; status: number } | { deliveries: Delivery[] };

router.post("/admin/document-management/documents/:id/dispatch", requireAdminAccess, requireConfidentialAdmin, async (req, res): Promise<void> => {
  const id = z.coerce.number().int().positive().safeParse(req.params.id);
  const parsed = DispatchAdminDocumentBody.strict().safeParse(req.body);
  if (!id.success || !parsed.success) { res.status(400).json({ error: "Destinataires ou consignes invalides." }); return; }
  const body = parsed.data;
  if (new Set(body.recipients.map(r => r.collaboratorId)).size !== body.recipients.length
    || (body.newTask && (!body.newTask.title.trim() || body.recipients.some(r => r.taskId)))) {
    res.status(400).json({ error: "Choisissez des destinataires distincts et une seule méthode d’association des tâches." }); return;
  }
  const actor = res.locals.adminActor;
  const fingerprint = createHash("sha256").update(JSON.stringify({ ...body, requestId: undefined })).digest("hex");
  const result = await db.transaction<DispatchResult>(async tx => {
    const [source] = await tx.select().from(documentsTable).where(eq(documentsTable.id, id.data)).for("update");
    if (!source) return { error: "Document introuvable.", status: 404 };
    const [previous] = await tx.select().from(activityLogsTable).where(and(
      eq(activityLogsTable.entityType, "document"), eq(activityLogsTable.entityId, source.id),
      eq(activityLogsTable.action, "dispatched"), eq(activityLogsTable.collaboratorId, actor.id),
      sql`${activityLogsTable.details}->>'requestId' = ${body.requestId}`,
    )).limit(1);
    if (previous) {
      if (previous.details.fingerprint !== fingerprint) return { error: "Cette confirmation correspond déjà à un autre envoi.", status: 409 };
      return { deliveries: previous.details.deliveries as Delivery[] };
    }
    if (source.assetId !== body.expectedAssetId) return { error: "Le fichier a changé depuis votre vérification. Rouvrez son aperçu avant l’envoi.", status: 409 };
    if (!source.assetId && !source.manualContent?.trim()) return { error: "Ce document ne contient aucun fichier ni texte à transmettre.", status: 400 };
    const linkedTaskIds = body.recipients.flatMap(r => r.taskId ? [r.taskId] : []);
    const snapshots = linkedTaskIds.length ? await tx.select().from(tasksTable).where(inArray(tasksTable.id, linkedTaskIds)) : [];
    const caseIds = [...new Set([...body.recipients.flatMap(r => r.caseId ? [r.caseId] : []), ...snapshots.flatMap(t => t.caseId ? [t.caseId] : [])])].sort((a, b) => a - b);
    const cases = caseIds.length ? await tx.select().from(casesTable).where(inArray(casesTable.id, caseIds)).orderBy(asc(casesTable.id)).for("update") : [];
    const tasks = linkedTaskIds.length ? await tx.select().from(tasksTable).where(inArray(tasksTable.id, linkedTaskIds)).orderBy(asc(tasksTable.id)).for("update") : [];
    const recipients = await tx.select().from(collaboratorsTable).where(inArray(collaboratorsTable.id, body.recipients.map(r => r.collaboratorId)))
      .orderBy(asc(collaboratorsTable.id)).for("update");
    // Validate every target before creating the first assignment or task.
    for (const destination of body.recipients) {
      const recipient = recipients.find(r => r.id === destination.collaboratorId);
      if (!recipient?.isActive || recipient.role === "ADMIN") return { error: "Chaque destinataire doit être un collaborateur actif.", status: 400 };
      const task = destination.taskId ? tasks.find(t => t.id === destination.taskId) : undefined;
      if (destination.taskId && (!task || task.assigneeId !== recipient.id)) return { error: "La tâche choisie n’appartient pas au destinataire.", status: 400 };
      const caseId = destination.caseId ?? task?.caseId;
      if (task && task.caseId !== snapshots.find(t => t.id === task.id)?.caseId) return { error: "La tâche a été réattribuée. Vérifiez les destinataires.", status: 409 };
      if (task && destination.caseId && task.caseId !== destination.caseId) return { error: "La tâche et le dossier doivent correspondre.", status: 400 };
      if (caseId) {
        const record = cases.find(c => c.id === caseId);
        if (!record || record.assigneeId !== recipient.id) return { error: "Le dossier choisi n’appartient pas au destinataire.", status: 400 };
        if (body.newTask && ["submitted", "completed"].includes(record.status)) return { error: "La Direction doit rouvrir le dossier avant d’y créer une tâche.", status: 409 };
      }
    }
    const deliveries: Delivery[] = [];
    for (const destination of body.recipients) {
      const recipient = recipients.find(r => r.id === destination.collaboratorId)!;
      const existingTask = tasks.find(t => t.id === destination.taskId);
      const caseId = destination.caseId ?? existingTask?.caseId ?? null;
      let taskId = existingTask?.id ?? null;
      if (body.newTask) {
        const dueAt = body.newTask.dueAt ? new Date(body.newTask.dueAt) : null;
        const [task] = await tx.insert(tasksTable).values({
          title: body.newTask.title.trim(), description: body.newTask.description ?? body.instruction,
          dueAt, priority: body.newTask.priority ?? "normal", status: "pending", assigneeId: recipient.id, caseId,
        }).returning();
        taskId = task.id;
        await syncCaseProgress(tx, [caseId]);
        await tx.insert(activityLogsTable).values({ collaboratorId: actor.id, entityType: "task", entityId: task.id, action: "assigned", details: { sourceDocumentId: source.id } });
      }
      // An independent recipient copy preserves the reviewed file and source template.
      const { id: _id, createdAt: _created, updatedAt: _updated, ...content } = source;
      const [copy] = await tx.insert(documentsTable).values({ ...content, uploadedById: actor.id, caseId, taskId }).returning();
      const [assignment] = await tx.insert(documentAssignmentsTable).values({
        documentId: copy.id, collaboratorId: recipient.id, instruction: body.instruction,
        priority: body.newTask?.priority ?? "normal", dueAt: body.newTask?.dueAt ? new Date(body.newTask.dueAt) : null,
      }).returning();
      const needed = ["workspace:read", "VIEW_ASSIGNED_DOCUMENTS", ...(taskId ? ["VIEW_ASSIGNED_TASKS"] : []), ...(body.newTask ? ["MANAGE_ASSIGNED_TASKS"] : [])];
      await tx.update(collaboratorsTable).set({ permissions: [...new Set([...recipient.permissions, ...needed])], updatedAt: new Date() }).where(eq(collaboratorsTable.id, recipient.id));
      await tx.insert(notificationsTable).values({
        collaboratorId: recipient.id, title: "Nouveau document attribué",
        body: `${source.title}${taskId ? " — une tâche associée vous attend dans Mes tâches." : ""}`,
        targetPath: taskId ? `/espace-collaborateur/tasks?item=${taskId}` : "/espace-collaborateur/documents",
      });
      deliveries.push({ collaboratorId: recipient.id, documentId: copy.id, assignmentId: assignment.id, taskId });
    }
    await tx.insert(activityLogsTable).values({
      collaboratorId: actor.id, entityType: "document", entityId: source.id, action: "dispatched",
      details: { requestId: body.requestId, fingerprint, deliveries },
    });
    return { deliveries };
  });
  if ("error" in result) { res.status(result.status).json({ error: result.error }); return; }
  res.json(result);
});

export default router;
