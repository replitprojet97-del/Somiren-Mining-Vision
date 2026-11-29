import assert from "node:assert/strict";
import test from "node:test";
import {
  renderDocx,
  renderPdf,
  renderXlsx,
} from "../lib/documentRenderers";
import { starterDocumentTemplates, validateDocumentDraft } from "../lib/documentTemplates";
import {
  MAX_DOCUMENT_IMPORT_BYTES,
  validateDocumentImport,
} from "./documentImportSecurity";

const draftInput = {
  title: "Document de test",
  reference: "SMR-SEC-01",
  recipient: "Direction générale",
  subject: "Contrôle de sécurité",
  signatory: "A. Test",
  documentDate: "2026-11-29",
  departmentId: 1,
  caseId: null,
  taskId: null,
  values: { body: "Document contrôlé.", signatory: "A. Test" },
};

test("validates signatures and OOXML structure for the three supported imports", async () => {
  const docxTemplate = starterDocumentTemplates[0]!;
  const docxDraft = validateDocumentDraft(docxTemplate.definition, draftInput);
  const docx = await renderDocx(docxTemplate, docxDraft);

  const xlsxTemplate = starterDocumentTemplates.find(item => item.outputFormat === "xlsx")!;
  const xlsxDraft = validateDocumentDraft(xlsxTemplate.definition, {
    ...draftInput,
    values: { period: "2026", amount: "100", currency: "XOF", notes: "Contrôle" },
  });
  const xlsx = await renderXlsx(xlsxTemplate, xlsxDraft);

  const pdf = await renderPdf(docxTemplate, docxDraft);
  assert.equal(validateDocumentImport("courrier.pdf", "application/pdf", pdf)?.extension, "pdf");
  assert.equal(validateDocumentImport("courrier.docx", docxTemplate.definition ? "application/octet-stream" : "", docx)?.extension, "docx");
  assert.equal(validateDocumentImport("etat.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xlsx)?.extension, "xlsx");
});

test("rejects misleading extensions, malformed archives, and oversized imports", () => {
  const fakePdf = Buffer.from("%PDF-not-really\n%%EOF");
  assert.equal(validateDocumentImport("rapport.docx", "application/pdf", fakePdf), undefined);
  assert.equal(validateDocumentImport("rapport.exe", "application/octet-stream", fakePdf), undefined);
  assert.equal(validateDocumentImport("rapport.pdf", "application/pdf", Buffer.alloc(MAX_DOCUMENT_IMPORT_BYTES + 1)), undefined);
  assert.equal(validateDocumentImport("rapport.xlsx", "application/octet-stream", Buffer.from("PK\u0003\u0004")) , undefined);
});

test("rejects OOXML archives with expanded-size ZIP bomb declarations", async () => {
  const template = starterDocumentTemplates[0]!;
  const valid = await renderDocx(template, validateDocumentDraft(template.definition, draftInput));
  const corrupted = Buffer.from(valid);
  const centralHeader = Buffer.from([0x50, 0x4b, 0x01, 0x02]);
  const offset = corrupted.indexOf(centralHeader);
  assert.notEqual(offset, -1);
  corrupted.writeUInt32LE(0xffffffff, offset + 24);
  assert.equal(validateDocumentImport("rapport.docx", "application/octet-stream", corrupted), undefined);
});
