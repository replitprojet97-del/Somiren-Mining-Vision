import { createRequire } from "node:module";
import ExcelJS from "exceljs";
import { Document, Footer, HeadingLevel, Packer, Paragraph, TextRun, AlignmentType } from "docx";
import type { DocumentDraft, DocumentTemplateDefinition } from "./documentTemplates";
import { resolveTemplateText } from "./documentTemplates";

type OutputFormat = "pdf" | "docx" | "xlsx";
type TemplateForRender = { title: string; outputFormat: OutputFormat; definition: DocumentTemplateDefinition };

const require = createRequire(import.meta.url);
const PdfPrinter = require("pdfmake") as new (fonts: Record<string, Record<string, string>>) => {
  createPdfKitDocument(definition: Record<string, unknown>): NodeJS.ReadWriteStream;
};

const SOMIREN_NAVY = "#0E2233";
const SOMIREN_COPPER = "#8C3B33";

function getFieldLabel(definition: DocumentTemplateDefinition, fieldId: string): string {
  return definition.fields.find(field => field.id === fieldId)?.label ?? fieldId;
}

function getFieldValue(definition: DocumentTemplateDefinition, draft: DocumentDraft, fieldId: string): string {
  const field = definition.fields.find(item => item.id === fieldId);
  const value = draft.values[fieldId] ?? "";
  if (field?.type === "currency" && value && !/[\p{Sc}]/u.test(value)) return value;
  return value;
}

function addPdfBlock(
  block: DocumentTemplateDefinition["sections"][number]["blocks"][number],
  definition: DocumentTemplateDefinition,
  draft: DocumentDraft,
): Record<string, unknown> | undefined {
  if (block.type === "heading") return { text: resolveTemplateText(block.text, draft), style: "sectionHeading", margin: [0, 14, 0, 5] };
  if (block.type === "paragraph") {
    const text = resolveTemplateText(block.text, draft);
    return text ? { text, style: "body", margin: [0, 0, 0, 8] } : undefined;
  }
  const value = getFieldValue(definition, draft, block.fieldId);
  if (block.type === "signature") {
    return {
      stack: [
        { text: resolveTemplateText(block.text, draft), style: "label", margin: [0, 16, 0, 4] },
        { text: value || " ", style: "body" },
      ],
      unbreakable: true,
    };
  }
  const label = getFieldLabel(definition, block.fieldId);
  return value ? {
    stack: [
      { text: label, style: "label", margin: [0, 4, 0, 2] },
      { text: value, style: "body", margin: [0, 0, 0, 8] },
    ],
    unbreakable: true,
  } : undefined;
}

export async function renderPdf(template: TemplateForRender, draft: DocumentDraft): Promise<Buffer> {
  const printer = new PdfPrinter({
    SOMIREN: {
      normal: "Helvetica",
      bold: "Helvetica-Bold",
      italics: "Helvetica-Oblique",
      bolditalics: "Helvetica-BoldOblique",
    },
  });
  const content: Array<Record<string, unknown>> = [
    { text: "SOMIREN S.A.", style: "brand" },
    { text: draft.title, style: "title" },
    {
      table: {
        widths: [95, "*"],
        body: [
          ["Référence", draft.reference || "—"],
          ["Date", draft.documentDate || "—"],
          ...(draft.recipient ? [["Destinataire", draft.recipient]] : []),
          ...(draft.subject ? [["Objet", draft.subject]] : []),
        ],
      },
      layout: "noBorders",
      margin: [0, 0, 0, 14],
    },
  ];

  for (const section of template.definition.sections) {
    content.push({ text: resolveTemplateText(section.title, draft), style: "sectionHeading", margin: [0, 12, 0, 5] });
    for (const block of section.blocks) {
      const rendered = addPdfBlock(block, template.definition, draft);
      if (rendered) content.push(rendered);
    }
  }

  const doc = printer.createPdfKitDocument({
    pageSize: "A4",
    pageMargins: [54, 70, 54, 58],
    defaultStyle: { font: "SOMIREN", fontSize: 10, color: SOMIREN_NAVY },
    content,
    header: () => ({
      canvas: [{ type: "line", x1: 54, y1: 48, x2: 541, y2: 48, lineWidth: 1, lineColor: SOMIREN_COPPER }],
      margin: [0, 0, 0, 0],
    }),
    footer: (page: number, pageCount: number) => ({
      columns: [
        { text: resolveTemplateText(template.definition.footer, draft), color: SOMIREN_COPPER, fontSize: 8 },
        { text: `${page} / ${pageCount}`, alignment: "right", fontSize: 8 },
      ],
      margin: [54, 10, 54, 0],
    }),
    styles: {
      brand: { bold: true, color: SOMIREN_COPPER, fontSize: 11, characterSpacing: 1.2, margin: [0, 0, 0, 12] },
      title: { bold: true, color: SOMIREN_NAVY, fontSize: 20, margin: [0, 0, 0, 14] },
      sectionHeading: { bold: true, color: SOMIREN_COPPER, fontSize: 12 },
      label: { bold: true, color: SOMIREN_NAVY, fontSize: 9 },
      body: { fontSize: 10, lineHeight: 1.35 },
    },
  });
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.end();
  });
}

function paragraphsForBlock(
  block: DocumentTemplateDefinition["sections"][number]["blocks"][number],
  definition: DocumentTemplateDefinition,
  draft: DocumentDraft,
): Paragraph[] {
  if (block.type === "heading") {
    return [new Paragraph({ text: resolveTemplateText(block.text, draft), heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 100 } })];
  }
  if (block.type === "paragraph") {
    const text = resolveTemplateText(block.text, draft);
    return text ? [new Paragraph({ text, spacing: { after: 140 } })] : [];
  }
  const value = getFieldValue(definition, draft, block.fieldId);
  if (block.type === "signature") {
    return [
      new Paragraph({ text: resolveTemplateText(block.text, draft), spacing: { before: 360, after: 80 } }),
      new Paragraph({ children: [new TextRun({ text: value || " ", bold: true })] }),
    ];
  }
  if (!value) return [];
  return [
    new Paragraph({ children: [new TextRun({ text: `${getFieldLabel(definition, block.fieldId)} :`, bold: true })], spacing: { before: 100, after: 50 } }),
    ...value.split(/\r?\n/).map(line => new Paragraph({ text: line || " ", spacing: { after: 80 } })),
  ];
}

export async function renderDocx(template: TemplateForRender, draft: DocumentDraft): Promise<Buffer> {
  const children: Paragraph[] = [
    new Paragraph({ text: "SOMIREN S.A.", heading: HeadingLevel.HEADING_1, style: "SOMIRENBrand" }),
    new Paragraph({ text: draft.title, heading: HeadingLevel.TITLE, spacing: { after: 240 } }),
    new Paragraph({ children: [new TextRun({ text: "Référence : ", bold: true }), new TextRun(draft.reference || "—")] }),
    new Paragraph({ children: [new TextRun({ text: "Date : ", bold: true }), new TextRun(draft.documentDate || "—")] }),
    ...(draft.recipient ? [new Paragraph({ children: [new TextRun({ text: "Destinataire : ", bold: true }), new TextRun(draft.recipient)] })] : []),
    ...(draft.subject ? [new Paragraph({ children: [new TextRun({ text: "Objet : ", bold: true }), new TextRun(draft.subject)], spacing: { after: 240 } })] : []),
  ];
  for (const section of template.definition.sections) {
    children.push(new Paragraph({ text: resolveTemplateText(section.title, draft), heading: HeadingLevel.HEADING_2 }));
    for (const block of section.blocks) children.push(...paragraphsForBlock(block, template.definition, draft));
  }

  return Packer.toBuffer(new Document({
    creator: "SOMIREN S.A.",
    title: draft.title,
    subject: draft.subject,
    styles: {
      paragraphStyles: [{
        id: "SOMIRENBrand",
        name: "SOMIREN Brand",
        basedOn: "Normal",
        run: { color: SOMIREN_COPPER, bold: true, size: 28, font: "Arial" },
      }],
    },
    sections: [{
      properties: {
        page: {
          margin: { top: 1200, right: 1080, bottom: 1200, left: 1080 },
        },
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
             children: [new TextRun({ text: resolveTemplateText(template.definition.footer, draft), color: SOMIREN_COPPER, size: 16 })],
          })],
        }),
      },
      children,
    }],
  }));
}

export async function renderXlsx(template: TemplateForRender, draft: DocumentDraft): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SOMIREN S.A.";
  workbook.subject = draft.subject;
  workbook.title = draft.title;
  const sheetName = (template.definition.sections[0] ? resolveTemplateText(template.definition.sections[0].title, draft) : "Document")
    .replace(/[\\/?*:[\]]/g, " ")
    .trim()
    .slice(0, 31) || "Document";
  const sheet = workbook.addWorksheet(sheetName, { views: [{ state: "frozen", ySplit: 4 }] });
  sheet.columns = [{ width: 30 }, { width: 72 }];
  sheet.mergeCells("A1:B1");
  sheet.getCell("A1").value = "SOMIREN S.A.";
  sheet.getCell("A1").font = { bold: true, size: 15, color: { argb: "FF8C3B33" } };
  sheet.mergeCells("A2:B2");
  sheet.getCell("A2").value = draft.title;
  sheet.getCell("A2").font = { bold: true, size: 13, color: { argb: "FF0E2233" } };
  sheet.addRow(["Référence", draft.reference || "—"]);
  sheet.addRow(["Date", draft.documentDate || "—"]);
  if (draft.recipient) sheet.addRow(["Destinataire", draft.recipient]);
  if (draft.subject) sheet.addRow(["Objet", draft.subject]);

  for (const section of template.definition.sections) {
    const header = sheet.addRow([resolveTemplateText(section.title, draft)]);
    header.font = { bold: true, color: { argb: "FF8C3B33" }, size: 12 };
    for (const block of section.blocks) {
      if (block.type === "heading") {
        const heading = sheet.addRow([resolveTemplateText(block.text, draft)]);
        heading.font = { bold: true, color: { argb: "FF0E2233" } };
      } else if (block.type === "paragraph") {
        sheet.addRow([resolveTemplateText(block.text, draft)]);
      } else {
        const label = block.type === "signature" ? resolveTemplateText(block.text, draft) : getFieldLabel(template.definition, block.fieldId);
        const field = template.definition.fields.find(item => item.id === block.fieldId);
        const rawValue = getFieldValue(template.definition, draft, block.fieldId);
        const numericValue = field && (field.type === "number" || field.type === "currency")
          ? Number(rawValue.replace(",", "."))
          : Number.NaN;
        sheet.addRow([label, Number.isFinite(numericValue) && rawValue.trim() ? numericValue : rawValue]);
      }
    }
  }
  for (const row of sheet.getRows(1, sheet.rowCount) ?? []) {
    row.alignment = { vertical: "top", wrapText: true };
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function renderDocument(template: TemplateForRender, draft: DocumentDraft): Promise<{ bytes: Buffer; contentType: string; extension: string }> {
  if (template.outputFormat === "pdf") {
    return { bytes: await renderPdf(template, draft), contentType: "application/pdf", extension: "pdf" };
  }
  if (template.outputFormat === "docx") {
    return { bytes: await renderDocx(template, draft), contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", extension: "docx" };
  }
  return { bytes: await renderXlsx(template, draft), contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", extension: "xlsx" };
}
