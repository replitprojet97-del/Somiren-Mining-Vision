import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { Router, type IRouter, type Response } from "express";
import { z } from "zod";
import { isDeepStrictEqual } from "node:util";
import { RenderAdminDocumentTemplateBody } from "@workspace/api-zod";
import {
  activityLogsTable, casesTable, collaboratorsTable, db, departmentsTable,
  documentTemplateDepartmentsTable, documentTemplatesTable, documentsTable, tasksTable,
} from "@workspace/db";
import { addAdminActivity, requireAdminAccess, requireConfidentialAdmin } from "./adminWorkspace";
import {
  consumeUpload,
  createDownloadUrl,
  getConsumedAsset,
  readCompletedDocumentUpload,
  readConsumedPrivateDocument,
} from "./privateMedia";
import { validateDocumentImport } from "./documentImportSecurity";
import {
  documentDraftSchema,
  documentTemplateDefinitionSchema,
  starterDocumentTemplates,
  validateDocumentDraft,
} from "../lib/documentTemplates";
import { renderDocument } from "../lib/documentRenderers";
import { parseOfficeDocumentPreview } from "../lib/documentPreview";
import { nativeWordRoutes } from "./nativeWordTemplates";
import { convertWordToPdf, fillNativeWord, WordFileError, WORD_MIME } from "../lib/nativeWord";

const router: IRouter = Router();
const base = "/admin/document-management";
const idSchema = z.coerce.number().int().positive();
const actor = (res: Response) => res.locals.adminActor as { id: number; fullName: string; role: string };

const departmentInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(""),
  isActive: z.boolean().default(true),
}).strict();

const templateInputSchema = z.object({
  title: z.string().trim().min(1).max(180),
  category: z.string().trim().min(1).max(80),
  outputFormat: z.enum(["pdf", "docx", "xlsx"]),
  definition: z.unknown(),
  departmentIds: z.array(idSchema).max(100).default([]),
  isActive: z.boolean().default(true),
}).strict();

const importInputSchema = z.object({
  assetId: z.string().uuid(),
  title: z.string().trim().min(1).max(300),
  reference: z.string().trim().max(120).default(""),
  departmentId: idSchema,
  category: z.string().trim().min(1).max(80),
  caseId: idSchema.nullable().default(null),
  taskId: idSchema.nullable().default(null),
}).strict();

const generatedDocumentInputSchema = z.object({
  assetId: z.string().uuid(),
  templateId: idSchema,
  outputFormat: z.enum(["pdf", "docx", "xlsx"]).optional(),
  draft: documentDraftSchema,
}).strict();

router.use(base, requireAdminAccess, requireConfidentialAdmin);

async function validateDepartmentLinks(ids: number[], keepExistingInactiveIds: number[] = []) {
  const uniqueIds = [...new Set(ids)];
  if (!uniqueIds.length) return { ok: true as const, ids: uniqueIds };
  const departments = await db.select({ id: departmentsTable.id, isActive: departmentsTable.isActive }).from(departmentsTable)
    .where(inArray(departmentsTable.id, uniqueIds));
  const allowedInactive = new Set(keepExistingInactiveIds);
  return departments.length === uniqueIds.length && departments.every(department => department.isActive || allowedInactive.has(department.id))
    ? { ok: true as const, ids: uniqueIds }
    : { ok: false as const };
}

async function replaceTemplateDepartments(tx: any, templateId: number, departmentIds: number[]) {
  await tx.delete(documentTemplateDepartmentsTable).where(eq(documentTemplateDepartmentsTable.templateId, templateId));
  if (departmentIds.length) {
    await tx.insert(documentTemplateDepartmentsTable).values(
      departmentIds.map(departmentId => ({ templateId, departmentId })),
    );
  }
}

async function templateRecord(templateId: number) {
  const [template] = await db.select().from(documentTemplatesTable)
    .where(eq(documentTemplatesTable.id, templateId)).limit(1);
  return template;
}

async function templateDepartmentIds(templateId: number): Promise<number[]> {
  const rows = await db.select({ departmentId: documentTemplateDepartmentsTable.departmentId })
    .from(documentTemplateDepartmentsTable)
    .where(eq(documentTemplateDepartmentsTable.templateId, templateId));
  return rows.map(row => row.departmentId);
}

async function validateDocumentLinks(departmentId: number, caseId: number | null, taskId: number | null) {
  const [department] = await db.select({ id: departmentsTable.id }).from(departmentsTable)
    .where(and(eq(departmentsTable.id, departmentId), eq(departmentsTable.isActive, true))).limit(1);
  if (!department) return { error: "Select an active department" };
  if (caseId) {
    const [workspaceCase] = await db.select({ id: casesTable.id }).from(casesTable).where(eq(casesTable.id, caseId)).limit(1);
    if (!workspaceCase) return { error: "The selected case does not exist" };
  }
  if (taskId) {
    const [task] = await db.select({ id: tasksTable.id, caseId: tasksTable.caseId }).from(tasksTable)
      .where(eq(tasksTable.id, taskId)).limit(1);
    if (!task) return { error: "The selected task does not exist" };
    if (caseId && task.caseId !== caseId) return { error: "The selected task does not belong to the selected case" };
  }
  return {};
}

function safeDownloadName(title: string, extension: string): string {
  const normalized = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const baseName = normalized.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "document";
  return `${baseName}.${extension}`;
}

async function ensureStarterTemplates(createdById: number): Promise<void> {
  const existing = await db.select({
    title: documentTemplatesTable.title,
    category: documentTemplatesTable.category,
  }).from(documentTemplatesTable);
  const existingKeys = new Set(existing.map(item => `${item.category.toLowerCase()}:${item.title.toLowerCase()}`));
  const missing = starterDocumentTemplates.filter(item => !existingKeys.has(`${item.category.toLowerCase()}:${item.title.toLowerCase()}`));
  if (!missing.length) return;
  await db.transaction(async tx => {
    for (const item of missing) {
      const [duplicate] = await tx.select({ id: documentTemplatesTable.id }).from(documentTemplatesTable)
        .where(and(
          eq(documentTemplatesTable.category, item.category),
          sql`lower(${documentTemplatesTable.title}) = ${item.title.toLowerCase()}`,
        )).limit(1);
      if (duplicate) continue;
      await tx.insert(documentTemplatesTable).values({
        title: item.title,
        category: item.category,
        outputFormat: item.outputFormat,
        definition: item.definition,
        isActive: true,
        createdById,
      });
    }
  });
}

router.get(`${base}/departments`, async (_req, res): Promise<void> => {
  const departments = await db.select().from(departmentsTable).orderBy(asc(departmentsTable.name));
  res.json({ departments });
});

router.post(`${base}/departments`, async (req, res): Promise<void> => {
  const parsed = departmentInputSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid department" }); return; }
  try {
    const [department] = await db.insert(departmentsTable).values(parsed.data).returning();
    await addAdminActivity(actor(res) as any, "department", department.id, "created");
    res.status(201).json({ department });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      res.status(409).json({ error: "A department with this name already exists" });
      return;
    }
    throw error;
  }
});

router.patch(`${base}/departments/:id`, async (req, res): Promise<void> => {
  const id = idSchema.safeParse(req.params.id);
  const parsed = departmentInputSchema.partial().refine(value => Object.keys(value).length > 0).safeParse(req.body);
  if (!id.success || !parsed.success) { res.status(400).json({ error: "Invalid department update" }); return; }
  try {
    const [department] = await db.update(departmentsTable)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(departmentsTable.id, id.data))
      .returning();
    if (!department) { res.status(404).json({ error: "Department not found" }); return; }
    await addAdminActivity(actor(res) as any, "department", department.id, "updated");
    res.json({ department });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      res.status(409).json({ error: "A department with this name already exists" });
      return;
    }
    throw error;
  }
});

router.get(`${base}/templates`, async (_req, res): Promise<void> => {
  await ensureStarterTemplates(actor(res).id);
  const [templates, links] = await Promise.all([
    db.select().from(documentTemplatesTable).orderBy(asc(documentTemplatesTable.category), asc(documentTemplatesTable.title)),
    db.select().from(documentTemplateDepartmentsTable),
  ]);
  const departmentIdsByTemplate = new Map<number, number[]>();
  for (const link of links) {
    const ids = departmentIdsByTemplate.get(link.templateId) ?? [];
    ids.push(link.departmentId);
    departmentIdsByTemplate.set(link.templateId, ids);
  }
  res.json({
    templates: templates.map(template => ({
      ...template,
      departmentIds: departmentIdsByTemplate.get(template.id) ?? [],
      availability: (departmentIdsByTemplate.get(template.id) ?? []).length ? "selected_departments" : "all_departments",
    })),
  });
});

router.post(`${base}/templates`, async (req, res): Promise<void> => {
  const parsed = templateInputSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid template" }); return; }
  const definition = documentTemplateDefinitionSchema.safeParse(parsed.data.definition);
  if (!definition.success) { res.status(400).json({ error: "Invalid template structure", details: definition.error.issues }); return; }
  if (definition.data.nativeWord) { res.status(400).json({ error: "Utilisez l’import Word pour créer un modèle DOCX natif." }); return; }
  const links = await validateDepartmentLinks(parsed.data.departmentIds);
  if (!links.ok) { res.status(400).json({ error: "One or more departments are unavailable" }); return; }
  const result = await db.transaction(async tx => {
    const [template] = await tx.insert(documentTemplatesTable).values({
      title: parsed.data.title,
      category: parsed.data.category,
      outputFormat: parsed.data.outputFormat,
      definition: definition.data,
      isActive: parsed.data.isActive,
      createdById: actor(res).id,
    }).returning();
    if (links.ids.length) {
      await tx.insert(documentTemplateDepartmentsTable).values(links.ids.map(departmentId => ({
        templateId: template.id,
        departmentId,
      })));
    }
    return template;
  });
  await addAdminActivity(actor(res) as any, "document_template", result.id, "created");
  res.status(201).json({ template: { ...result, departmentIds: links.ids } });
});

router.put(`${base}/templates/:id`, async (req, res): Promise<void> => {
  const id = idSchema.safeParse(req.params.id);
  const parsed = templateInputSchema.safeParse(req.body);
  if (!id.success || !parsed.success) { res.status(400).json({ error: "Invalid template update" }); return; }
  const definition = documentTemplateDefinitionSchema.safeParse(parsed.data.definition);
  if (!definition.success) { res.status(400).json({ error: "Invalid template structure", details: definition.error.issues }); return; }
  const existing = await templateRecord(id.data);
  if (!existing) { res.status(404).json({ error: "Template not found" }); return; }
  if (!isDeepStrictEqual(existing.definition.nativeWord, definition.data.nativeWord)
    || (definition.data.nativeWord && (parsed.data.outputFormat !== "docx"
      || definition.data.fields.length !== definition.data.nativeWord.tokens.filter(token => token.startsWith("field:")).length
      || definition.data.fields.some(field => !definition.data.nativeWord!.tokens.includes(`field:${field.id}`))))) {
    res.status(409).json({ error: "Les champs doivent correspondre au fichier Word. Utilisez « Remplacer le DOCX source » pour changer sa structure." }); return;
  }
  const existingLinks = await templateDepartmentIds(id.data);
  const links = await validateDepartmentLinks(parsed.data.departmentIds, existingLinks);
  if (!links.ok) { res.status(400).json({ error: "One or more departments are unavailable" }); return; }

  const result = await db.transaction(async tx => {
    const [template] = await tx.update(documentTemplatesTable).set({
      title: parsed.data.title,
      category: parsed.data.category,
      outputFormat: parsed.data.outputFormat,
      definition: definition.data,
      isActive: parsed.data.isActive,
      updatedAt: new Date(),
    }).where(and(eq(documentTemplatesTable.id, id.data),
      sql`${documentTemplatesTable.definition}->'nativeWord' IS NOT DISTINCT FROM ${definition.data.nativeWord ? JSON.stringify(definition.data.nativeWord) : null}::jsonb`,
    )).returning();
    if (!template) return undefined;
    await replaceTemplateDepartments(tx, template.id, links.ids);
    return template;
  });
  if (!result) { res.status(409).json({ error: "Le modèle a changé. Actualisez la liste avant de réessayer." }); return; }
  await addAdminActivity(actor(res) as any, "document_template", result.id, "updated");
  res.json({ template: { ...result, departmentIds: links.ids } });
});

router.post(`${base}/templates/:id/render`, async (req, res): Promise<void> => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) { res.status(400).json({ error: "Invalid template id" }); return; }
  const template = await templateRecord(id.data);
  if (!template || !template.isActive) { res.status(404).json({ error: "Template not found or inactive" }); return; }
  const outputFormat = z.enum(["pdf", "docx", "xlsx"]).safeParse(template.outputFormat);
  if (!outputFormat.success) { res.status(500).json({ error: "Template output format is invalid" }); return; }
  const definition = documentTemplateDefinitionSchema.safeParse(template.definition);
  if (!definition.success) { res.status(500).json({ error: "Template structure is invalid" }); return; }
  const contract = RenderAdminDocumentTemplateBody.strict().safeParse(req.body);
  if (!contract.success) {
    const issue = contract.error.issues[0];
    const fieldId = issue?.path[0] === "values" ? String(issue.path[1] ?? "") : "";
    const label = definition.data.fields.find(field => field.id === fieldId)?.label;
    res.status(400).json({ error: label && issue.code === "too_big"
      ? `Le champ « ${label} » dépasse la limite de 50 000 caractères. Votre texte n’a pas été modifié.`
      : "Le brouillon contient un champ invalide. Vérifiez le titre, le service et les informations saisies." }); return;
  }
  const draftResult = documentDraftSchema.safeParse(contract.data);
  if (!draftResult.success) { res.status(400).json({ error: draftResult.error.issues[0]?.message || "Le brouillon est invalide." }); return; }
  const draft = draftResult.data;
  const departmentLinks = await templateDepartmentIds(template.id);
  if (departmentLinks.length && !departmentLinks.includes(draft.departmentId)) {
    res.status(403).json({ error: "This template is not assigned to the selected department" });
    return;
  }
  const relationship = await validateDocumentLinks(draft.departmentId, draft.caseId, draft.taskId);
  if ("error" in relationship) { res.status(400).json({ error: relationship.error }); return; }
  let validatedDraft;
  try {
    validatedDraft = req.query.preview === "1"
      ? draft : validateDocumentDraft(definition.data, draft);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Invalid document fields" });
    return;
  }
  let output;
  if (definition.data.nativeWord) {
    const requestedFormat = z.enum(["docx", "pdf"]).safeParse(req.query.format ?? "docx");
    if (!requestedFormat.success) { res.status(400).json({ error: "Format Word ou PDF attendu." }); return; }
    const stored = await readConsumedPrivateDocument(definition.data.nativeWord.assetId, "document-template");
    if (!stored) { res.status(503).json({ error: "Le modèle Word n’est pas accessible dans le stockage privé." }); return; }
    try {
      const copy = fillNativeWord(stored.bytes, validatedDraft);
      output = { bytes: requestedFormat.data === "pdf" ? await convertWordToPdf(copy) : copy,
        contentType: requestedFormat.data === "pdf" ? "application/pdf" : WORD_MIME,
        extension: requestedFormat.data };
    } catch (error) {
      res.status(422).json({ error: error instanceof WordFileError ? error.message : "La génération Word a échoué; le modèle source est intact." }); return;
    }
  } else {
    const requested = req.query.format;
    if (requested && requested !== outputFormat.data && !(requested === "pdf" && outputFormat.data === "docx")) {
      res.status(400).json({ error: "Ce format n’est pas disponible pour ce modèle." }); return;
    }
    output = await renderDocument({ ...template, outputFormat: requested === "pdf" ? "pdf" : outputFormat.data, definition: definition.data }, validatedDraft);
  }
  const fileName = safeDownloadName(draft.title, output.extension);
  res.setHeader("Content-Type", output.contentType);
  res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  res.send(output.bytes);
});

router.post(`${base}/documents/import`, async (req, res): Promise<void> => {
  const parsed = importInputSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid document metadata" }); return; }
  const uploaded = await readCompletedDocumentUpload(parsed.data.assetId, actor(res).id);
  if (!uploaded) {
    res.status(400).json({ error: "The upload is unavailable, does not belong to this administrator, or is not stored privately" });
    return;
  }
  const validatedFile = validateDocumentImport(uploaded.asset.fileName, uploaded.asset.contentType, uploaded.bytes);
  if (!validatedFile) {
    res.status(400).json({ error: "Only valid PDF, DOCX, and XLSX files under 20 MiB can be imported" });
    return;
  }
  if (validatedFile.extension !== "pdf") {
    try {
      await parseOfficeDocumentPreview(validatedFile.extension, uploaded.bytes);
    } catch {
      res.status(400).json({ error: "The Office document could not be safely parsed" });
      return;
    }
  }
  const relationship = await validateDocumentLinks(parsed.data.departmentId, parsed.data.caseId, parsed.data.taskId);
  if ("error" in relationship) { res.status(400).json({ error: relationship.error }); return; }

  const current = actor(res);
  const result = await db.transaction(async tx => {
    const asset = await consumeUpload(tx, parsed.data.assetId, current.id, "document", "document");
    if (!asset) return { error: "The upload is no longer available" as const };
    const [document] = await tx.insert(documentsTable).values({
      title: parsed.data.title,
      reference: parsed.data.reference || null,
      departmentId: parsed.data.departmentId,
      caseId: parsed.data.caseId,
      taskId: parsed.data.taskId,
      category: parsed.data.category,
      status: "final",
      documentSource: "imported",
      contentType: validatedFile.contentType,
      assetId: asset.id,
      objectPath: asset.objectPath,
      fileName: asset.fileName,
      fileSize: asset.size,
      uploadedById: current.id,
    }).returning();
    await tx.insert(activityLogsTable).values({
      collaboratorId: current.id,
      entityType: "document",
      entityId: document.id,
      action: "imported",
      details: { format: validatedFile.extension, category: parsed.data.category },
    });
    return { document };
  });
  if ("error" in result) { res.status(409).json({ error: result.error }); return; }
  res.status(201).json({ document: result.document });
});

router.post(`${base}/documents/generated`, async (req, res): Promise<void> => {
  const parsed = generatedDocumentInputSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: `Le document ne peut pas être enregistré : ${parsed.error.issues[0]?.message || "vérifiez les informations saisies."}` }); return; }
  const template = await templateRecord(parsed.data.templateId);
  if (!template || !template.isActive) { res.status(404).json({ error: "Template not found or inactive" }); return; }
  const outputFormat = z.enum(["pdf", "docx", "xlsx"]).safeParse(template.outputFormat);
  const definition = documentTemplateDefinitionSchema.safeParse(template.definition);
  if (!outputFormat.success || !definition.success) { res.status(500).json({ error: "Template structure or output format is invalid" }); return; }
  const savedFormat = parsed.data.outputFormat ?? outputFormat.data;
  if (savedFormat !== outputFormat.data && !(savedFormat === "pdf" && outputFormat.data === "docx")) {
    res.status(400).json({ error: "Ce format n’est pas disponible pour ce modèle." }); return;
  }
  const departmentLinks = await templateDepartmentIds(template.id);
  if (departmentLinks.length && !departmentLinks.includes(parsed.data.draft.departmentId)) {
    res.status(403).json({ error: "This template is not assigned to the selected department" });
    return;
  }
  const relationship = await validateDocumentLinks(parsed.data.draft.departmentId, parsed.data.draft.caseId, parsed.data.draft.taskId);
  if ("error" in relationship) { res.status(400).json({ error: relationship.error }); return; }

  const uploaded = await readCompletedDocumentUpload(parsed.data.assetId, actor(res).id);
  if (!uploaded) { res.status(400).json({ error: "The upload is not available in private storage" }); return; }
  const file = validateDocumentImport(uploaded.asset.fileName, uploaded.asset.contentType, uploaded.bytes);
  if (!file || file.extension !== savedFormat) {
    res.status(400).json({ error: "The generated file does not match the template format" });
    return;
  }
  if (file.extension !== "pdf") {
    try {
      await parseOfficeDocumentPreview(file.extension, uploaded.bytes);
    } catch {
      res.status(400).json({ error: "The generated Office document could not be safely parsed" });
      return;
    }
  }
  try {
    validateDocumentDraft(definition.data, parsed.data.draft);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Invalid document fields" });
    return;
  }
  const current = actor(res);
  const result = await db.transaction(async tx => {
    const asset = await consumeUpload(tx, parsed.data.assetId, current.id, "document", "document");
    if (!asset) return { error: "The upload is no longer available" as const };
    const [document] = await tx.insert(documentsTable).values({
      title: parsed.data.draft.title,
      reference: parsed.data.draft.reference || null,
      departmentId: parsed.data.draft.departmentId,
      caseId: parsed.data.draft.caseId,
      taskId: parsed.data.draft.taskId,
      templateId: template.id,
      category: template.category,
      status: "final",
      documentSource: "generated",
      contentType: file.contentType,
      assetId: asset.id,
      objectPath: asset.objectPath,
      fileName: asset.fileName,
      fileSize: asset.size,
      uploadedById: current.id,
    }).returning();
    await tx.insert(activityLogsTable).values({
      collaboratorId: current.id,
      entityType: "document",
      entityId: document.id,
      action: "generated",
      details: { templateId: template.id, format: file.extension },
    });
    return { document };
  });
  if ("error" in result) { res.status(409).json({ error: result.error }); return; }
  res.status(201).json({ document: result.document });
});

router.get(`${base}/documents`, async (_req, res): Promise<void> => {
  const rows = await db.select({
    document: documentsTable,
    author: { id: collaboratorsTable.id, fullName: collaboratorsTable.fullName },
    department: { id: departmentsTable.id, name: departmentsTable.name },
    case: { id: casesTable.id, title: casesTable.title, reference: casesTable.reference },
    task: { id: tasksTable.id, title: tasksTable.title },
  }).from(documentsTable)
    .leftJoin(collaboratorsTable, eq(documentsTable.uploadedById, collaboratorsTable.id))
    .leftJoin(departmentsTable, eq(documentsTable.departmentId, departmentsTable.id))
    .leftJoin(casesTable, eq(documentsTable.caseId, casesTable.id))
    .leftJoin(tasksTable, eq(documentsTable.taskId, tasksTable.id))
    .where(sql`NOT EXISTS (SELECT 1 FROM workspace_document_assignments a WHERE a.document_id = ${documentsTable.id})`)
    .orderBy(desc(documentsTable.createdAt)).limit(500);
  res.json({
    documents: rows.map(row => ({
      ...row.document,
      author: row.author,
      department: row.department?.id ? row.department : null,
      case: row.case?.id ? row.case : null,
      task: row.task?.id ? row.task : null,
      format: row.document.contentType ?? row.document.fileName?.split(".").pop() ?? "text",
      downloadPath: row.document.assetId ? `${base}/documents/${row.document.id}/file` : null,
      previewPath: row.document.assetId ? `${base}/documents/${row.document.id}/preview` : null,
    })),
  });
});

router.get(`${base}/documents/:id/file`, async (req, res): Promise<void> => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) { res.status(400).json({ error: "Invalid document id" }); return; }
  const [document] = await db.select().from(documentsTable).where(eq(documentsTable.id, id.data)).limit(1);
  if (!document?.assetId) { res.status(404).json({ error: "Document file not found" }); return; }
  const asset = await getConsumedAsset(document.assetId, ["document", "document-return"]);
  if (!asset) { res.status(404).json({ error: "Document file not found" }); return; }
  const url = await createDownloadUrl(asset, 300, document.fileName ?? undefined);
  if (!url) { res.status(503).json({ error: "Private download is unavailable" }); return; }
  res.json({ url, expiresIn: 300, fileName: document.fileName ?? asset.fileName, contentType: document.contentType ?? asset.contentType });
});

router.get(`${base}/documents/:id/preview`, async (req, res): Promise<void> => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) { res.status(400).json({ error: "Invalid document id" }); return; }
  const [document] = await db.select().from(documentsTable).where(eq(documentsTable.id, id.data)).limit(1);
  if (!document?.assetId) { res.status(404).json({ error: "Document file not found" }); return; }
  const stored = await readConsumedPrivateDocument(document.assetId);
  if (!stored) { res.status(503).json({ error: "The document could not be read from private storage" }); return; }
  const validated = validateDocumentImport(stored.asset.fileName, stored.asset.contentType, stored.bytes);
  if (!validated) { res.status(415).json({ error: "Preview is available only for validated PDF, DOCX, and XLSX files" }); return; }

  if (validated.extension === "pdf") {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(stored.asset.fileName)}`);
    res.setHeader("Content-Security-Policy", "sandbox");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(Buffer.from(stored.bytes));
    return;
  }
  try {
    const officePreview = await parseOfficeDocumentPreview(validated.extension, stored.bytes);
    res.json({ ...officePreview, title: document.title });
  } catch {
    res.status(415).json({ error: "The Office document could not be safely parsed" });
  }
});

router.use(base, nativeWordRoutes({ actor, templateRecord, validateDepartmentLinks, replaceTemplateDepartments }));

export default router;
