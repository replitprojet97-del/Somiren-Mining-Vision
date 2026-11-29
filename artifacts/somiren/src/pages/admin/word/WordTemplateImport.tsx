import { useState } from "react";
import { FileUp } from "lucide-react";
import { uploadPrivateFile } from "@/lib/private-media";
import { MAX_DOC_BYTES } from "@/types/media";
import { C, Field, Input, PrimaryBtn, SectionCard, Pill } from "../shared";
import { errorMessage, isDocxFile } from "./wordApi";

type Props = {
  api: { post: (path: string, body?: any) => Promise<any> };
  departments: { id: number; name: string; isActive: boolean }[];
  onImported: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
};

export default function WordTemplateImport({ api, departments, onImported, onError }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [departmentIds, setDepartmentIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0);

  const submit = async () => {
    if (!file) { onError("Choisissez un fichier Word (.docx)."); return; }
    if (!title.trim() || !category.trim()) { onError("Le titre et la catégorie du modèle sont obligatoires."); return; }
    setBusy(true); onError("");
    try {
      const assetId = await uploadPrivateFile(file, "document", file.name);
      const result = await api.post("/admin/document-management/word-templates", { assetId, title: title.trim(), category: category.trim(), departmentIds });
      const count = result?.template?.definition?.fields?.length ?? 0;
      setFile(null); setTitle(""); setCategory(""); setDepartmentIds([]); setInputKey(k => k + 1);
      await onImported(count ? `Modèle Word importé : ${count} champ(s) détecté(s).` : "Modèle Word importé sans marqueur : il sera reproduit à l’identique.");
    } catch (e) { onError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  return <SectionCard title="Importer un modèle Word" action={<Pill tone="info">DOCX natif</Pill>}>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Fichier Word *"><Input key={inputKey} data-testid="input-word-template-file" aria-label="Fichier Word du modèle" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e: any) => {
        const next: File | null = e.target.files?.[0] || null;
        if (next && !isDocxFile(next)) { onError("Seuls les fichiers Word .docx sont acceptés."); e.target.value = ""; setFile(null); return; }
        if (next && next.size > MAX_DOC_BYTES) { onError("Fichier trop volumineux (20 Mo maximum)."); e.target.value = ""; setFile(null); return; }
        onError(""); setFile(next);
        if (next && !title) setTitle(next.name.replace(/\.docx$/i, ""));
      }} /></Field>
      <Field label="Titre du modèle *"><Input data-testid="input-word-template-title" aria-label="Titre du modèle Word" value={title} onChange={(e: any) => setTitle(e.target.value)} /></Field>
      <Field label="Catégorie *"><Input data-testid="input-word-template-category" aria-label="Catégorie du modèle Word" value={category} onChange={(e: any) => setCategory(e.target.value)} placeholder="Courrier, note de service…" /></Field>
      <Field label="Services associés"><div className="grid gap-2 rounded-md border p-3" style={{ borderColor: C.line }}>
        {departments.filter(d => d.isActive).length ? departments.filter(d => d.isActive).map(d => <label key={d.id} className="flex items-center gap-2 text-sm" style={{ color: C.ink }}>
          <input type="checkbox" data-testid={`checkbox-word-department-${d.id}`} checked={departmentIds.includes(d.id)} onChange={(e: any) => setDepartmentIds(ids => e.target.checked ? [...ids, d.id] : ids.filter(id => id !== d.id))} />{d.name}
        </label>) : <span className="text-sm" style={{ color: C.inkSoft }}>Aucun service actif : le modèle sera global.</span>}
      </div></Field>
    </div>
    <div className="mt-4 rounded-md border p-3 text-xs leading-relaxed" style={{ borderColor: C.line, background: "#F8FAFB", color: C.inkSoft }}>
      <p className="mb-1 font-semibold" style={{ color: C.navy }}>Le fichier Word source est conservé tel quel.</p>
      <p>Mise en page, en-têtes, tableaux et styles restent ceux de votre document. Insérez des marqueurs <code>{"{{field:identifiant}}"}</code> pour les champs à compléter, et <code>{"{{title}}"}</code>, <code>{"{{reference}}"}</code>, <code>{"{{recipient}}"}</code>, <code>{"{{subject}}"}</code>, <code>{"{{signatory}}"}</code>, <code>{"{{date}}"}</code> pour les métadonnées. Sans marqueur, chaque document produit sera une copie exacte à modifier ensuite dans Word.</p>
    </div>
    <div className="mt-4 flex justify-end"><PrimaryBtn icon={FileUp} disabled={!file || busy} onClick={submit}>{busy ? "Importation…" : "Importer comme modèle"}</PrimaryBtn></div>
  </SectionCard>;
}
