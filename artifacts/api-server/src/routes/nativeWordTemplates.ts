import { Router, type Response } from "express";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { CreateNativeWordTemplateBody, ReplaceNativeWordSourceBody, ReviseNativeWordCopyBody } from "@workspace/api-zod";
import { activityLogsTable, db, documentTemplatesTable, documentsTable } from "@workspace/db";
import { documentTemplateDefinitionSchema, type DocumentTemplateDefinition } from "../lib/documentTemplates";
import { convertWordToPdf, inspectNativeWord, WordFileError, WORD_MIME } from "../lib/nativeWord";
import { consumeUpload, readCompletedDocumentUpload, readConsumedPrivateDocument } from "./privateMedia";

type Template = typeof documentTemplatesTable.$inferSelect;
type Services = {
  actor: (res: Response) => { id: number };
  templateRecord: (id: number) => Promise<Template | undefined>;
  validateDepartmentLinks: (ids: number[]) => Promise<{ ok: true; ids: number[] } | { ok: false }>;
  replaceTemplateDepartments: (tx: any, id: number, ids: number[]) => Promise<void>;
};
const positiveId = z.coerce.number().int().positive();
const uploadInput = CreateNativeWordTemplateBody.extend({
  title: z.string().trim().min(1).max(180),
  category: z.string().trim().min(1).max(80),
}).strict();
const replacementInput = ReplaceNativeWordSourceBody.strict();

function nativeDefinition(assetId: string, fileName: string, bytes: Uint8Array, previous?: DocumentTemplateDefinition): DocumentTemplateDefinition {
  const { tokens } = inspectNativeWord(bytes);
  const fields = tokens.filter(token => token.startsWith("field:")).map(token => {
    const id = token.slice(6);
    return previous?.fields.find(field => field.id === id) ?? { id, label: id.replace(/[_-]/g, " "), type: "textarea" as const, required: false };
  });
  return documentTemplateDefinitionSchema.parse({
    version: 1,
    nativeWord: { assetId, fileName, tokens, revision: (previous?.nativeWord?.revision ?? 0) + 1 },
    fields,
    sections: [{ id: "word-fields", title: "Champs du document Word", blocks: fields.map((field, index) => ({ id: `word-field-${index}`, type: "field", fieldId: field.id })) }],
    footer: "",
  });
}

function sendWordFailure(res: Response, error: unknown) {
  res.status(error instanceof WordFileError ? 422 : 400).json({
    error: error instanceof WordFileError ? error.message : "Le document Word n’a pas pu être validé.",
  });
}

/** Mounted after the existing confidential-admin middleware, never anonymously. */
export function nativeWordRoutes(services: Services) {
  const router = Router();
  router.post("/word-templates", async (req, res): Promise<void> => {
    const input = uploadInput.safeParse(req.body);
    if (!input.success) { res.status(400).json({ error: "Métadonnées du modèle Word invalides." }); return; }
    const links = await services.validateDepartmentLinks(input.data.departmentIds);
    if (!links.ok) { res.status(400).json({ error: "Un service sélectionné est indisponible." }); return; }
    const uploaded = await readCompletedDocumentUpload(input.data.assetId, services.actor(res).id);
    if (!uploaded || !/\.docx$/i.test(uploaded.asset.fileName)) {
      res.status(400).json({ error: "Téléversement DOCX privé indisponible ou appartenant à un autre utilisateur." }); return;
    }
    let definition: DocumentTemplateDefinition;
    try { definition = nativeDefinition(uploaded.asset.id, uploaded.asset.fileName, uploaded.bytes); }
    catch (error) { sendWordFailure(res, error); return; }
    const template = await db.transaction(async tx => {
      const consumed = await consumeUpload(tx, uploaded.asset.id, services.actor(res).id, "document", "document-template");
      if (!consumed) return undefined;
      const [created] = await tx.insert(documentTemplatesTable).values({
        title: input.data.title, category: input.data.category, outputFormat: "docx",
        definition, createdById: services.actor(res).id,
      }).returning();
      await services.replaceTemplateDepartments(tx, created.id, links.ids);
      await tx.insert(activityLogsTable).values({
        collaboratorId: services.actor(res).id, entityType: "document_template", entityId: created.id, action: "word_source_imported",
        details: { revision: 1 },
      });
      return created;
    });
    if (!template) { res.status(409).json({ error: "Ce téléversement a déjà été utilisé." }); return; }
    res.status(201).json({ template: { ...template, departmentIds: links.ids } });
  });

  router.get("/templates/:id/word-source", async (req, res): Promise<void> => {
    const id = positiveId.safeParse(req.params.id);
    const template = id.success ? await services.templateRecord(id.data) : undefined;
    const source = template?.definition.nativeWord;
    if (!source) { res.status(404).json({ error: "Modèle Word introuvable." }); return; }
    const stored = await readConsumedPrivateDocument(source.assetId, "document-template");
    if (!stored) { res.status(503).json({ error: "Le modèle n’est pas accessible dans le stockage privé." }); return; }
    res.set({ "Content-Type": WORD_MIME, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(source.fileName)}` });
    res.send(Buffer.from(stored.bytes));
  });

  router.post("/templates/:id/word-source", async (req, res): Promise<void> => {
    const id = positiveId.safeParse(req.params.id);
    const input = replacementInput.safeParse(req.body);
    if (!id.success || !input.success) { res.status(400).json({ error: "Remplacement invalide." }); return; }
    const uploaded = await readCompletedDocumentUpload(input.data.assetId, services.actor(res).id);
    if (!uploaded || !/\.docx$/i.test(uploaded.asset.fileName)) { res.status(400).json({ error: "Téléversement privé DOCX indisponible." }); return; }
    try {
      const result = await db.transaction(async tx => {
        const [previous] = await tx.select().from(documentTemplatesTable).where(eq(documentTemplatesTable.id, id.data)).for("update");
        if (!previous?.definition.nativeWord || previous.definition.nativeWord.revision !== input.data.revision) return undefined;
        const definition = nativeDefinition(uploaded.asset.id, uploaded.asset.fileName, uploaded.bytes, previous.definition);
        const consumed = await consumeUpload(tx, uploaded.asset.id, services.actor(res).id, "document", "document-template");
        if (!consumed) return undefined;
        const [updated] = await tx.update(documentTemplatesTable).set({ definition, updatedAt: new Date() }).where(eq(documentTemplatesTable.id, id.data)).returning();
        await tx.insert(activityLogsTable).values({ collaboratorId: services.actor(res).id, entityType: "document_template", entityId: id.data,
          action: "word_source_replaced", details: { revision: definition.nativeWord!.revision } });
        return updated;
      });
      if (!result) { res.status(409).json({ error: "Le modèle a changé ou le téléversement est déjà utilisé. Actualisez la page." }); return; }
      res.json({ template: result });
    } catch (error) { sendWordFailure(res, error); }
  });

  router.get("/documents/:id/pdf", async (req, res): Promise<void> => {
    const id = positiveId.safeParse(req.params.id);
    if (!id.success) { res.status(400).json({ error: "Identifiant invalide." }); return; }
    const [document] = await db.select().from(documentsTable).where(eq(documentsTable.id, id.data)).limit(1);
    const stored = document?.assetId ? await readConsumedPrivateDocument(document.assetId) : undefined;
    if (!stored) { res.status(503).json({ error: "Copie privée indisponible." }); return; }
    try {
      if (!/\.docx$/i.test(stored.asset.fileName)) throw new WordFileError("La conversion concerne uniquement les copies DOCX.");
      const pdf = await convertWordToPdf(stored.bytes);
      res.set({ "Content-Type": "application/pdf", "Content-Disposition": "attachment; filename=document.pdf", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      res.send(pdf);
    } catch (error) { sendWordFailure(res, error); }
  });

  router.post("/documents/:id/word-revision", async (req, res): Promise<void> => {
    const id = positiveId.safeParse(req.params.id);
    const input = ReviseNativeWordCopyBody.strict().safeParse(req.body);
    if (!id.success || !input.success) { res.status(400).json({ error: "Révision invalide." }); return; }
    const uploaded = await readCompletedDocumentUpload(input.data.assetId, services.actor(res).id);
    if (!uploaded || !/\.docx$/i.test(uploaded.asset.fileName)) { res.status(400).json({ error: "Téléversement Word privé indisponible." }); return; }
    try { inspectNativeWord(uploaded.bytes); } catch (error) { sendWordFailure(res, error); return; }
    const changed = await db.transaction(async tx => {
      const [document] = await tx.select().from(documentsTable).where(eq(documentsTable.id, id.data)).for("update");
      if (!document || document.assetId !== input.data.previousAssetId || document.contentType !== WORD_MIME) return false;
      const consumed = await consumeUpload(tx, uploaded.asset.id, services.actor(res).id, "document", "document");
      if (!consumed) return false;
      await tx.update(documentsTable).set({ assetId: consumed.id, objectPath: consumed.objectPath,
        fileName: consumed.fileName, fileSize: consumed.size, updatedAt: new Date() }).where(and(eq(documentsTable.id, id.data), eq(documentsTable.assetId, input.data.previousAssetId)));
      await tx.insert(activityLogsTable).values({ collaboratorId: services.actor(res).id, entityType: "document", entityId: id.data,
        action: "word_copy_revised", details: { previousAssetId: input.data.previousAssetId, assetId: consumed.id } });
      return true;
    });
    if (!changed) { res.status(409).json({ error: "Cette copie a changé ou n’est pas un document Word. Actualisez la bibliothèque." }); return; }
    res.json({ ok: true });
  });
  return router;
}
