import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { uploadPrivateFile } from "@/lib/private-media";
import { MAX_DOC_BYTES } from "@/types/media";
import { C, Pill } from "../shared";
import { errorMessage, fetchBlob, isDocxFile, saveBlob, type NativeWord } from "./wordApi";

type Props = {
  template: { id: number; title: string; definition: { nativeWord?: NativeWord } };
  api: { post: (path: string, body?: any) => Promise<any> };
  onDone: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
};

const btn = "inline-flex items-center gap-1.5 rounded-md border bg-white px-3 py-2 text-[12px] font-semibold disabled:cursor-not-allowed disabled:opacity-50";

export function NativeBadge({ nativeWord }: { nativeWord: NativeWord }) {
  return <><Pill tone="moyenne">Word natif</Pill><span className="text-[11px]" style={{ color: C.inkSoft }}>Source révision {nativeWord.revision}</span></>;
}

export default function NativeSourceActions({ template, api, onDone, onError }: Props) {
  const native = template.definition.nativeWord!;
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"" | "download" | "replace">("");

  const download = async () => {
    setBusy("download"); onError("");
    try { saveBlob(await fetchBlob(`/admin/document-management/templates/${template.id}/word-source`), native.fileName || `${template.title}.docx`); }
    catch (e) { onError(errorMessage(e)); }
    finally { setBusy(""); }
  };

  const replace = async (file: File) => {
    if (!isDocxFile(file)) { onError("Seuls les fichiers Word .docx sont acceptés."); return; }
    if (file.size > MAX_DOC_BYTES) { onError("Fichier trop volumineux (20 Mo maximum)."); return; }
    if (!window.confirm(`Remplacer la source Word du modèle « ${template.title} » (révision ${native.revision}) par « ${file.name} » ? Les champs seront redétectés à partir des marqueurs. Les documents déjà produits ne sont pas modifiés.`)) return;
    setBusy("replace"); onError("");
    try {
      const assetId = await uploadPrivateFile(file, "document", file.name);
      await api.post(`/admin/document-management/templates/${template.id}/word-source`, { assetId, revision: native.revision });
      await onDone("Source Word du modèle remplacée.");
    } catch (e) { onError(errorMessage(e)); }
    finally { setBusy(""); }
  };

  return <>
    <button type="button" data-testid={`button-download-word-source-${template.id}`} className={btn} style={{ borderColor: C.line, color: C.ink }} disabled={!!busy} onClick={download}><Download size={14} />{busy === "download" ? "Téléchargement…" : "Source Word"}</button>
    <button type="button" data-testid={`button-replace-word-source-${template.id}`} className={btn} style={{ borderColor: C.line, color: C.ink }} disabled={!!busy} onClick={() => inputRef.current?.click()}><Upload size={14} />{busy === "replace" ? "Remplacement…" : "Remplacer la source"}</button>
    <input ref={inputRef} type="file" hidden accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void replace(f); }} />
  </>;
}
