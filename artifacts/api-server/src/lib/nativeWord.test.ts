import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { Document, Footer, Header, Packer, Paragraph, Table, TableCell, TableRow, TextRun } from "docx";
import PizZip from "pizzip";
import mammoth from "mammoth";
import { convertWordToPdf, fillNativeWord, inspectNativeWord, WordFileError } from "./nativeWord";
import type { DocumentDraft } from "./documentTemplates";

const draft: DocumentDraft = {
  title: "Copie de travail", reference: "TEST-001", recipient: "Équipe de test", subject: "",
  signatory: "Administration", documentDate: "2026-11-29", departmentId: 1, caseId: null, taskId: null,
  values: { contenu: "Texte <test> & accents éè\nDeuxième ligne" },
};
const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

async function fixture() {
  return Packer.toBuffer(new Document({
    sections: [{
      headers: { default: new Header({ children: [new Paragraph("SOMIREN — En-tête conservé")] }) },
      footers: { default: new Footer({ children: [new Paragraph("Diffusion contrôlée")] }) },
      children: [
        new Paragraph({ children: [new TextRun({ text: "{{title}}", bold: true, color: "142744" })] }),
        new Table({ rows: [new TableRow({ children: [
          new TableCell({ children: [new Paragraph("Référence")] }),
          new TableCell({ children: [new Paragraph("{{reference}}")] }),
        ] })] }),
        new Paragraph({ children: [
          new TextRun({ text: "{{field:", italics: true }), new TextRun({ text: "contenu}}", italics: true }),
        ] }),
      ],
    }],
  }));
}

test("native Word discovers split-run markers and preserves template bytes and page components", async () => {
  const source = await fixture();
  const originalDigest = digest(source);
  assert.deepEqual(inspectNativeWord(source).tokens.sort(), ["field:contenu", "reference", "title"]);
  const first = fillNativeWord(source, draft);
  const second = fillNativeWord(source, { ...draft, title: "Autre copie", values: { contenu: "Document indépendant" } });
  assert.equal(digest(source), originalDigest, "Rendering must never mutate source bytes");
  const sourceZip = new PizZip(source);
  const copyZip = new PizZip(first);
  for (const name of ["word/styles.xml", "word/header1.xml", "word/footer1.xml"]) {
    assert.equal(copyZip.file(name)!.asText(), sourceZip.file(name)!.asText(), `${name} must retain its source styling`);
  }
  const text = (await mammoth.extractRawText({ buffer: first })).value;
  assert.match(text, /Copie de travail/);
  assert.match(text, /Texte <test> & accents éè/);
  assert.match(text, /Deuxième ligne/);
  assert.match(copyZip.file("word/document.xml")!.asText(), /<w:tbl/);
  assert.match((await mammoth.extractRawText({ buffer: second })).value, /Autre copie/);
  assert.doesNotMatch((await mammoth.extractRawText({ buffer: second })).value, /Copie de travail/);
});

test("native Word rejects remote relationships, active fields, XML entities and template expressions", async () => {
  const source = await fixture();
  const modify = (name: string, transform: (xml: string) => string) => {
    const zip = new PizZip(source);
    zip.file(name, transform(zip.file(name)!.asText()));
    return zip.generate({ type: "nodebuffer" });
  };
  const external = modify("word/_rels/document.xml.rels", xml => xml.replace("</Relationships>", '<Relationship Id="evil" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" TargetMode="Exter&#110;al" Target="https://example.invalid/private"/></Relationships>'));
  assert.throws(() => inspectNativeWord(external), WordFileError);
  const field = modify("word/document.xml", xml => xml.replace("<w:body>", '<w:body><w:p><w:r><w:instrText>DDEAUTO external</w:instrText></w:r></w:p>'));
  assert.throws(() => inspectNativeWord(field), /champ actif/);
  const entity = modify("word/document.xml", xml => xml.replace("<w:document", '<!DOCTYPE test [<!ENTITY secret SYSTEM "file:///etc/passwd">]><w:document'));
  assert.throws(() => inspectNativeWord(entity), /entités XML/);
  const expression = modify("word/document.xml", xml => xml.replace("{{title}}", "{{title.toString()}}"));
  assert.throws(() => inspectNativeWord(expression), WordFileError);
  const splitField = modify("word/document.xml", xml => xml.replace("<w:body>", '<w:body><w:p><w:r><w:instrText>DD</w:instrText></w:r><w:r><w:instrText>EAUTO external</w:instrText></w:r></w:p>'));
  assert.throws(() => inspectNativeWord(splitField), /champ actif/);
  const lyingSize = new PizZip(source).generate({ type: "nodebuffer", compression: "DEFLATE" });
  for (let offset = 0; offset < lyingSize.length - 46; offset++) {
    if (lyingSize.readUInt32LE(offset) === 0x02014b50) {
      const length = lyingSize.readUInt16LE(offset + 28);
      if (lyingSize.subarray(offset + 46, offset + 46 + length).toString() === "word/document.xml") {
        lyingSize.writeUInt32LE(16, offset + 24);
        break;
      }
    }
  }
  assert.throws(() => inspectNativeWord(lyingSize), /limites de décompression/);
});

test("native Word without placeholders remains a reusable independent copy", async () => {
  const source = await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph("Texte source inchangé")] }] }));
  assert.deepEqual(inspectNativeWord(source).tokens, []);
  const copy = fillNativeWord(source, { ...draft, values: {} });
  assert.ok(copy.equals(source), "Unmarked templates must produce an exact byte copy");
  assert.equal((await mammoth.extractRawText({ buffer: copy })).value, (await mammoth.extractRawText({ buffer: source })).value);
});

test("native PDF conversion consumes the filled copy and leaves source untouched", async () => {
  const source = await fixture();
  const before = digest(source);
  const pdf = await convertWordToPdf(fillNativeWord(source, draft));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.equal(digest(source), before);
});
