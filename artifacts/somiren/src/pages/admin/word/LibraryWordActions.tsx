import { useRef, useState } from "react";
import { FileDown, FileUp } from "lucide-react";
import { uploadPrivateFile } from "@/lib/private-media";
import { MAX_DOC_BYTES } from "@/types/media";
import { C } from "../shared";
import { errorMessage, fetchBlob, isDocxFile, saveBlob } from "./wordApi";

type Props = {
  doc: any;
  api: { post: (path: string, body?: any) => Promise<any> };
  onDone: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
};

const btn = "inline-flex items-center gap-1.5 rounded-md border bg-white px-3 py-2 text-[12px] font-semibold disabled:cursor-not-allowed disabled:opacity-50";

export const isDocxDocument = (doc: any) => Boolean(doc?.assetId) && (String(doc.format || "").toLowerCase() === "docx" || /\.docx$/i.test(doc.fileName || ""));

export default function LibraryWordActions({ doc, api, onDone, onError }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"" | "pdf" | "revision">("");
  const base = (doc.fileName || doc.title || "document").replace(/\.docx$/i, "");

  const pdf = async () => {
    setBusy("pdf"); onError("");
    try { saveBlob(await fetchBlob(`/admin/document-management/documents/${doc.id}/pdf`), `${base}.pdf`); }
    catch (e) { onError(errorMessage(e)); }
    finally { setBusy(""); }
  };

  const reimport = async (file: File) => {
    if (!isDocxFile(file)) { onError("Seuls les fichiers Word .docx sont acceptés."); return; }
    if (file.size > MAX_DOC_BYTES) { onError("Fichier trop volumineux (20 Mo maximum)."); return; }
    if (!window.confirm(`Remplacer le fichier de « ${doc.title || doc.fileName} » par la version corrigée « ${file.name} » ? Le document conserve son service, son dossier, sa tâche et ses affectations.`)) return;
    setBusy("revision"); onError("");
    try {
      const assetId = await uploadPrivateFile(file, "document", file.name);
      await api.post(`/admin/document-management/documents/${doc.id}/word-revision`, { assetId, previousAssetId: doc.assetId });
      await onDone("Version Word corrigée enregistrée.");
    } catch (e) { onError(errorMessage(e)); }
    finally { setBusy(""); }
  };

  return <>
    <button type="button" data-testid={`button-download-pdf-${doc.id}`} className={btn} style={{ borderColor: C.line, color: C.ink }} disabled={!!busy} onClick={pdf}><FileDown size={14} />{busy === "pdf" ? "Conversion…" : "PDF"}</button>
    <button type="button" data-testid={`button-reimport-word-${doc.id}`} className={btn} style={{ borderColor: C.line, color: C.ink }} disabled={!!busy} onClick={() => inputRef.current?.click()}><FileUp size={14} />{busy === "revision" ? "Envoi…" : "Réimporter Word corrigé"}</button>
    <input ref={inputRef} type="file" hidden accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void reimport(f); }} />
  </>;
}
