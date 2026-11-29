import ExcelJS from "exceljs";
import mammoth from "mammoth";

export type OfficeDocumentPreview =
  | { format: "docx"; text: string }
  | { format: "xlsx"; sheets: Array<{ name: string; rows: string[][] }> };

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "object" && "text" in value && typeof value.text === "string") return value.text;
  return "";
}

export function parseOfficeDocumentPreview(format: "docx", bytes: Uint8Array): Promise<{ format: "docx"; text: string }>;
export function parseOfficeDocumentPreview(format: "xlsx", bytes: Uint8Array): Promise<{ format: "xlsx"; sheets: Array<{ name: string; rows: string[][] }> }>;
export function parseOfficeDocumentPreview(format: "docx" | "xlsx", bytes: Uint8Array): Promise<OfficeDocumentPreview>;
export async function parseOfficeDocumentPreview(format: "docx" | "xlsx", bytes: Uint8Array): Promise<OfficeDocumentPreview> {
  if (format === "docx") {
    const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) as any });
    return { format, text: result.value.slice(0, 100_000) };
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(bytes) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  if (workbook.worksheets.length === 0 || workbook.worksheets.length > 30) {
    throw new Error("Workbook worksheet count is outside supported limits");
  }
  const sheets = workbook.worksheets.map(sheet => {
    if (sheet.rowCount > 100_000 || sheet.columnCount > 500) {
      throw new Error("Workbook worksheet dimensions are outside supported limits");
    }
    const rows: string[][] = [];
    sheet.eachRow({ includeEmpty: false }, row => {
      if (rows.length >= 200) return;
      rows.push((row.values as unknown[]).slice(1, 31).map(value => cellText(value as ExcelJS.CellValue)));
    });
    return { name: sheet.name, rows };
  });
  return { format, sheets };
}
