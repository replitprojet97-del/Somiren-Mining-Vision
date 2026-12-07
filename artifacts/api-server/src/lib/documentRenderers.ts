import { createRequire } from "node:module";
import ExcelJS from "exceljs";
import {
  AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, ImageRun, PageNumber,
  Packer, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, WidthType,
} from "docx";
import type { DocumentDraft, DocumentTemplateDefinition } from "./documentTemplates";
import { resolveTemplateText } from "./documentTemplates";
import {
  SOMIREN_GOLD, SOMIREN_INK, SOMIREN_LETTERHEAD_BYTES, SOMIREN_LETTERHEAD_DATA_URI,
  SOMIREN_LINE, SOMIREN_MUTED, SOMIREN_NAVY, SOMIREN_PALE, SOMIREN_TAGLINE,
} from "./documentBrand";

type OutputFormat = "pdf" | "docx" | "xlsx";
type TemplateForRender = { title: string; outputFormat: OutputFormat; definition: DocumentTemplateDefinition };

const require = createRequire(import.meta.url);
const PdfPrinter = require("pdfmake") as new (fonts: Record<string, Record<string, string>>) => {
  createPdfKitDocument(definition: Record<string, unknown>): NodeJS.ReadWriteStream;
};

function getFieldLabel(definition: DocumentTemplateDefinition, fieldId: string): string {
  return definition.fields.find(field => field.id === fieldId)?.label ?? fieldId;
}

function getFieldValue(definition: DocumentTemplateDefinition, draft: DocumentDraft, fieldId: string): string {
  const field = definition.fields.find(item => item.id === fieldId);
  const value = draft.values[fieldId] ?? "";
  if (field?.type === "currency" && value && !/[\p{Sc}]/u.test(value)) return value;
  return value;
}

type MetadataPair = [[string, string], [string, string]];
const normalizedHeading = (text: string) => text.trim().replace(/[:\s]+$/u, "").toLocaleLowerCase("fr");
function repeatsHeading(label: string, heading: string | undefined): boolean {
  return !!heading && normalizedHeading(label) === normalizedHeading(heading);
}

function documentMetadataRows(template: TemplateForRender, draft: DocumentDraft): MetadataPair[] {
  const fields: Array<[string, string]> = [
    ["Référence", draft.reference || "—"],
    ["Date", draft.documentDate || "—"],
    ["Destinataire", draft.recipient || "—"],
    ["Objet", draft.subject || "—"],
    ["Signataire", draft.signatory || "—"],
    ["Type de document", template.title],
  ];
  const rows: MetadataPair[] = [];
  for (let index = 0; index < fields.length; index += 2) {
    rows.push([fields[index]!, fields[index + 1] ?? ["", ""]]);
  }
  return rows;
}

function addPdfBlock(
  block: DocumentTemplateDefinition["sections"][number]["blocks"][number],
  definition: DocumentTemplateDefinition,
  draft: DocumentDraft,
  precedingHeading?: string,
): Record<string, unknown> | undefined {
  if (block.type === "heading") return { text: resolveTemplateText(block.text, draft), headlineLevel: 1, style: "sectionHeading", margin: [0, 12, 0, 5] };
  if (block.type === "paragraph") {
    const text = resolveTemplateText(block.text, draft);
    return text ? { text, style: "body", margin: [0, 0, 0, 8] } : undefined;
  }
  const value = getFieldValue(definition, draft, block.fieldId);
  if (block.type === "signature") {
    return {
      columns: [
        { width: "*", text: "" },
        {
          width: 190,
          stack: [
            { text: resolveTemplateText(block.text, draft), style: "signatureLabel", alignment: "right", margin: [0, 18, 0, 4] },
            { canvas: [{ type: "line", x1: 0, y1: 0, x2: 190, y2: 0, lineWidth: 0.8, lineColor: SOMIREN_GOLD }] },
            { text: value || " ", style: "signatureName", alignment: "right", margin: [0, 3, 0, 0] },
          ],
        },
      ],
      // Keep normal signatures together without dropping an unusually long value.
      unbreakable: value.length < 500,
    };
  }
  const label = getFieldLabel(definition, block.fieldId);
  return value ? {
    stack: [
      ...(!repeatsHeading(label, precedingHeading) ? [{ text: label, headlineLevel: 2, style: "label", margin: [0, 4, 0, 2] }] : []),
      { text: value, style: "body", margin: [0, 0, 0, 8] },
    ],
    // A filled textarea can span several pages; an unbreakable stack loses it.
    unbreakable: false,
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
  const metadataBody = documentMetadataRows(template, draft).map(([left, right]) => [
    { text: left[0], style: "metaLabel" },
    { text: left[1], style: "metaValue" },
    { text: right[0], style: "metaLabel" },
    { text: right[1], style: "metaValue" },
  ]);
  const content: Array<Record<string, unknown>> = [
    { text: draft.title, style: "title" },
    {
      table: {
        widths: [76, "*", 76, "*"],
        body: metadataBody,
        dontBreakRows: true,
      },
      layout: {
        hLineColor: () => SOMIREN_LINE,
        vLineColor: () => SOMIREN_LINE,
        hLineWidth: () => 0.6,
        vLineWidth: () => 0.6,
        paddingLeft: () => 7,
        paddingRight: () => 7,
        paddingTop: () => 5,
        paddingBottom: () => 5,
      },
      margin: [0, 2, 0, 18],
    },
  ];

  for (const section of template.definition.sections) {
    const sectionTitle = resolveTemplateText(section.title, draft);
    const showTitle = !repeatsHeading(sectionTitle, draft.title) && !repeatsHeading(sectionTitle, template.title);
    if (showTitle) content.push({ text: sectionTitle, headlineLevel: 1, style: "sectionHeading", margin: [0, 12, 0, 5] });
    for (const [index, block] of section.blocks.entries()) {
      const following = section.blocks[index + 1];
      if (block.type === "heading" && following?.type === "field" && !draft.values[following.fieldId]?.trim()) continue;
      const previous = section.blocks[index - 1];
      const precedingHeading = index === 0 ? (showTitle ? sectionTitle : undefined) : previous?.type === "heading" ? resolveTemplateText(previous.text, draft) : undefined;
      const rendered = addPdfBlock(block, template.definition, draft, precedingHeading);
      if (rendered) content.push(rendered);
    }
  }

  const doc = printer.createPdfKitDocument({
    pageSize: "A4",
    pageMargins: [54, 94, 54, 72],
    defaultStyle: { font: "SOMIREN", fontSize: 10, color: SOMIREN_INK },
    content,
    pageBreakBefore: (node: { headlineLevel?: number }, following: unknown[], next: unknown[]) =>
      !!node.headlineLevel && following.length === 0 && next.length > 0,
    header: () => ({
      stack: [
        { image: SOMIREN_LETTERHEAD_DATA_URI, width: 212, height: 37, margin: [0, 0, 0, 7] },
        { canvas: [{ type: "line", x1: 0, y1: 0, x2: 487, y2: 0, lineWidth: 2.4, lineColor: SOMIREN_GOLD }] },
      ],
      margin: [54, 24, 54, 0],
    }),
    footer: (page: number, pageCount: number) => ({
      stack: [
        { canvas: [{ type: "line", x1: 54, y1: 0, x2: 541, y2: 0, lineWidth: 1, lineColor: SOMIREN_GOLD }], margin: [0, 0, 0, 5] },
        {
          columns: [
            { text: SOMIREN_TAGLINE, color: SOMIREN_NAVY, fontSize: 7.5 },
            { text: `Page ${page} / ${pageCount}`, alignment: "right", color: SOMIREN_MUTED, fontSize: 7.5 },
          ],
          margin: [54, 0, 54, 0],
        },
        { text: resolveTemplateText(template.definition.footer, draft), alignment: "center", color: SOMIREN_MUTED, fontSize: 7 },
      ],
      margin: [0, 0, 0, 0],
    }),
    styles: {
      title: { bold: true, color: SOMIREN_NAVY, fontSize: 17, characterSpacing: 0.3, margin: [0, 0, 0, 5] },
      subtitle: { color: SOMIREN_MUTED, fontSize: 9.5, margin: [0, 0, 0, 12] },
      sectionHeading: { bold: true, color: SOMIREN_NAVY, fontSize: 11.5 },
      label: { bold: true, color: SOMIREN_NAVY, fontSize: 8.5 },
      metaLabel: { bold: true, color: SOMIREN_NAVY, fillColor: SOMIREN_PALE, fontSize: 8 },
      metaValue: { color: SOMIREN_INK, fontSize: 8 },
      signatureLabel: { bold: true, color: SOMIREN_NAVY, fontSize: 9 },
      signatureName: { bold: true, color: SOMIREN_INK, fontSize: 10 },
      body: { fontSize: 10, lineHeight: 1.4 },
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
  precedingHeading?: string,
): Paragraph[] {
  if (block.type === "heading") {
    return [new Paragraph({
      text: resolveTemplateText(block.text, draft),
      heading: HeadingLevel.HEADING_2,
      keepNext: true,
      spacing: { before: 240, after: 100 },
      border: { bottom: { color: SOMIREN_GOLD.slice(1), size: 4, space: 4, style: BorderStyle.SINGLE } },
    })];
  }
  if (block.type === "paragraph") {
    const text = resolveTemplateText(block.text, draft);
    return text ? [new Paragraph({ text, spacing: { after: 140 } })] : [];
  }
  const value = getFieldValue(definition, draft, block.fieldId);
  if (block.type === "signature") {
    return [
      new Paragraph({
        text: resolveTemplateText(block.text, draft),
        alignment: AlignmentType.RIGHT,
        keepNext: value.length < 500,
        spacing: { before: 400, after: 80 },
      }),
      new Paragraph({
        children: [new TextRun({ text: "____________________________", color: SOMIREN_GOLD.slice(1) })],
        alignment: AlignmentType.RIGHT,
        keepNext: value.length < 500,
        spacing: { after: 60 },
      }),
      new Paragraph({
        children: [new TextRun({ text: value || " ", bold: true, color: SOMIREN_NAVY.slice(1) })],
        alignment: AlignmentType.RIGHT,
        spacing: { after: 160 },
      }),
    ];
  }
  if (!value) return [];
  return [
    ...(!repeatsHeading(getFieldLabel(definition, block.fieldId), precedingHeading) ? [new Paragraph({
      children: [new TextRun({ text: `${getFieldLabel(definition, block.fieldId)} :`, bold: true, color: SOMIREN_NAVY.slice(1) })],
      spacing: { before: 100, after: 50 },
      keepNext: true,
    })] : []),
    ...value.split(/\r?\n/).map(line => new Paragraph({ text: line || " ", spacing: { after: 80 } })),
  ];
}

function docxMetaCell(text: string, label = false): TableCell {
  return new TableCell({
    width: { size: label ? 1400 : 3400, type: WidthType.DXA },
    margins: { top: 90, bottom: 90, left: 100, right: 100 },
    ...(label ? { shading: { type: ShadingType.CLEAR, fill: SOMIREN_PALE.slice(1) } } : {}),
    children: [new Paragraph({
      children: [new TextRun({
        text: text || " ",
        bold: label,
        color: (label ? SOMIREN_NAVY : SOMIREN_INK).slice(1),
        size: 16,
      })],
      spacing: { before: 0, after: 0 },
    })],
  });
}

export async function renderDocx(template: TemplateForRender, draft: DocumentDraft): Promise<Buffer> {
  const children: Array<Paragraph | Table> = [
    new Paragraph({
      text: draft.title,
      style: "SOMIRENTitle",
      spacing: { before: 80, after: 80 },
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      columnWidths: [1400, 3400, 1400, 3400],
      layout: TableLayoutType.FIXED,
      borders: {
        top: { style: BorderStyle.SINGLE, size: 4, color: SOMIREN_LINE.slice(1) },
        bottom: { style: BorderStyle.SINGLE, size: 4, color: SOMIREN_LINE.slice(1) },
        left: { style: BorderStyle.SINGLE, size: 4, color: SOMIREN_LINE.slice(1) },
        right: { style: BorderStyle.SINGLE, size: 4, color: SOMIREN_LINE.slice(1) },
        insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: SOMIREN_LINE.slice(1) },
        insideVertical: { style: BorderStyle.SINGLE, size: 4, color: SOMIREN_LINE.slice(1) },
      },
      rows: documentMetadataRows(template, draft).map(([left, right]) => new TableRow({
        cantSplit: true,
        children: [
          docxMetaCell(left[0], true),
          docxMetaCell(left[1]),
          docxMetaCell(right[0], true),
          docxMetaCell(right[1]),
        ],
      })),
    }),
    new Paragraph({ text: " ", spacing: { after: 120 } }),
  ];
  for (const section of template.definition.sections) {
    const sectionTitle = resolveTemplateText(section.title, draft);
    const showTitle = !repeatsHeading(sectionTitle, draft.title) && !repeatsHeading(sectionTitle, template.title);
    if (showTitle) children.push(new Paragraph({
      text: sectionTitle,
      heading: HeadingLevel.HEADING_2,
      keepNext: true,
      spacing: { before: 220, after: 120 },
      border: { bottom: { color: SOMIREN_GOLD.slice(1), size: 5, space: 4, style: BorderStyle.SINGLE } },
    }));
    for (const [index, block] of section.blocks.entries()) {
      const following = section.blocks[index + 1];
      if (block.type === "heading" && following?.type === "field" && !draft.values[following.fieldId]?.trim()) continue;
      const previous = section.blocks[index - 1];
      const heading = index === 0 ? (showTitle ? sectionTitle : undefined) : previous?.type === "heading" ? resolveTemplateText(previous.text, draft) : undefined;
      children.push(...paragraphsForBlock(block, template.definition, draft, heading));
    }
  }

  return Packer.toBuffer(new Document({
    creator: "SOMIREN S.A.",
    title: draft.title,
    subject: draft.subject,
    styles: {
      default: {
        document: { run: { font: "Arial", size: 20, color: SOMIREN_INK.slice(1) } },
        heading1: { run: { font: "Arial", bold: true, color: SOMIREN_NAVY.slice(1) } },
        heading2: { run: { font: "Arial", bold: true, color: SOMIREN_NAVY.slice(1), size: 24 } },
      },
      paragraphStyles: [
        {
          id: "SOMIRENTitle",
          name: "SOMIREN Title",
          basedOn: "Normal",
          run: { color: SOMIREN_NAVY.slice(1), bold: true, size: 30, font: "Arial" },
        },
        {
          id: "SOMIRENSubtitle",
          name: "SOMIREN Subtitle",
          basedOn: "Normal",
          run: { color: SOMIREN_MUTED.slice(1), size: 18, font: "Arial" },
        },
      ],
    },
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1500, right: 1123, bottom: 1250, left: 1123, header: 460, footer: 500 },
        },
      },
      headers: {
        default: new Header({
          children: [new Paragraph({
            children: [new ImageRun({
              type: "png",
              data: SOMIREN_LETTERHEAD_BYTES,
              transformation: { width: 212, height: 37 },
            })],
            border: { bottom: { color: SOMIREN_GOLD.slice(1), size: 14, space: 8, style: BorderStyle.SINGLE } },
            spacing: { after: 0 },
          })],
        }),
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              children: [
                new TextRun({ text: SOMIREN_TAGLINE, color: SOMIREN_NAVY.slice(1), size: 14 }),
                new TextRun({ text: "     ·     Page ", color: SOMIREN_MUTED.slice(1), size: 14 }),
                new TextRun({ children: [PageNumber.CURRENT], size: 14 }),
                new TextRun({ text: " / ", color: SOMIREN_MUTED.slice(1), size: 14 }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 14 }),
              ],
              border: { top: { color: SOMIREN_GOLD.slice(1), size: 8, space: 6, style: BorderStyle.SINGLE } },
              spacing: { after: 35 },
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({
                text: resolveTemplateText(template.definition.footer, draft),
                color: SOMIREN_MUTED.slice(1),
                size: 13,
              })],
            }),
          ],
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
  workbook.company = "SOMIREN S.A.";
  const sheetName = (template.definition.sections[0] ? resolveTemplateText(template.definition.sections[0].title, draft) : "Document")
    .replace(/[\\/?*:[\]]/g, " ")
    .trim()
    .slice(0, 31) || "Document";
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: "frozen", ySplit: 6 }],
    pageSetup: {
      paperSize: 9,
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.45, right: 0.45, top: 0.6, bottom: 0.6, header: 0.25, footer: 0.25 },
    },
  });
  sheet.columns = [{ width: 26 }, { width: 46 }, { width: 23 }, { width: 40 }];
  sheet.mergeCells("A1:B2");
  sheet.getCell("A1").value = "";
  sheet.mergeCells("C1:D1");
  sheet.mergeCells("C2:D2");
  const logoId = workbook.addImage({ base64: SOMIREN_LETTERHEAD_DATA_URI, extension: "png" });
  sheet.addImage(logoId, "A1:B2");
  sheet.getCell("C1").value = template.title.toLocaleUpperCase("fr-FR");
  sheet.getCell("C1").font = { bold: true, size: 15, color: { argb: `FF${SOMIREN_NAVY.slice(1)}` } };
  sheet.getCell("C1").alignment = { vertical: "middle", wrapText: true };
  sheet.getCell("C2").value = draft.title;
  sheet.getCell("C2").font = { bold: true, size: 12, color: { argb: `FF${SOMIREN_INK.slice(1)}` } };
  sheet.getCell("C2").alignment = { vertical: "middle", wrapText: true };
  sheet.getRow(1).height = 30;
  sheet.getRow(2).height = 23;
  sheet.getRow(3).height = 10;

  const metadataRows: Array<[string, string, string, string]> = [
    ["Référence", draft.reference || "—", "Date", draft.documentDate || "—"],
    ["Destinataire", draft.recipient || "—", "Objet", draft.subject || "—"],
    ["Signataire", draft.signatory || "—", "Format", template.outputFormat.toUpperCase()],
  ];
  for (const values of metadataRows) {
    const row = sheet.addRow(values);
    row.height = 26;
    [1, 3].forEach(column => {
      const cell = row.getCell(column);
      cell.font = { bold: true, color: { argb: `FF${SOMIREN_NAVY.slice(1)}` }, size: 9 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${SOMIREN_PALE.slice(1)}` } };
    });
    [2, 4].forEach(column => {
      row.getCell(column).font = { color: { argb: `FF${SOMIREN_INK.slice(1)}` }, size: 10 };
    });
    row.eachCell(cell => {
      cell.alignment = { vertical: "middle", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: `FF${SOMIREN_LINE.slice(1)}` } },
        bottom: { style: "thin", color: { argb: `FF${SOMIREN_LINE.slice(1)}` } },
        left: { style: "thin", color: { argb: `FF${SOMIREN_LINE.slice(1)}` } },
        right: { style: "thin", color: { argb: `FF${SOMIREN_LINE.slice(1)}` } },
      };
    });
  }
  sheet.addRow([]);

  for (const section of template.definition.sections) {
    const header = sheet.addRow([resolveTemplateText(section.title, draft)]);
    sheet.mergeCells(header.number, 1, header.number, 4);
    header.height = 25;
    header.font = { bold: true, color: { argb: `FF${SOMIREN_NAVY.slice(1)}` }, size: 12 };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${SOMIREN_PALE.slice(1)}` } };
    header.border = { bottom: { style: "medium", color: { argb: `FF${SOMIREN_GOLD.slice(1)}` } } };
    for (const block of section.blocks) {
      if (block.type === "heading") {
        const heading = sheet.addRow([resolveTemplateText(block.text, draft)]);
        sheet.mergeCells(heading.number, 1, heading.number, 4);
        heading.font = { bold: true, color: { argb: `FF${SOMIREN_NAVY.slice(1)}` }, size: 10 };
        heading.border = { bottom: { style: "thin", color: { argb: `FF${SOMIREN_LINE.slice(1)}` } } };
      } else if (block.type === "paragraph") {
        const paragraph = sheet.addRow([resolveTemplateText(block.text, draft)]);
        sheet.mergeCells(paragraph.number, 1, paragraph.number, 4);
        paragraph.height = 28;
      } else {
        const label = block.type === "signature" ? resolveTemplateText(block.text, draft) : getFieldLabel(template.definition, block.fieldId);
        const field = template.definition.fields.find(item => item.id === block.fieldId);
        const rawValue = getFieldValue(template.definition, draft, block.fieldId);
        const numericValue = field && (field.type === "number" || field.type === "currency")
          ? Number(rawValue.replace(",", "."))
          : Number.NaN;
        const row = sheet.addRow([label, Number.isFinite(numericValue) && rawValue.trim() ? numericValue : rawValue]);
        sheet.mergeCells(row.number, 2, row.number, 4);
        row.height = block.type === "signature" ? 26 : Math.max(22, Math.min(90, Math.ceil(rawValue.length / 58) * 18));
        row.getCell(1).font = { bold: true, color: { argb: `FF${SOMIREN_NAVY.slice(1)}` }, size: 9 };
        row.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${SOMIREN_PALE.slice(1)}` } };
        row.getCell(2).font = { color: { argb: `FF${SOMIREN_INK.slice(1)}` }, size: 10 };
        row.eachCell(cell => {
          cell.alignment = { vertical: "top", wrapText: true };
          cell.border = {
            bottom: { style: "thin", color: { argb: `FF${SOMIREN_LINE.slice(1)}` } },
            left: { style: "thin", color: { argb: `FF${SOMIREN_LINE.slice(1)}` } },
            right: { style: "thin", color: { argb: `FF${SOMIREN_LINE.slice(1)}` } },
          };
        });
      }
    }
  }
  const footer = sheet.addRow([resolveTemplateText(template.definition.footer, draft)]);
  sheet.mergeCells(footer.number, 1, footer.number, 4);
  footer.font = { italic: true, color: { argb: `FF${SOMIREN_MUTED.slice(1)}` }, size: 9 };
  footer.border = { top: { style: "thin", color: { argb: `FF${SOMIREN_GOLD.slice(1)}` } } };
  sheet.headerFooter.oddFooter = `&L${SOMIREN_TAGLINE}&RPage &P / &N`;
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
