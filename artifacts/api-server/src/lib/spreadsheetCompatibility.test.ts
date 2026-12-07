import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { PassThrough } from "node:stream";

test("patched archive dependencies preserve spreadsheet values, layout and formulas", async () => {
  const original = new ExcelJS.Workbook();
  const sheet = original.addWorksheet("Contrôle", { pageSetup: { paperSize: 9, fitToPage: true, fitToWidth: 1 } });
  sheet.columns = [{ header: "Référence", key: "reference", width: 26 }, { header: "Montant", key: "amount", width: 18 }];
  sheet.addRow({ reference: "EXEMPLE-001", amount: 1250 });
  sheet.getCell("B2").numFmt = '#,##0" FCFA"';
  sheet.getCell("B3").value = { formula: "SUM(B2:B2)", result: 1250 };
  sheet.getCell("A1").font = { bold: true, color: { argb: "FF173D32" } };
  const bytes = await original.xlsx.writeBuffer();
  const reopened = new ExcelJS.Workbook();
  await reopened.xlsx.load(bytes);
  const restored = reopened.getWorksheet("Contrôle")!;
  assert.equal(restored.getCell("A2").value, "EXEMPLE-001");
  assert.equal(restored.getCell("B2").value, 1250);
  assert.equal(restored.getCell("B3").formula, "SUM(B2:B2)");
  assert.equal(restored.getCell("B3").result, 1250);
  assert.equal(restored.getColumn(1).width, 26);
  assert.equal(restored.getCell("A1").font.bold, true);
  assert.equal(restored.pageSetup.fitToWidth, 1);
});

test("patched archive dependencies preserve streamed XLSX exports", async () => {
  const stream = new PassThrough();
  const chunks: Buffer[] = [];
  stream.on("data", chunk => chunks.push(Buffer.from(chunk)));
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream });
  const sheet = workbook.addWorksheet("Données");
  for (let i = 1; i <= 100; i++) sheet.addRow([`Ligne ${i}`, i * 2]).commit();
  sheet.commit();
  await workbook.commit();
  const restored = new ExcelJS.Workbook();
  await restored.xlsx.load(Buffer.concat(chunks) as unknown as Parameters<typeof restored.xlsx.load>[0]);
  assert.equal(restored.getWorksheet(1)!.rowCount, 100);
  assert.equal(restored.getWorksheet(1)!.getCell("B100").value, 200);
});
