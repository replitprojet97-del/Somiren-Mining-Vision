import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { DOMParser } from "@xmldom/xmldom";
import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";
import { validateDocumentImport } from "../routes/documentImportSecurity";
import type { DocumentDraft } from "./documentTemplates";
import { boundedWordParts } from "./boundedWordArchive";

const run = promisify(execFile);
export const WORD_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const metadataKeys = new Set(["title", "reference", "recipient", "subject", "signatory", "date"]);
let conversionRunning = false;

export class WordFileError extends Error {}

/** Strict subset: text placeholders only. No loops, raw XML, macros or remote relationships. */
export function inspectNativeWord(bytes: Uint8Array): { tokens: string[] } {
  if (!validateDocumentImport("modele.docx", WORD_MIME, bytes)) {
    throw new WordFileError("Fichier Word invalide, protégé ou trop volumineux (20 Mo maximum).");
  }
  let zip: PizZip;
  try { zip = new PizZip(bytes); } catch { throw new WordFileError("Archive Word illisible."); }
  const tokens = new Set<string>();
  let parts;
  try { parts = boundedWordParts(bytes); }
  catch { throw new WordFileError("Archive Word corrompue ou dépassant les limites de décompression."); }
  for (const { name, bytes: part } of parts) {
    if (!/\.(xml|rels)$/i.test(name)) continue;
    const xml = Buffer.from(part).toString("utf8");
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new WordFileError("Les entités XML ne sont pas autorisées.");
    const parsed = new DOMParser({
      onError: () => { throw new WordFileError("Structure XML Word invalide."); },
    }).parseFromString(xml, "text/xml");
    for (const paragraph of Array.from(parsed.getElementsByTagNameNS("*", "p"))) {
      const instruction = Array.from(paragraph.getElementsByTagNameNS("*", "instrText"))
        .map(node => node.textContent || "").join("");
      if (/DDE|INCLUDETEXT|INCLUDEPICTURE|DATABASE|HYPERLINK|(?:^|\s)LINK(?:\s|$)/i.test(instruction)) {
        throw new WordFileError("Ce document contient un champ actif ou externe non autorisé.");
      }
    }
    for (const node of Array.from(parsed.getElementsByTagName("*"))) {
      if (node.localName === "Relationship") {
        let target: string;
        try { target = decodeURIComponent(node.getAttribute("Target") || ""); }
        catch { throw new WordFileError("Référence Word invalide."); }
        const relation = node.getAttribute("Type") || "";
        const ownerDirectory = name.replace(/(?:^|\/)_rels\/[^/]+$/, "");
        const resolved = path.posix.normalize(path.posix.join(ownerDirectory, target.replaceAll("\\", "/")));
        if ((node.getAttribute("TargetMode") || "").toLowerCase() === "external"
          || /^(?:[a-z][a-z\d+.-]*:|\/\/|\\\\)/i.test(target)
          || resolved === ".." || resolved.startsWith("../")
          || /attachedTemplate|oleObject|aFChunk|vbaProject|activeX/i.test(relation)) {
          throw new WordFileError("Les liens externes, objets incorporés et modèles distants ne sont pas autorisés.");
        }
      }
      if (node.localName === "fldSimple" || node.localName === "instrText") {
        const instruction = (node.textContent || "") + " " + (node.getAttribute("w:instr") || "");
        if (/\b(?:DDE|DDEAUTO|INCLUDETEXT|INCLUDEPICTURE|LINK|DATABASE|HYPERLINK)\b/i.test(instruction)) {
          throw new WordFileError("Ce document contient un champ actif ou externe non autorisé.");
        }
      }
    }
  }
  try {
    // Compile now so malformed/unsupported markers fail before the source can become a template.
    const compiled = new Docxtemplater(zip, {
      delimiters: { start: "{{", end: "}}" },
      paragraphLoop: false,
      linebreaks: true,
      parser: tag => {
        if (!/^(?:field:)?[a-zA-Z0-9_-]{1,64}$/.test(tag) || (!tag.startsWith("field:") && !metadataKeys.has(tag))) {
          throw new WordFileError("Utilisez uniquement {{title}}, {{reference}}, {{recipient}}, {{subject}}, {{signatory}}, {{date}} ou {{field:identifiant}}.");
        }
        tokens.add(tag);
        if (tokens.size > 66) throw new WordFileError("Le modèle contient trop de champs.");
        return { get: (data: Record<string, string>) => data[tag] ?? "" };
      },
      errorLogging: false,
    });
    void compiled;
  } catch (error) {
    if (error instanceof WordFileError) throw error;
    throw new WordFileError("Les marqueurs Word sont invalides. Utilisez des champs simples comme {{field:contenu}}.");
  }
  return { tokens: [...tokens] };
}

export function fillNativeWord(source: Uint8Array, draft: DocumentDraft): Buffer {
  const { tokens } = inspectNativeWord(source);
  if (!tokens.length) return Buffer.from(source);
  const data: Record<string, string> = {
    title: draft.title, reference: draft.reference, recipient: draft.recipient,
    subject: draft.subject, signatory: draft.signatory, date: draft.documentDate,
  };
  for (const [key, value] of Object.entries(draft.values)) data[`field:${key}`] = String(value);
  try {
    const document = new Docxtemplater(new PizZip(source), {
      delimiters: { start: "{{", end: "}}" },
      linebreaks: true,
      errorLogging: false,
      parser: tag => ({ get: () => data[tag] ?? "" }),
    });
    document.render(data);
    return document.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" });
  } catch {
    throw new WordFileError("Impossible de remplir cette copie Word. Le modèle source n’a pas été modifié.");
  }
}

/** Conversion has a unique temporary profile, no shell, a timeout and single-process admission. */
export async function convertWordToPdf(source: Uint8Array): Promise<Buffer> {
  inspectNativeWord(source);
  if (conversionRunning) throw new WordFileError("Une conversion est déjà en cours. Réessayez dans quelques instants.");
  conversionRunning = true;
  let directory: string | undefined;
  try {
    directory = await mkdtemp(path.join(tmpdir(), "somiren-word-"));
    const profile = path.join(directory, "profile", "user");
    const { mkdir } = await import("node:fs/promises");
    await mkdir(profile, { recursive: true, mode: 0o700 });
    await writeFile(path.join(profile, "registrymodifications.xcu"),
      `<?xml version="1.0"?><oor:items xmlns:oor="http://openoffice.org/2001/registry"><item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item><item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>2</value></prop></item></oor:items>`,
      { mode: 0o600 });
    const input = path.join(directory, "document.docx");
    await writeFile(input, source, { mode: 0o600 });
    await run("libreoffice", [
      `-env:UserInstallation=${pathToFileURL(path.join(directory, "profile")).href}`,
      "--headless", "--nologo", "--nodefault", "--nolockcheck", "--norestore",
      "--convert-to", "pdf:writer_pdf_Export", "--outdir", directory, input,
    ], { timeout: 30_000, killSignal: "SIGKILL", maxBuffer: 256_000 });
    const output = path.join(directory, "document.pdf");
    const info = await stat(output);
    if (!info.size || info.size > 20 * 1024 * 1024) throw new WordFileError("Le PDF généré dépasse la taille autorisée.");
    const pdf = await readFile(output);
    if (!validateDocumentImport("document.pdf", "application/pdf", pdf)) throw new WordFileError("La conversion n’a pas produit un PDF valide.");
    return pdf;
  } catch (error) {
    if (error instanceof WordFileError) throw error;
    throw new WordFileError("Conversion PDF indisponible ou interrompue. Le DOCX reste téléchargeable et le modèle est intact.");
  } finally {
    if (directory) await rm(directory, { recursive: true, force: true });
    conversionRunning = false;
  }
}
