import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { RenderAdminDocumentTemplateBody } from "@workspace/api-zod";
import { renderPdf } from "./documentRenderers";
import { documentDraftSchema, validateDocumentDraft, type DocumentDraft, type DocumentTemplateDefinition } from "./documentTemplates";

const extractorAvailable = !spawnSync("pdftotext", ["-v"]).error;
const draft: DocumentDraft = {
  title: "Contrôle de pagination", reference: "TEST-PDF", recipient: "Direction de test",
  subject: "Conservation du texte long", signatory: "Vérification", documentDate: "2026-12-07",
  departmentId: 1, caseId: null, taskId: null, values: {},
};
const definition: DocumentTemplateDefinition = {
  version: 1, footer: "Document de test",
  fields: [{ id: "content", label: "Compte rendu", type: "textarea", required: true }],
  sections: [{ id: "report", title: "Rapport", blocks: [{ id: "body", type: "field", fieldId: "content" }] }],
};

for (const signature of [false, true]) {
  test(`PDF retains every paragraph across pages in a ${signature ? "signature" : "text"} field`, {
    skip: !extractorAvailable && "Install Poppler pdftotext to verify PDF text retention",
  }, async () => {
    const template = structuredClone(definition);
    if (signature) template.sections[0]!.blocks[0] = { id: "sign", type: "signature", fieldId: "content", text: "Visa" };
    const paragraphs = Array.from({ length: 80 }, (_, i) =>
      `PARAGRAPHE${String(i + 1).padStart(3, "0")} — Contrôle des responsabilités, des échéances et des pièces justificatives. Le texte intégral doit rester lisible dans le document final.`);
    const filled = validateDocumentDraft(template, {
      ...draft, values: { content: paragraphs.join("\n\n") },
    });
    assert.ok(filled.values.content!.length > 10000, "Exercise the former request-size boundary");
    assert.equal(RenderAdminDocumentTemplateBody.safeParse(filled).success, true, "API and renderer must accept the same long draft");
    const pdf = await renderPdf({ title: draft.title, outputFormat: "pdf", definition: template }, filled);
    const extracted = spawnSync("pdftotext", ["-", "-"], { input: pdf, maxBuffer: 8 * 1024 * 1024 });
    assert.equal(extracted.status, 0, extracted.stderr.toString());
    const text = extracted.stdout.toString("utf8");
    assert.ok(text.split("\f").length > 2, "Expected genuinely multi-page output");
    for (let i = 1; i <= 80; i++) assert.ok(text.includes(`PARAGRAPHE${String(i).padStart(3, "0")}`), `Paragraph ${i} was lost`);
    assert.equal((text.match(/PARAGRAPHE\d{3}/g) || []).length, 80, "Paragraphs must not be duplicated");
  });
}

test("document size limits are explicit and never truncate an accepted draft", () => {
  assert.equal(documentDraftSchema.parse({ ...draft, values: { content: "a".repeat(50000) } }).values.content!.length, 50000);
  assert.equal(documentDraftSchema.safeParse({ ...draft, values: { content: "a".repeat(50001) } }).success, false);
  assert.equal(documentDraftSchema.safeParse({ ...draft, values: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`field${i}`, "a".repeat(45000)])) }).success, false);
});
