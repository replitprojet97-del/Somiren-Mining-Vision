import assert from "node:assert/strict";
import test from "node:test";
import mammoth from "mammoth";
import ExcelJS from "exceljs";
import {
  documentTemplateDefinitionSchema,
  resolveTemplateText,
  starterDocumentTemplates,
  validateDocumentDraft,
} from "./documentTemplates";
import { renderDocx, renderPdf, renderXlsx } from "./documentRenderers";
import { parseOfficeDocumentPreview } from "./documentPreview";

const baseDraft = {
  title: "Rapport d’essai",
  reference: "SMR-TEST-01",
  recipient: "Direction générale",
  subject: "Vérification des rendus",
  signatory: "A. Test",
  documentDate: "2026-11-29",
  departmentId: 1,
  caseId: null,
  taskId: null,
};

test("template structure rejects repeated ids and references to missing fields", () => {
  const invalid = structuredClone(starterDocumentTemplates[0].definition);
  invalid.sections[0]!.blocks.push({ id: "salutation", type: "field", fieldId: "missing" });
  assert.equal(documentTemplateDefinitionSchema.safeParse(invalid).success, false);
  const invalidPlaceholder = structuredClone(starterDocumentTemplates[0].definition);
  invalidPlaceholder.sections[0]!.blocks.push({ id: "unknown-token", type: "paragraph", text: "{{field:not_configured}}" });
  assert.equal(documentTemplateDefinitionSchema.safeParse(invalidPlaceholder).success, false);
});

test("draft validation requires required values and rejects unknown fields", () => {
  const definition = starterDocumentTemplates[0]!.definition;
  assert.throws(
    () => validateDocumentDraft(definition, { ...baseDraft, values: { body: "Texte" } }),
    /Required field is missing/,
  );
  assert.throws(
    () => validateDocumentDraft(definition, { ...baseDraft, values: { body: "Texte", signatory: "A. Test", extra: "x" } }),
    /unknown template field/,
  );
  assert.equal(
    validateDocumentDraft(definition, { ...baseDraft, values: { body: "Texte", signatory: "A. Test" } }).values.body,
    "Texte",
  );
});

test("the shared draft values feed PDF and editable DOCX output", async () => {
  const template = starterDocumentTemplates[0]!;
  const draft = validateDocumentDraft(template.definition, {
    ...baseDraft,
    values: { body: "Texte validé par l’administration.", signatory: "A. Test" },
  });
  assert.equal(resolveTemplateText("{{title}} — {{field:body}}", draft), "Rapport d’essai — Texte validé par l’administration.");

  const pdf = await renderPdf(template, draft);
  assert.ok(pdf.subarray(0, 5).equals(Buffer.from("%PDF-")));
  assert.ok(pdf.includes(Buffer.from("%%EOF")));
  assert.ok(pdf.includes(Buffer.from("/Subtype /Image")), "PDF must embed the institutional letterhead image");

  const docx = await renderDocx(template, draft);
  const extracted = await mammoth.extractRawText({ buffer: docx });
  assert.match(extracted.value, /Texte validé par l’administration/);
  assert.match(extracted.value, /SMR-TEST-01/);
  assert.match(extracted.value, /Rapport d’essai/);
  const preview = await parseOfficeDocumentPreview("docx", docx);
  assert.equal(preview.format, "docx");
  assert.match(preview.text, /Texte validé par l’administration/);
});

test("section titles and footers use the same draft placeholders as the preview", async () => {
  const source = starterDocumentTemplates[0]!;
  const definition = structuredClone(source.definition);
  definition.sections[0]!.title = "{{field:body}}";
  definition.footer = "Signataire : {{field:signatory}}";
  const parsedDefinition = documentTemplateDefinitionSchema.parse(definition);
  const draft = validateDocumentDraft(parsedDefinition, {
    ...baseDraft,
    values: { body: "Intitulé saisi", signatory: "A. Test" },
  });
  assert.equal(resolveTemplateText(parsedDefinition.footer, draft), "Signataire : A. Test");
  const rendered = await renderDocx({ ...source, definition: parsedDefinition }, draft);
  const preview = await parseOfficeDocumentPreview("docx", rendered);
  assert.match(preview.text, /Intitulé saisi/);
});

test("financial template renders a readable XLSX without turning text into formulas", async () => {
  const template = starterDocumentTemplates.find(item => item.outputFormat === "xlsx")!;
  const draft = validateDocumentDraft(template.definition, {
    ...baseDraft,
    values: { period: "2026-Q4", amount: "=1+1", currency: "XOF", notes: "Prévision" },
  });
  const bytes = await renderXlsx(template, draft);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(bytes) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const sheet = workbook.worksheets[0]!;
  assert.equal(sheet.getImages().length, 1, "Spreadsheet must embed the institutional letterhead");
  assert.equal(sheet.pageSetup.fitToWidth, 1);
  assert.match(sheet.headerFooter.oddFooter ?? "", /Page &P \/ &N/);
  const amount = sheet.getRows(1, sheet.rowCount)!.find(row => row.getCell(1).text === "Montant")?.getCell(2);
  assert.equal(amount?.value, "=1+1");
  assert.equal(amount?.type, ExcelJS.ValueType.String);
  const numericDraft = validateDocumentDraft(template.definition, {
    ...baseDraft,
    values: { period: "2026-Q4", amount: "1250.5", currency: "XOF", notes: "Prévision" },
  });
  const numericBytes = await renderXlsx(template, numericDraft);
  const numericWorkbook = new ExcelJS.Workbook();
  await numericWorkbook.xlsx.load(Buffer.from(numericBytes) as unknown as Parameters<typeof numericWorkbook.xlsx.load>[0]);
  const numericAmount = numericWorkbook.worksheets[0]!.getRows(1, numericWorkbook.worksheets[0]!.rowCount)!
    .find(row => row.getCell(1).text === "Montant")?.getCell(2);
  assert.equal(numericAmount?.value, 1250.5);
  assert.equal(numericAmount?.type, ExcelJS.ValueType.Number);
  const preview = await parseOfficeDocumentPreview("xlsx", bytes);
  assert.equal(preview.format, "xlsx");
  assert.ok(preview.sheets[0]?.rows.some(row => row.includes("2026-Q4")));
});
