import { useEffect, useMemo, useState, type ComponentType } from "react";
import {
  ArrowDown, ArrowUp, Download, Eye, FilePlus2, FileText, Layers3, Plus, RefreshCw,
  Save, Send, Settings2, Trash2, Upload, X,
} from "lucide-react";
import { getApiBase } from "@/lib/api";
import { uploadPrivateFile, openPrivateMedia, downloadPrivateMedia } from "@/lib/private-media";
import { C, Feedback, Field, GhostBtn, Input, PrimaryBtn, SectionCard, Select, Textarea, Pill, collaboratorOptionLabel } from "./shared";
import { useAdminApi } from "./api";
import { MAX_DOC_BYTES } from "@/types/media";
import letterhead from "@/assets/somiren-letterhead.png";
import WordTemplateImport from "./word/WordTemplateImport";
import NativeSourceActions, { NativeBadge } from "./word/NativeSourceActions";
import NativePdfPreview from "./word/NativePdfPreview";
import LibraryWordActions, { isDocxDocument } from "./word/LibraryWordActions";
import { fetchBlob, isNativeTemplate, saveBlob, type NativeWord } from "./word/wordApi";
import DocumentDispatchDialog, { type DispatchDocument } from "./DocumentDispatchDialog";

type FieldType = "text" | "textarea" | "date" | "number" | "currency";
type Block = { id: string; type: "heading" | "paragraph" | "field" | "signature"; text?: string; fieldId?: string };
type DocField = { id: string; label: string; type: FieldType; required: boolean };
type Template = {
  id: number; title: string; category: string; outputFormat: "pdf" | "docx" | "xlsx";
  definition: { version: 1; footer: string; fields: DocField[]; sections: { id: string; title: string; blocks: Block[] }[]; nativeWord?: NativeWord };
  departmentIds: number[]; isActive: boolean;
};
type Department = { id: number; name: string; description: string; isActive: boolean };
type Draft = {
  title: string; reference: string; recipient: string; subject: string; signatory: string;
  documentDate: string; departmentId: number | ""; caseId: number | null; taskId: number | null;
  values: Record<string, string>;
};

const newId = () => `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const emptyDefinition = () => ({ version: 1 as const, footer: "", fields: [] as DocField[], sections: [] as Template["definition"]["sections"] });
const emptyDraft = (): Draft => ({
  title: "", reference: "", recipient: "", subject: "", signatory: "", documentDate: new Date().toISOString().slice(0, 10),
  departmentId: "", caseId: null, taskId: null, values: {},
});
const resolvePreviewText = (text: string, draft: Draft) => text.replace(/\{\{\s*(field:)?([a-zA-Z0-9_-]{1,64})\s*\}\}/g, (_token, fieldPrefix: string | undefined, key: string) => {
  if (fieldPrefix) return draft.values[key] || "";
  const metadata: Record<string, string> = {
    title: draft.title, reference: draft.reference, recipient: draft.recipient,
    subject: draft.subject, signatory: draft.signatory, date: draft.documentDate,
  };
  return metadata[key] ?? draft.values[key] ?? "";
});
const safeFileName = (title: string, extension: string) => {
  const base = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "document";
  return `${base}.${extension}`;
};
const rows = (value: any, keys: string[]) => {
  if (Array.isArray(value)) return value;
  for (const key of keys) if (Array.isArray(value?.[key])) return value[key];
  return [];
};
const errorText = (error: any) => error?.error || error?.message || "Une erreur est survenue. Réessayez.";

function ControlButton({ children, onClick, icon: Icon, danger = false, disabled = false }: any) {
  return <button type="button" onClick={onClick} disabled={disabled} className="inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-[12px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50" style={{ borderColor: danger ? "#E7C9C4" : C.line, background: danger ? "#FFF8F6" : "white", color: danger ? C.red : C.ink }}>
    {Icon && <Icon size={14} aria-hidden="true" />}{children}
  </button>;
}

function MoveActions({ onUp, onDown, onRemove, first, last, label }: any) {
  return <div className="flex items-center gap-1">
    <button type="button" aria-label={`Monter ${label}`} title="Monter" disabled={first} onClick={onUp} className="rounded p-1.5 disabled:opacity-30 hover:bg-slate-100"><ArrowUp size={14} /></button>
    <button type="button" aria-label={`Descendre ${label}`} title="Descendre" disabled={last} onClick={onDown} className="rounded p-1.5 disabled:opacity-30 hover:bg-slate-100"><ArrowDown size={14} /></button>
    <button type="button" aria-label={`Supprimer ${label}`} title="Supprimer" onClick={onRemove} className="rounded p-1.5 hover:bg-red-50" style={{ color: C.red }}><Trash2 size={14} /></button>
  </div>;
}

export default function AdminDocumentWorkspace({ SendDocumentView }: { SendDocumentView: ComponentType }) {
  const api = useAdminApi();
  const [tab, setTab] = useState<"compose" | "templates" | "library" | "departments" | "send">("compose");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [dispatchDocuments, setDispatchDocuments] = useState<DispatchDocument[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<number[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [collaborators, setCollaborators] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<number | "">("");
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [draftDirty, setDraftDirty] = useState(false);
  const [templateForm, setTemplateForm] = useState<Template | null>(null);
  const [departmentForm, setDepartmentForm] = useState<Department | null>(null);
  const [importTitle, setImportTitle] = useState("");
  const [importCategory, setImportCategory] = useState("");
  const [importReference, setImportReference] = useState("");
  const [importDepartmentId, setImportDepartmentId] = useState<number | "">("");
  const [importCaseId, setImportCaseId] = useState<number | "">("");
  const [importTaskId, setImportTaskId] = useState<number | "">("");
  const [importRecipientId, setImportRecipientId] = useState<number | "">("");
  const [importInstruction, setImportInstruction] = useState("");
  const [importFiles, setImportFiles] = useState<File[]>([]);
  const [importProgress, setImportProgress] = useState("");
  const [busyId, setBusyId] = useState<number | string | null>(null);
  const [preview, setPreview] = useState<{ id: number; data: any } | null>(null);
  const [search, setSearch] = useState("");
  const previewUrl = useMemo(() => preview?.data instanceof Blob ? URL.createObjectURL(preview.data) : "", [preview]);

  const refresh = async () => {
    setLoadError("");
    try {
      const [d, t, f, c, taskList, collabList] = await Promise.all([
        api.get("/admin/document-management/departments"),
        api.get("/admin/document-management/templates"),
        api.get("/admin/document-management/documents"),
        api.get("/admin/cases"),
        api.get("/admin/tasks"),
        api.get("/admin/collaborators").catch(() => ({ collaborators: [] })),
      ]);
      setDepartments(rows(d, ["departments"]));
      setTemplates(rows(t, ["templates"]));
      setDocuments(rows(f, ["documents", "files"]));
      setCases(rows(c, ["cases"]).map((item: any) => item.case ?? item));
      setTasks(rows(taskList, ["tasks"]).map((item: any) => item.task ?? item));
      setCollaborators(rows(collabList, ["collaborators"]).filter((u: any) => u.role !== "ADMIN"));
    } catch (e) { setLoadError(errorText(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, [api]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const currentTemplate = templates.find(t => t.id === Number(selectedId));
  const draftCharacterCount = Object.values(draft.values).reduce((total, value) => total + value.length, 0);
  const oversizedField = currentTemplate?.definition.fields.find(field => (draft.values[field.id]?.length ?? 0) > 50000);
  const draftSizeError = oversizedField ? `Le champ « ${oversizedField.label} » dépasse 50 000 caractères. Votre texte est conservé : répartissez-le dans plusieurs champs ou documents.`
    : draftCharacterCount > 250000 ? "Le document dépasse 250 000 caractères au total. Votre texte est conservé : répartissez-le dans plusieurs documents." : "";
  const activeDepartments = departments.filter(d => d.isActive);
  const compatibleTemplates = templates.filter(t => t.isActive && (
    !t.departmentIds?.length ||
    (draft.departmentId !== "" && t.departmentIds.includes(Number(draft.departmentId)))
  ));
  const linkedTasks = tasks.filter(task => !draft.caseId || task.caseId === draft.caseId);
  const importTasks = tasks.filter(task => !importCaseId || task.caseId === importCaseId);
  const filteredDocs = useMemo(() => documents.filter(d => {
    const searchable = [d.title, d.fileName, d.reference, d.category, d.department?.name, d.case?.title, d.author?.fullName]
      .filter(Boolean).join(" ").toLocaleLowerCase("fr");
    return searchable.includes(search.toLocaleLowerCase("fr"));
  }), [documents, search]);
  const setDraftValue = (key: keyof Draft, value: any) => { setDraft(d => ({ ...d, [key]: value })); setDraftDirty(true); setError(""); setNotice(""); };
  const chooseTemplate = (id: number | "") => {
    if (draftDirty && !window.confirm("Remplacer le brouillon actuel par les métadonnées du modèle sélectionné ? Les valeurs déjà saisies seront perdues.")) return;
    setSelectedId(id);
    const template = templates.find(t => t.id === Number(id));
    const departmentId = draft.departmentId;
    setDraft(template ? { ...emptyDraft(), departmentId, title: template.title, values: Object.fromEntries(template.definition.fields.map(f => [f.id, ""])) } : { ...emptyDraft(), departmentId });
    setDraftDirty(false); setNotice(""); setError("");
  };
  const changeDepartment = (value: string) => {
    const departmentId = value ? Number(value) : "";
    const noLongerAssigned = Boolean(
      currentTemplate?.departmentIds?.length &&
      (departmentId === "" || !currentTemplate.departmentIds.includes(Number(departmentId))),
    );
    if (noLongerAssigned && !window.confirm("Ce modèle n’est pas associé au service sélectionné. Remplacer le modèle et le brouillon ?")) return;
    if (noLongerAssigned) {
      setSelectedId("");
      setDraft({ ...emptyDraft(), departmentId });
      setDraftDirty(false);
      return;
    }
    setDraftValue("departmentId", departmentId);
  };
  const changeCase = (value: string, forImport = false) => {
    const nextCaseId = value ? Number(value) : "";
    if (forImport) {
      setImportCaseId(nextCaseId);
      if (importTaskId && tasks.find(task => task.id === importTaskId)?.caseId !== (nextCaseId || null)) setImportTaskId("");
      return;
    }
    setDraft(previous => ({
      ...previous,
      caseId: nextCaseId || null,
      taskId: previous.taskId && tasks.find(task => task.id === previous.taskId)?.caseId !== (nextCaseId || null) ? null : previous.taskId,
    }));
    setDraftDirty(true);
  };

  const saveTemplate = async () => {
    if (!templateForm?.title.trim()) { setError("Le titre du modèle est obligatoire."); return; }
    if (!templateForm.category.trim()) { setError("La catégorie du modèle est obligatoire."); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      const body = {
        title: templateForm.title.trim(), category: templateForm.category.trim(), outputFormat: templateForm.outputFormat,
        definition: templateForm.definition, departmentIds: templateForm.departmentIds, isActive: templateForm.isActive,
      };
       if (templateForm.id > 0) await api.put(`/admin/document-management/templates/${templateForm.id}`, body);
      else await api.post("/admin/document-management/templates", body);
      setTemplateForm(null); setNotice("Modèle enregistré."); await refresh();
    } catch (e) { setError(errorText(e)); }
    finally { setSaving(false); }
  };

  const saveDepartment = async () => {
    if (!departmentForm?.name.trim()) { setError("Le nom du service est obligatoire."); return; }
    if (departmentForm.id > 0 && departments.find(d => d.id === departmentForm.id)?.isActive && !departmentForm.isActive
      && !window.confirm("Désactiver ce service ? Les associations documentaires existantes seront conservées.")) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const body = { name: departmentForm.name.trim(), description: departmentForm.description.trim(), isActive: departmentForm.isActive };
       if (departmentForm.id > 0) await api.patch(`/admin/document-management/departments/${departmentForm.id}`, body);
      else await api.post("/admin/document-management/departments", body);
      setDepartmentForm(null); setNotice("Service enregistré."); await refresh();
    } catch (e) { setError(errorText(e)); }
    finally { setSaving(false); }
  };

  const renderDocument = async () => {
    if (draftSizeError) { setError(draftSizeError); return; }
    if (!currentTemplate) { setError("Sélectionnez un modèle avant de générer le document."); return; }
    if (!draft.title.trim()) { setError("Le titre du document est obligatoire."); return; }
    if (!draft.departmentId) { setError("Sélectionnez un service destinataire."); return; }
    if (currentTemplate.definition.fields.some(field => field.required && !String(draft.values[field.id] || "").trim())) {
      setError("Complétez tous les champs obligatoires du modèle."); return;
    }
    setBusyId("render"); setError(""); setNotice("");
    try {
      const response = await fetch(`${getApiBase()}/admin/document-management/templates/${currentTemplate.id}/render`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!response.ok) {
        if (response.status === 401) window.dispatchEvent(new Event("admin:unauthorized"));
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || `La génération a échoué (HTTP ${response.status}).`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = safeFileName(draft.title, currentTemplate.outputFormat); a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000); setNotice("Le document a été généré et téléchargé.");
    } catch (e) { setError(errorText(e)); }
    finally { setBusyId(null); }
  };

  const downloadNativePdf = async () => {
    if (draftSizeError) { setError(draftSizeError); return; }
    if (!currentTemplate) return;
    if (!draft.title.trim() || !draft.departmentId) { setError("Saisissez un titre et sélectionnez un service destinataire."); return; }
    if (currentTemplate.definition.fields.some(field => field.required && !String(draft.values[field.id] || "").trim())) {
      setError("Complétez tous les champs obligatoires du modèle. L’aperçu reste disponible avec des champs incomplets."); return;
    }
    setBusyId("render-pdf"); setError(""); setNotice("");
    try {
      saveBlob(await fetchBlob(`/admin/document-management/templates/${currentTemplate.id}/render?format=pdf`, { method: "POST", body: draft }), safeFileName(draft.title, "pdf"));
      setNotice("Le PDF a été généré et téléchargé.");
    } catch (e) { setError(errorText(e)); }
    finally { setBusyId(null); }
  };

  const saveGenerated = async () => {
    if (draftSizeError) { setError(draftSizeError); return; }
    if (!currentTemplate) { setError("Sélectionnez un modèle avant d’enregistrer."); return; }
    if (!draft.title.trim() || !draft.departmentId) { setError("Saisissez un titre et sélectionnez un service destinataire."); return; }
    if (currentTemplate.definition.fields.some(field => field.required && !String(draft.values[field.id] || "").trim())) {
      setError("Complétez tous les champs obligatoires du modèle."); return;
    }
    setBusyId("generated"); setError(""); setNotice("");
    try {
      const outputFormat = currentTemplate.outputFormat === "xlsx" ? "xlsx" : "pdf";
      const response = await fetch(`${getApiBase()}/admin/document-management/templates/${currentTemplate.id}/render${outputFormat === "pdf" ? "?format=pdf" : ""}`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft),
      });
      if (!response.ok) {
        if (response.status === 401) window.dispatchEvent(new Event("admin:unauthorized"));
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || `La génération a échoué (HTTP ${response.status}).`);
      }
      const blob = await response.blob();
      const file = new File([blob], safeFileName(draft.title, outputFormat), { type: blob.type });
      const assetId = await uploadPrivateFile(file, "document", file.name);
      const saved = await api.post("/admin/document-management/documents/generated", { assetId, templateId: currentTemplate.id, outputFormat, draft });
      setNotice("Document enregistré. Vérifiez le fichier final, puis choisissez ses destinataires et le travail associé.");
      setDraftDirty(false); setDispatchDocuments([saved.document]); await refresh();
    } catch (e) { setError(errorText(e)); }
    finally { setBusyId(null); }
  };

  const importDocument = async () => {
    if (!importFiles.length) { setError("Choisissez au moins un fichier à importer."); return; }
    const oversized = importFiles.find(file => file.size > MAX_DOC_BYTES);
    if (oversized) { setError(`Le fichier « ${oversized.name} » dépasse 20 Mo.`); return; }
    if (!importDepartmentId || !importCategory.trim()) { setError("Sélectionnez un service et une catégorie pour les fichiers."); return; }
    const recipient = importRecipientId ? collaborators.find(c => c.id === Number(importRecipientId)) : null;
    const selectedTask = importTaskId ? tasks.find(t => t.id === Number(importTaskId)) : null;
    const selectedCase = importCaseId ? cases.find(c => c.id === Number(importCaseId)) : null;
    if (recipient && selectedTask && selectedTask.assigneeId !== recipient.id) {
      setError(`La tâche sélectionnée est attribuée à un autre collaborateur. Choisissez le destinataire de cette tâche ou désélectionnez-la.`);
      return;
    }
    if (recipient && selectedCase && selectedCase.assigneeId !== recipient.id) {
      setError(`Le dossier sélectionné est attribué à un autre collaborateur. Choisissez le titulaire de ce dossier ou désélectionnez-le.`);
      return;
    }
    setBusyId("import"); setError(""); setNotice("");
    let importedCount = 0;
    let sentCount = 0;
    try {
      for (let i = 0; i < importFiles.length; i++) {
        const file = importFiles[i];
        setImportProgress(`${i + 1}/${importFiles.length}`);
        const assetId = await uploadPrivateFile(file, "document", file.name);
        const docTitle = importFiles.length === 1
          ? (importTitle.trim() || file.name)
          : (importTitle.trim() ? `${importTitle.trim()} — ${file.name}` : file.name);
        const saved = await api.post("/admin/document-management/documents/import", {
          assetId, title: docTitle, reference: importReference.trim(),
          departmentId: Number(importDepartmentId), category: importCategory.trim(),
          caseId: importCaseId || null, taskId: importTaskId || null,
        });
        importedCount++;
        if (recipient && saved?.document?.id) {
          await api.post(`/admin/document-management/documents/${saved.document.id}/dispatch`, {
            requestId: crypto.randomUUID(),
            expectedAssetId: assetId,
            instruction: importInstruction.trim(),
            recipients: [{
              collaboratorId: recipient.id,
              caseId: importCaseId ? Number(importCaseId) : null,
              taskId: importTaskId ? Number(importTaskId) : null,
            }],
          });
          sentCount++;
        }
      }
      setImportFiles([]); setImportTitle(""); setImportCategory(""); setImportReference("");
      setImportDepartmentId(""); setImportCaseId(""); setImportTaskId("");
      setImportRecipientId(""); setImportInstruction("");
      setNotice(
        recipient
          ? `${importedCount} fichier${importedCount > 1 ? "s" : ""} importé${importedCount > 1 ? "s" : ""} dans la bibliothèque et envoyé${sentCount > 1 ? "s" : ""} à ${recipient.fullName}.`
          : `${importedCount} fichier${importedCount > 1 ? "s" : ""} importé${importedCount > 1 ? "s" : ""} dans la bibliothèque.`,
      );
      await refresh();
    } catch (e) { setError(errorText(e)); }
    finally { setImportProgress(""); setBusyId(null); }
  };

  const openDocumentPreview = async (doc: any) => {
    setBusyId(`preview-${doc.id}`); setError("");
    if (!doc.assetId && doc.manualContent) {
      setPreview({ id: doc.id, data: { format: "text", text: doc.manualContent } });
      setBusyId(null);
      return;
    }
    try {
      const res = await fetch(`${getApiBase()}/admin/document-management/documents/${doc.id}/preview`, { credentials: "include" });
      if (!res.ok) throw new Error(`Aperçu indisponible (HTTP ${res.status}).`);
      const contentType = res.headers.get("content-type") || "";
      const data = contentType.includes("application/json") ? await res.json() : await res.blob();
      setPreview({ id: doc.id, data });
    } catch (e) { setError(errorText(e)); }
    finally { setBusyId(null); }
  };
  const downloadDocument = async (doc: any) => {
    setBusyId(`download-${doc.id}`); setError("");
    try { await downloadPrivateMedia(`/admin/document-management/documents/${doc.id}/file`, doc.fileName || doc.title); }
    catch (e) { setError(errorText(e)); window.scrollTo({ top: 0, behavior: "smooth" }); }
    finally { setBusyId(null); }
  };
  const openDocument = async (doc: any) => {
    setBusyId(`open-${doc.id}`); setError("");
    try { await openPrivateMedia(`/admin/document-management/documents/${doc.id}/file`); }
    catch (e) { setError(errorText(e)); window.scrollTo({ top: 0, behavior: "smooth" }); }
    finally { setBusyId(null); }
  };

  const currentNative = isNativeTemplate(currentTemplate);
  const selectedDepartment = departments.find(d => d.id === Number(draft.departmentId));
  const nativePreviewBlocked = !currentTemplate ? "" :
    !draft.departmentId ? "Sélectionnez le service destinataire pour générer l’aperçu réel." :
    !selectedDepartment?.isActive ? "Le service sélectionné est désactivé : aperçu indisponible." :
    currentTemplate.departmentIds?.length && !currentTemplate.departmentIds.includes(Number(draft.departmentId)) ? "Ce modèle n’est pas associé au service sélectionné." :
    !currentTemplate.isActive ? "Ce modèle est inactif : aperçu indisponible." : draftSizeError;

  if (loading) return <div className="space-y-4" aria-label="Chargement de l’espace documentaire">
    <div className="h-9 w-64 animate-pulse rounded" style={{ background: "#E4E9ED" }} />
    <div className="h-36 animate-pulse rounded-lg" style={{ background: "#E4E9ED" }} />
    <div className="h-72 animate-pulse rounded-lg" style={{ background: "#E4E9ED" }} />
  </div>;

  return <div className="space-y-5">
    <header className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-end sm:justify-between" style={{ borderColor: C.line }}>
      <div><p className="mb-1 text-[11px] font-bold uppercase tracking-[.18em]" style={{ color: C.accent }}>SOMIREN / ADMINISTRATION</p><h1 className="text-2xl font-semibold tracking-tight" style={{ color: C.navy }}>Espace documentaire</h1><p className="mt-1 text-sm" style={{ color: C.inkSoft }}>Modèles, rédaction administrative et bibliothèque de fichiers.</p></div>
      <ControlButton icon={RefreshCw} onClick={() => { setLoading(true); void refresh(); }}>Actualiser</ControlButton>
    </header>
    {loadError && <div role="alert" className="rounded-md border p-3 text-sm" style={{ color: C.red, background: "#FFF8F6", borderColor: "#E7C9C4" }}>{loadError} <button className="ml-2 underline" onClick={() => { setLoading(true); void refresh(); }}>Réessayer</button></div>}
    <Feedback error={error} success={notice} />
    <div className="flex flex-wrap gap-1 rounded-lg border bg-white p-1" style={{ borderColor: C.line }} role="tablist" aria-label="Sections documentaires">
      {[
        ["compose", "Rédiger", FileText], ["templates", "Modèles", Layers3], ["library", "Bibliothèque", FilePlus2],
        ["departments", "Services", Settings2], ["send", "Envoyer un document", Send],
      ].map(([id, label, Icon]: any) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setError(""); setNotice(""); }} className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-[12.5px] font-semibold transition-colors" style={{ background: tab === id ? C.navy : "transparent", color: tab === id ? "white" : C.inkSoft }}>
        <Icon size={15} />{label}
      </button>)}
    </div>

    {tab === "send" && <SendDocumentView />}
    {tab === "compose" && <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,.78fr)]">
      <div className="space-y-4">
        <SectionCard title="Nouveau document" action={<span className="text-xs" style={{ color: C.inkSoft }}>{currentTemplate ? `Format ${currentTemplate.outputFormat.toUpperCase()}` : "Choisir un modèle"}</span>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Modèle de document">
              <Select aria-label="Modèle de document" value={selectedId} onChange={(e: any) => chooseTemplate(e.target.value ? Number(e.target.value) : "")}>
                <option value="">Sélectionner un modèle…</option>{compatibleTemplates.map(t => <option value={t.id} key={t.id}>{t.title} · {t.category}</option>)}
              </Select>
            </Field>
            <Field label="Service destinataire *">
              <Select aria-label="Service destinataire" required value={draft.departmentId} onChange={(e: any) => changeDepartment(e.target.value)}>
                <option value="">Sélectionner un service…</option>{activeDepartments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
            <Field label="Titre *"><Input aria-label="Titre du document" value={draft.title} onChange={(e: any) => setDraftValue("title", e.target.value)} placeholder="Intitulé du document" /></Field>
            <Field label="Référence"><Input aria-label="Référence" value={draft.reference} onChange={(e: any) => setDraftValue("reference", e.target.value)} placeholder="Référence administrative" /></Field>
            <Field label="Destinataire"><Input aria-label="Destinataire" value={draft.recipient} onChange={(e: any) => setDraftValue("recipient", e.target.value)} /></Field>
            <Field label="Objet"><Input aria-label="Objet" value={draft.subject} onChange={(e: any) => setDraftValue("subject", e.target.value)} /></Field>
            <Field label="Signataire"><Input aria-label="Signataire" value={draft.signatory} onChange={(e: any) => setDraftValue("signatory", e.target.value)} /></Field>
            <Field label="Date du document"><Input aria-label="Date du document" type="date" value={draft.documentDate} onChange={(e: any) => setDraftValue("documentDate", e.target.value)} /></Field>
            <Field label="Dossier associé">
              <Select aria-label="Dossier associé" value={draft.caseId ?? ""} onChange={(e: any) => changeCase(e.target.value)}>
                <option value="">Aucun dossier</option>{cases.map(item => <option key={item.id} value={item.id}>{item.title}{item.reference ? ` · ${item.reference}` : ""}</option>)}
              </Select>
            </Field>
            <Field label="Tâche associée">
              <Select aria-label="Tâche associée" value={draft.taskId ?? ""} onChange={(e: any) => setDraftValue("taskId", e.target.value ? Number(e.target.value) : null)}>
                <option value="">Aucune tâche</option>{linkedTasks.map(task => <option key={task.id} value={task.id}>{task.title}{task.caseTitle ? ` · ${task.caseTitle}` : ""}</option>)}
              </Select>
            </Field>
          </div>
          {!activeDepartments.length && <p className="mt-3 rounded-md border p-3 text-sm" role="status" style={{ color: C.amber, borderColor: "#EAD9B8", background: "#FFFBF3" }}>Ajoutez d’abord un service dans l’onglet « Services » pour pouvoir enregistrer des documents.</p>}
          {!!draft.departmentId && !compatibleTemplates.length && <p className="mt-3 text-sm" role="status" style={{ color: C.inkSoft }}>Aucun modèle actif n’est associé à ce service. Choisissez un modèle global ou associez-en un depuis « Modèles ».</p>}
          {!currentTemplate && <div className="mt-5 rounded-md border border-dashed p-5 text-sm" style={{ color: C.inkSoft, borderColor: C.line, background: "#F8FAFB" }}>Sélectionnez un modèle actif pour afficher ses champs et construire l’aperçu structuré.</div>}
          {currentTemplate && <div className="mt-6 space-y-4">
            <h3 className="text-sm font-semibold" style={{ color: C.navy }}>Informations du modèle</h3>
            {currentTemplate.definition.fields.map(field => <Field key={field.id} label={`${field.label}${field.required ? " *" : ""}`}>
                {field.type === "textarea" ? <Textarea id={`draft-field-${field.id}`} aria-describedby={`draft-count-${field.id}`} aria-label={field.label} aria-invalid={(draft.values[field.id]?.length ?? 0) > 50000 || undefined} rows={5} required={field.required} value={draft.values[field.id] || ""} onChange={(e: any) => { const values = { ...draft.values, [field.id]: e.target.value }; setDraftValue("values", values); }} /> :
                  <Input id={`draft-field-${field.id}`} aria-describedby={`draft-count-${field.id}`} aria-label={field.label} type={field.type === "date" ? "date" : field.type === "number" || field.type === "currency" ? "number" : "text"} required={field.required} value={draft.values[field.id] || ""} onChange={(e: any) => { const values = { ...draft.values, [field.id]: e.target.value }; setDraftValue("values", values); }} />}
                <p id={`draft-count-${field.id}`} className="mt-1 text-right text-xs" style={{ color: (draft.values[field.id]?.length ?? 0) > 50000 ? C.red : C.inkSoft }}>{(draft.values[field.id]?.length ?? 0).toLocaleString("fr-FR")} / 50 000 caractères</p>
            </Field>)}
            {draftSizeError && <p role="alert" className="text-sm" style={{ color: C.red }}>{draftSizeError}</p>}
            {!currentTemplate.definition.fields.length && <p className="text-sm" style={{ color: C.inkFaint }}>Ce modèle ne comporte aucun champ dynamique.</p>}
          </div>}
          <div className="mt-6 flex flex-wrap justify-end gap-2 border-t pt-4" style={{ borderColor: C.line }}>
            <ControlButton icon={Download} disabled={!currentTemplate || !!busyId} onClick={renderDocument}>{busyId === "render" ? "Génération…" : currentNative ? "Télécharger le DOCX" : "Générer et télécharger"}</ControlButton>
            {currentTemplate && currentTemplate.outputFormat !== "xlsx" && <ControlButton icon={Download} disabled={!!busyId} onClick={downloadNativePdf}>{busyId === "render-pdf" ? "Génération…" : "Télécharger le PDF"}</ControlButton>}
            <PrimaryBtn icon={Save} disabled={!currentTemplate || !!busyId} onClick={saveGenerated}>{busyId === "generated" ? "Enregistrement…" : "Enregistrer et préparer l’attribution"}</PrimaryBtn>
          </div>
        </SectionCard>
      </div>
      {currentTemplate && currentTemplate.outputFormat !== "xlsx" ? <NativePdfPreview templateId={currentTemplate.id} draft={draft} blockedReason={nativePreviewBlocked} native={currentNative} /> : <section className="min-w-0 rounded-lg border bg-white" style={{ borderColor: C.line }} aria-live="polite">
        <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: C.line }}><div><p className="text-[10px] font-bold uppercase tracking-[.17em]" style={{ color: C.accent }}>APERÇU DOCUMENTAIRE</p><h2 className="mt-1 text-[15px] font-semibold" style={{ color: C.navy }}>Papier à en-tête SOMIREN</h2><p className="mt-1 text-[11px]" style={{ color: C.inkSoft }}>Contenu actualisé pendant la saisie · pagination définitive dans le fichier exporté.</p></div><Pill tone="info">{currentTemplate?.outputFormat?.toUpperCase() || "AUCUN MODÈLE"}</Pill></div>
        <div className="max-h-[75vh] overflow-auto bg-[#E9EEF4] p-3 sm:p-5">
          {!currentTemplate ? <div className="py-10 text-center"><FileText className="mx-auto mb-3" size={28} style={{ color: C.inkFaint }} /><p className="text-sm" style={{ color: C.inkSoft }}>L’aperçu suivra la définition du modèle sélectionné.</p></div> :
            <article data-testid="document-letterhead-preview" className="mx-auto flex min-h-[800px] max-w-[620px] flex-col bg-white px-5 py-7 shadow-md sm:px-8" style={{ fontFamily: "Arial, sans-serif", color: "#253544" }}>
              <header className="mb-5 border-b-[3px] border-[#D2AF55] pb-2">
                <img data-testid="img-document-letterhead" src={letterhead} alt="SOMIREN S.A. — Excellence minière, avenir durable" className="h-auto w-[212px] max-w-full" />
              </header>
              <div className="mb-5">
                <h3 className="text-[17px] font-bold uppercase leading-snug text-[#102E4C]">{draft.title || currentTemplate.title}</h3>
                {draft.subject && <p className="mb-3 mt-1 text-[11px] leading-relaxed text-[#667482]">{draft.subject}</p>}
                <table className="mt-3 w-full table-fixed border-collapse text-[10px] leading-relaxed">
                  <tbody>{[
                    [["Référence", draft.reference], ["Date", draft.documentDate]],
                    [["Destinataire", draft.recipient], ["Objet", draft.subject]],
                    [["Signataire", draft.signatory], ["Type de document", currentTemplate.title]],
                  ].map((pair, index) => <tr key={index}>{pair.map(([label, value]) => <td key={label} className="border border-[#CCD5DD] p-2 align-top">
                    <span className="mb-0.5 block font-bold text-[#102E4C]">{label}</span><span className="break-words">{value || "—"}</span>
                  </td>)}</tr>)}</tbody>
                </table>
              </div>
              {currentTemplate.definition.sections.map(section => <div key={section.id} className="mb-4 space-y-3">
                <h4 className="border-b border-[#D2AF55] pb-1 text-[13px] font-bold text-[#102E4C]">{resolvePreviewText(section.title, draft)}</h4>
                {section.blocks.map(block => {
                  const target = currentTemplate.definition.fields.find(f => f.id === block.fieldId);
                  if (block.type === "heading") return <h5 key={block.id} className="text-sm font-semibold" style={{ color: C.ink }}>{resolvePreviewText(block.text || "", draft)}</h5>;
                  if (block.type === "paragraph") return <p key={block.id} className="whitespace-pre-wrap text-sm leading-6" style={{ color: C.inkSoft }}>{resolvePreviewText(block.text || "", draft)}</p>;
                  if (block.type === "signature") return <div key={block.id} className="ml-auto mt-8 min-h-24 w-[190px] max-w-full text-right text-xs text-[#102E4C]"><p className="font-semibold">{resolvePreviewText(block.text || "Signature", draft)}</p><div className="mt-3 border-t border-[#D2AF55] pt-1"><p className="font-bold">{draft.values[block.fieldId || ""] || " "}</p></div></div>;
                  return <div key={block.id} className="py-1 text-xs leading-relaxed"><p className="mb-1 font-bold text-[#102E4C]">{target?.label || "Champ"} :</p><p className="min-h-5 whitespace-pre-wrap text-[#253544]">{draft.values[block.fieldId || ""] || "—"}</p></div>;
                })}
              </div>)}
              <footer className="mt-auto border-t border-[#D2AF55] pt-2 text-[8px] leading-relaxed text-[#667482]">
                <p className="text-[#102E4C]">SOMIREN S.A. · Excellence minière, avenir durable</p>
                {currentTemplate.definition.footer && <p className="mt-1">{resolvePreviewText(currentTemplate.definition.footer, draft)}</p>}
              </footer>
            </article>}
        </div>
      </section>}
    </div>}

    {tab === "templates" && <div className="space-y-4">
      <WordTemplateImport api={api} departments={departments} onError={setError} onImported={async message => { setNotice(message); await refresh(); }} />
      <SectionCard title="Modèles documentaires" action={<PrimaryBtn icon={Plus} onClick={() => { setError(""); setTemplateForm({ id: 0, title: "", category: "", outputFormat: "pdf", definition: emptyDefinition(), departmentIds: [], isActive: true }); }}>Créer un modèle</PrimaryBtn>}>
        {templates.length === 0 ? <EmptyMessage title="Aucun modèle disponible" detail="Créez une définition documentaire pour commencer." /> :
          <div className="divide-y" style={{ borderColor: C.line }}>{templates.map(t => <div key={t.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold" style={{ color: C.ink }}>{t.title}</h3><Pill tone={t.isActive ? "actif" : "neutral"}>{t.isActive ? "Actif" : "Inactif"}</Pill><Pill tone="info">{t.outputFormat.toUpperCase()}</Pill>{t.definition?.nativeWord && <NativeBadge nativeWord={t.definition.nativeWord} />}</div><p className="mt-1 text-xs" style={{ color: C.inkSoft }}>{t.category || "Sans catégorie"} · {t.definition?.fields?.length || 0} champ(s) · {(t.departmentIds || []).length} service(s)</p></div>
            <div className="flex flex-wrap gap-2">{isNativeTemplate(t) && <NativeSourceActions template={t} api={api} onError={setError} onDone={async message => { setNotice(message); await refresh(); }} />}<ControlButton icon={Eye} onClick={() => { chooseTemplate(t.id); setTab("compose"); }}>Aperçu / rédaction</ControlButton><ControlButton icon={Settings2} onClick={() => { setError(""); setTemplateForm(JSON.parse(JSON.stringify(t))); }}>Modifier</ControlButton></div>
          </div>)}</div>}
      </SectionCard>
    </div>}

    {tab === "departments" && <SectionCard title="Services et rattachements" action={<PrimaryBtn icon={Plus} onClick={() => setDepartmentForm({ id: 0, name: "", description: "", isActive: true })}>Ajouter un service</PrimaryBtn>}>
      {!departments.length ? <EmptyMessage title="Aucun service" detail="Ajoutez les services qui pourront être associés aux modèles et aux documents." /> :
        <div className="divide-y" style={{ borderColor: C.line }}>{departments.map(d => <div key={d.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div><div className="flex items-center gap-2"><h3 className="font-semibold" style={{ color: C.ink }}>{d.name}</h3><Pill tone={d.isActive ? "actif" : "neutral"}>{d.isActive ? "Actif" : "Désactivé"}</Pill></div><p className="mt-1 text-sm" style={{ color: C.inkSoft }}>{d.description || "Aucune description"}</p></div>
          <div className="flex gap-2"><ControlButton icon={Settings2} onClick={() => setDepartmentForm({ ...d })}>Renommer / modifier</ControlButton>
             {d.isActive && <ControlButton danger icon={X} onClick={async () => { if (!window.confirm(`Désactiver le service « ${d.name} » ?`)) return; setError(""); try { await api.patch(`/admin/document-management/departments/${d.id}`, { isActive: false }); setNotice("Service désactivé."); await refresh(); } catch (e) { setError(errorText(e)); } }}>Désactiver</ControlButton>}</div>
        </div>)}</div>}
    </SectionCard>}

    {tab === "library" && <div className="space-y-4">
      <SectionCard title="Importer un ou plusieurs fichiers" action={<Pill tone="neutral">Téléversement privé · Lot pris en charge</Pill>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fichier(s) à importer * (lot possible)"><Input aria-label="Fichiers à importer" type="file" multiple accept=".pdf,.docx,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e: any) => {
            const chosen: File[] = Array.from(e.target.files || []);
            if (!chosen.length) return;
            const invalid = chosen.find(f => !/\.(pdf|docx|xlsx)$/i.test(f.name));
            if (invalid) { setError(`Format non autorisé pour « ${invalid.name} » (PDF, DOCX et XLSX uniquement).`); e.target.value = ""; return; }
            const tooBig = chosen.find(f => f.size > MAX_DOC_BYTES);
            if (tooBig) { setError(`Le fichier « ${tooBig.name} » dépasse 20 Mo.`); e.target.value = ""; return; }
            setError("");
            setImportFiles(prev => {
              const existingKeys = new Set(prev.map(f => `${f.name}:${f.size}`));
              return [...prev, ...chosen.filter(f => !existingKeys.has(`${f.name}:${f.size}`))];
            });
            e.target.value = "";
          }} data-testid="input-library-import-files" /></Field>
          <Field label={importFiles.length > 1 ? "Préfixe de titre (optionnel)" : "Titre affiché"}><Input aria-label="Titre affiché" value={importTitle} onChange={(e: any) => setImportTitle(e.target.value)} placeholder={importFiles.length === 1 ? importFiles[0].name : importFiles.length > 1 ? "Ex. Lot Audit 2026" : "Titre du document"} /></Field>
          {importFiles.length > 0 && (
            <div className="sm:col-span-2 flex flex-wrap gap-2 rounded-md border p-2.5" style={{ borderColor: C.line, background: "#F8FAFC" }} data-testid="library-import-file-list">
              {importFiles.map((file, idx) => (
                <span key={`${file.name}-${idx}`} className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium shadow-xs" style={{ border: `1px solid ${C.line}`, color: C.ink }}>
                  <FileText size={12} aria-hidden="true" style={{ color: C.navy }} />
                  <span className="max-w-[220px] truncate">{file.name}</span>
                  <span style={{ color: C.inkSoft }}>({Math.max(1, Math.round(file.size / 1024))} Ko)</span>
                  <button type="button" aria-label={`Retirer ${file.name}`} onClick={() => setImportFiles(prev => prev.filter((_, i) => i !== idx))} className="ml-0.5 rounded-full p-0.5 hover:bg-slate-100"><X size={12} /></button>
                </span>
              ))}
            </div>
          )}
          <Field label="Référence"><Input aria-label="Référence du fichier importé" value={importReference} onChange={(e: any) => setImportReference(e.target.value)} /></Field>
          <Field label="Catégorie *"><Input aria-label="Catégorie" required value={importCategory} onChange={(e: any) => setImportCategory(e.target.value)} placeholder="Rapport, contrat, procédure…" /></Field>
          <Field label="Service *">
            <Select aria-label="Service du fichier importé" required value={importDepartmentId} onChange={(e: any) => setImportDepartmentId(e.target.value ? Number(e.target.value) : "")} data-testid="select-library-service">
              <option value="">Sélectionner un service…</option>{activeDepartments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
            {!activeDepartments.length && (
              <button type="button" onClick={() => setTab("departments")} className="mt-1 text-xs underline" style={{ color: C.accent }}>
                Aucun service actif — cliquer ici pour en créer un
              </button>
            )}
          </Field>
          <Field label="Dossier associé"><Select aria-label="Dossier du fichier importé" value={importCaseId} onChange={(e: any) => changeCase(e.target.value, true)}>
            <option value="">Aucun dossier</option>{cases.map(item => <option key={item.id} value={item.id}>{item.title}{item.reference ? ` · ${item.reference}` : ""}</option>)}
          </Select></Field>
          <Field label="Tâche associée"><Select aria-label="Tâche du fichier importé" value={importTaskId} onChange={(e: any) => {
            const nextId = e.target.value ? Number(e.target.value) : "";
            setImportTaskId(nextId);
            if (nextId) {
              const matched = tasks.find(t => t.id === nextId);
              if (matched?.assigneeId && !importRecipientId) setImportRecipientId(matched.assigneeId);
            }
          }} data-testid="select-library-task">
            <option value="">Aucune tâche</option>{importTasks.map(task => <option key={task.id} value={task.id}>{task.title}{task.caseTitle ? ` · ${task.caseTitle}` : ""}</option>)}
          </Select></Field>
          <Field label="Envoyer directement à un collaborateur (optionnel)">
            <Select aria-label="Collaborateur destinataire" value={importRecipientId} onChange={(e: any) => setImportRecipientId(e.target.value ? Number(e.target.value) : "")} data-testid="select-library-recipient">
              <option value="">Ne pas envoyer (bibliothèque uniquement)</option>
              {collaborators.map(c => <option key={c.id} value={c.id}>{collaboratorOptionLabel(c)}</option>)}
            </Select>
          </Field>
          {importRecipientId !== "" && (
            <Field label="Consigne d’envoi (optionnelle)" full>
              <Input aria-label="Consigne d’envoi" value={importInstruction} onChange={(e: any) => setImportInstruction(e.target.value)} placeholder="Précisez ce que le collaborateur doit faire avec ce lot de fichiers…" data-testid="input-library-instruction" />
            </Field>
          )}
          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs" style={{ color: C.inkSoft }}>PDF, DOCX et XLSX, 20 Mo max par fichier. Sélectionnez plusieurs fichiers pour les importer et les envoyer en lot.</p>
            <PrimaryBtn icon={importRecipientId ? Send : Upload} disabled={!importFiles.length || !activeDepartments.length || busyId === "import"} onClick={importDocument} data-testid="button-library-import">
              {busyId === "import"
                ? `Importation ${importProgress}…`
                : importRecipientId
                  ? `Importer et envoyer${importFiles.length > 1 ? ` (${importFiles.length} fichiers)` : ""}`
                  : `Importer dans la bibliothèque${importFiles.length > 1 ? ` (${importFiles.length} fichiers)` : ""}`}
            </PrimaryBtn>
          </div>
        </div>
      </SectionCard>
      <SectionCard title="Bibliothèque documentaire" action={<Input aria-label="Rechercher dans la bibliothèque" value={search} onChange={(e: any) => setSearch(e.target.value)} placeholder="Rechercher un fichier…" />}>
        {!filteredDocs.length ? <EmptyMessage title={documents.length ? "Aucun résultat" : "La bibliothèque est vide"} detail={documents.length ? "Essayez un autre terme de recherche." : "Les fichiers importés et documents générés apparaîtront ici."} /> :
          <>
            {(() => {
              const selectableDocs = filteredDocs.filter(d => d.assetId || d.manualContent);
              const allSelected = selectableDocs.length > 0 && selectableDocs.every(d => selectedDocIds.includes(d.id));
              const selectedDocs = documents.filter(d => selectedDocIds.includes(d.id) && (d.assetId || d.manualContent));
              return (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2" style={{ borderColor: C.line, background: selectedDocs.length ? "#F2F6FA" : "#FAFBFC" }} data-testid="library-batch-toolbar">
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer" style={{ color: C.ink }}>
                    <input
                      type="checkbox"
                      checked={allSelected}
                      disabled={!selectableDocs.length}
                      onChange={e => setSelectedDocIds(e.target.checked ? selectableDocs.map(d => d.id) : [])}
                      className="h-4 w-4"
                      data-testid="checkbox-library-select-all"
                    />
                    {selectedDocs.length > 0
                      ? `${selectedDocs.length} document${selectedDocs.length > 1 ? "s" : ""} sélectionné${selectedDocs.length > 1 ? "s" : ""}`
                      : "Sélectionner plusieurs documents pour les attribuer en lot"}
                  </label>
                  {selectedDocs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <GhostBtn onClick={() => setSelectedDocIds([])}>Effacer</GhostBtn>
                      <PrimaryBtn icon={Send} onClick={() => setDispatchDocuments(selectedDocs)} data-testid="button-batch-dispatch-library">
                        Attribuer le lot avec une tâche ({selectedDocs.length})
                      </PrimaryBtn>
                    </div>
                  )}
                </div>
              );
            })()}
            <div className="divide-y" style={{ borderColor: C.line }}>{filteredDocs.map(doc => {
              const canDispatch = Boolean(doc.assetId || doc.manualContent);
              const isChecked = selectedDocIds.includes(doc.id);
              return <div key={doc.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <input
                    type="checkbox"
                    aria-label={`Sélectionner ${doc.title || doc.fileName || "ce document"}`}
                    disabled={!canDispatch}
                    checked={isChecked}
                    onChange={e => setSelectedDocIds(prev => e.target.checked ? [...prev, doc.id] : prev.filter(id => id !== doc.id))}
                    className="mt-2 h-4 w-4 shrink-0 cursor-pointer"
                    data-testid={`checkbox-library-doc-${doc.id}`}
                  />
                  <div className="rounded-md p-2 shrink-0" style={{ color: C.navy, background: "#EFF3F6" }}><FileText size={18} /></div>
                  <div className="min-w-0"><h3 className="break-words font-semibold" style={{ color: C.ink }}>{doc.title || doc.fileName || "Document sans titre"}</h3><p className="mt-1 text-xs" style={{ color: C.inkSoft }}>{[doc.reference, doc.category, doc.department?.name, doc.case?.title, doc.author?.fullName, doc.format || doc.fileName, doc.createdAt && new Date(doc.createdAt).toLocaleDateString("fr-FR")].filter(Boolean).join(" · ")}</p></div>
                </div>
                <div className="flex flex-wrap gap-2"><ControlButton icon={Send} disabled={!canDispatch} onClick={() => setDispatchDocuments([doc])}>Attribuer avec une tâche</ControlButton><ControlButton icon={Eye} disabled={busyId === `preview-${doc.id}` || !canDispatch} onClick={() => openDocumentPreview(doc)}>Aperçu</ControlButton><ControlButton icon={Download} disabled={!doc.assetId || busyId === `download-${doc.id}`} onClick={() => downloadDocument(doc)}>Télécharger</ControlButton><ControlButton icon={FileText} disabled={!doc.assetId || busyId === `open-${doc.id}`} onClick={() => openDocument(doc)}>Ouvrir</ControlButton>{isDocxDocument(doc) && <LibraryWordActions doc={doc} api={api} onError={setError} onDone={async message => { setNotice(message); await refresh(); }} />}</div>
              </div>;
            })}</div>
          </>}
      </SectionCard>
    </div>}

    {dispatchDocuments.length > 0 && <DocumentDispatchDialog documents={dispatchDocuments} onClose={() => setDispatchDocuments([])} onSent={message => { setDispatchDocuments([]); setSelectedDocIds([]); setNotice(message); void refresh(); }} />}
    {templateForm && <Modal title={templateForm.id ? "Modifier le modèle" : "Créer un modèle"} onClose={() => setTemplateForm(null)}>
      <TemplateEditor template={templateForm} departments={departments} onChange={setTemplateForm} onSave={saveTemplate} saving={saving} />
    </Modal>}
    {departmentForm && <Modal title={departmentForm.id ? "Modifier le service" : "Nouveau service"} onClose={() => setDepartmentForm(null)}>
      <div className="space-y-4"><Field label="Nom du service *"><Input autoFocus aria-label="Nom du service" value={departmentForm.name} onChange={(e: any) => setDepartmentForm({ ...departmentForm, name: e.target.value })} /></Field><Field label="Description"><Textarea aria-label="Description du service" rows={3} value={departmentForm.description} onChange={(e: any) => setDepartmentForm({ ...departmentForm, description: e.target.value })} /></Field><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={departmentForm.isActive} onChange={(e: any) => setDepartmentForm({ ...departmentForm, isActive: e.target.checked })} />Service actif</label><div className="flex justify-end gap-2"><ControlButton onClick={() => setDepartmentForm(null)}>Annuler</ControlButton><PrimaryBtn icon={Save} disabled={saving} onClick={saveDepartment}>{saving ? "Enregistrement…" : "Enregistrer"}</PrimaryBtn></div></div>
    </Modal>}
    {preview && <Modal title="Aperçu du document" onClose={() => setPreview(null)} wide>
      {preview.data instanceof Blob ? <iframe title="Aperçu PDF du document" sandbox="" className="h-[70vh] w-full rounded border" src={previewUrl} /> :
         preview.data?.format === "docx" || preview.data?.format === "text" ? <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded p-5 text-sm leading-6" style={{ color: C.ink, background: "#F8FAFB" }}>{preview.data.text}</pre> :
        preview.data?.format === "xlsx" ? <div className="max-h-[70vh] space-y-5 overflow-auto">{(preview.data.sheets || []).map((sheet: any, si: number) => <div key={`${sheet.name}-${si}`}><h3 className="mb-2 font-semibold">{sheet.name}</h3><div className="overflow-auto"><table className="min-w-full border-collapse text-sm"><tbody>{(sheet.rows || []).map((row: any[], ri: number) => <tr key={ri}>{row.map((cell: any, ci: number) => <td key={ci} className="border px-3 py-2" style={{ borderColor: C.line }}>{String(cell ?? "")}</td>)}</tr>)}</tbody></table></div></div>)}</div> :
          <p className="text-sm" style={{ color: C.inkSoft }}>Le format d’aperçu n’est pas reconnu.</p>}
    </Modal>}
  </div>;
}

function EmptyMessage({ title, detail }: { title: string; detail: string }) {
  return <div className="rounded-md border border-dashed px-5 py-9 text-center" style={{ borderColor: C.line, background: "#FAFBFC" }}><FileText size={23} className="mx-auto mb-3" style={{ color: C.inkFaint }} /><p className="font-semibold" style={{ color: C.ink }}>{title}</p><p className="mt-1 text-sm" style={{ color: C.inkSoft }}>{detail}</p></div>;
}

function Modal({ title, children, onClose, wide = false }: any) {
  return <div className="fixed inset-0 z-[100] flex items-end justify-center bg-[#0E2233]/45 p-0 sm:items-center sm:p-5" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-label={title} className={`max-h-[92dvh] w-full overflow-auto rounded-t-xl bg-white shadow-xl sm:rounded-xl ${wide ? "max-w-4xl" : "max-w-3xl"}`}>
      <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-4" style={{ borderColor: C.line }}><h2 className="text-lg font-semibold" style={{ color: C.navy }}>{title}</h2><button aria-label="Fermer" onClick={onClose} className="rounded-md p-2 hover:bg-slate-100"><X size={18} /></button></div>
      <div className="p-5">{children}</div>
    </section>
  </div>;
}

function TemplateEditor({ template, departments, onChange, onSave, saving }: any) {
  const change = (patch: Partial<Template>) => onChange({ ...template, ...patch });
  const definition = template.definition || emptyDefinition();
  const setDef = (patch: any) => change({ definition: { ...definition, ...patch } });
  const move = (arr: any[], index: number, delta: number, update: (next: any[]) => void) => { const next = [...arr]; const target = index + delta; if (target < 0 || target >= next.length) return; [next[index], next[target]] = [next[target], next[index]]; update(next); };
  const addField = () => setDef({ fields: [...definition.fields, { id: newId(), label: "", type: "text", required: false }] });
  const addSection = () => setDef({ sections: [...definition.sections, { id: newId(), title: "", blocks: [] }] });
  const updateSection = (index: number, next: any) => setDef({ sections: definition.sections.map((s: any, i: number) => i === index ? next : s) });
  const native = Boolean(definition.nativeWord);
  return <div className="space-y-5">
    {native && <div className="rounded-md border p-3 text-xs leading-relaxed" style={{ borderColor: "#EAD9B8", background: "#FFFBF3", color: C.amber }}>Modèle Word natif (source révision {definition.nativeWord.revision}, {definition.nativeWord.fileName}). La mise en page et les marqueurs se modifient dans Word, puis via « Remplacer la source ». Ici, seuls les libellés, types et caractère obligatoire des champs détectés sont modifiables.</div>}
    <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Titre du modèle *"><Input aria-label="Titre du modèle" value={template.title} onChange={(e: any) => change({ title: e.target.value })} /></Field>
      <Field label="Catégorie *"><Input aria-label="Catégorie du modèle" value={template.category} onChange={(e: any) => change({ category: e.target.value })} placeholder="Ex. Rapports d’exploitation" /></Field>
      {!native && <Field label="Format de sortie"><Select aria-label="Format de sortie" value={template.outputFormat} onChange={(e: any) => change({ outputFormat: e.target.value })}><option value="pdf">PDF</option><option value="docx">DOCX</option><option value="xlsx">XLSX</option></Select></Field>}
      <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={template.isActive} onChange={(e: any) => change({ isActive: e.target.checked })} />Modèle actif</label>
      <Field label="Services associés" full><div className="grid gap-2 rounded-md border p-3 sm:grid-cols-2" style={{ borderColor: C.line }}>{departments.length ? departments.map((d: Department) => {
        const linked = template.departmentIds.includes(d.id);
        return <label key={d.id} className="flex items-center gap-2 text-sm" style={{ color: d.isActive ? C.ink : C.inkSoft }}>
          <input type="checkbox" checked={linked} disabled={!d.isActive && !linked} title={!d.isActive ? "Service désactivé : seules les associations existantes peuvent être conservées." : undefined} onChange={(e: any) => change({ departmentIds: e.target.checked ? [...template.departmentIds, d.id] : template.departmentIds.filter((id: number) => id !== d.id) })} />
          {d.name}{!d.isActive && " (désactivé)"}
        </label>;
      }) : <span className="text-sm" style={{ color: C.inkSoft }}>Aucun service créé.</span>}</div></Field>
    </div>
    <div className="border-t pt-4" style={{ borderColor: C.line }}>
      <div className="mb-3 flex items-center justify-between"><div><h3 className="font-semibold" style={{ color: C.navy }}>Champs dynamiques</h3><p className="text-xs" style={{ color: C.inkSoft }}>Définissez les valeurs à compléter lors de la rédaction.</p></div>{!native && <ControlButton icon={Plus} onClick={addField}>Ajouter un champ</ControlButton>}</div>
      <div className="space-y-2">{definition.fields.map((field: DocField, i: number) => <div key={field.id} className="grid gap-2 rounded-md border p-3 sm:grid-cols-[1fr_160px_auto_auto]" style={{ borderColor: C.line }}>
        <Input aria-label={`Libellé du champ ${i + 1}`} placeholder="Libellé" value={field.label} onChange={(e: any) => setDef({ fields: definition.fields.map((f: DocField, j: number) => j === i ? { ...f, label: e.target.value } : f) })} />
        <Select aria-label={`Type du champ ${i + 1}`} value={field.type} onChange={(e: any) => setDef({ fields: definition.fields.map((f: DocField, j: number) => j === i ? { ...f, type: e.target.value } : f) })}><option value="text">Texte</option><option value="textarea">Paragraphe</option><option value="date">Date</option><option value="number">Nombre</option><option value="currency">Montant</option></Select>
        <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={field.required} onChange={(e: any) => setDef({ fields: definition.fields.map((f: DocField, j: number) => j === i ? { ...f, required: e.target.checked } : f) })} />Obligatoire</label>
        {native ? <code className="self-center text-[11px]" style={{ color: C.inkSoft }}>{`{{field:${field.id}}}`}</code> : <MoveActions label={`le champ ${i + 1}`} first={i === 0} last={i === definition.fields.length - 1} onUp={() => move(definition.fields, i, -1, fields => setDef({ fields }))} onDown={() => move(definition.fields, i, 1, fields => setDef({ fields }))} onRemove={() => {
          const fieldId = field.id;
          const token = new RegExp(`\\{\\{\\s*(?:field:)?${fieldId}\\s*\\}\\}`, "g");
          const sections = definition.sections.map((section: any) => ({
            ...section,
            title: section.title.replace(token, ""),
            blocks: section.blocks
              .filter((block: Block) => !((block.type === "field" || block.type === "signature") && block.fieldId === fieldId))
              .map((block: Block) => block.text ? { ...block, text: block.text.replace(token, "") } : block),
          }));
          setDef({ fields: definition.fields.filter((_: any, j: number) => j !== i), sections, footer: definition.footer.replace(token, "") });
        }} />}
      </div>)}</div>
    </div>
    {!native && <><div className="border-t pt-4" style={{ borderColor: C.line }}>
      <div className="mb-3 flex items-center justify-between"><div><h3 className="font-semibold" style={{ color: C.navy }}>Sections et blocs</h3><p className="text-xs" style={{ color: C.inkSoft }}>Réorganisez les éléments qui composent le document.</p></div><ControlButton icon={Plus} onClick={addSection}>Ajouter une section</ControlButton></div>
      <div className="space-y-4">{definition.sections.map((section: any, si: number) => <div key={section.id} className="rounded-lg border p-3 sm:p-4" style={{ borderColor: C.line, background: "#FBFCFD" }}>
         <div className="flex items-start gap-2"><Input aria-label={`Titre de la section ${si + 1}`} placeholder="Titre de section" value={section.title} onChange={(e: any) => updateSection(si, { ...section, title: e.target.value })} /><MoveActions label={`la section ${si + 1}`} first={si === 0} last={si === definition.sections.length - 1} onUp={() => move(definition.sections, si, -1, sections => setDef({ sections }))} onDown={() => move(definition.sections, si, 1, sections => setDef({ sections }))} onRemove={() => setDef({ sections: definition.sections.filter((_: any, j: number) => j !== si) })} /></div>
        <div className="ml-2 mt-3 space-y-2 border-l-2 pl-3 sm:ml-4" style={{ borderColor: "#D8E0E6" }}>
          {section.blocks.map((block: Block, bi: number) => <div key={block.id} className="rounded-md border bg-white p-2.5" style={{ borderColor: C.line }}>
            <div className="mb-2 flex items-center justify-between"><span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: C.accent }}>{({ heading: "Titre", paragraph: "Paragraphe", field: "Champ", signature: "Signature" } as any)[block.type]}</span><MoveActions label={`le bloc ${bi + 1}`} first={bi === 0} last={bi === section.blocks.length - 1} onUp={() => move(section.blocks, bi, -1, blocks => updateSection(si, { ...section, blocks }))} onDown={() => move(section.blocks, bi, 1, blocks => updateSection(si, { ...section, blocks }))} onRemove={() => updateSection(si, { ...section, blocks: section.blocks.filter((_: any, j: number) => j !== bi) })} /></div>
             {block.type === "field" ? <Select aria-label="Champ référencé" value={block.fieldId || ""} onChange={(e: any) => updateSection(si, { ...section, blocks: section.blocks.map((b: Block, j: number) => j === bi ? { ...b, fieldId: e.target.value } : b) })}><option value="">Sélectionner un champ…</option>{definition.fields.map((f: DocField) => <option key={f.id} value={f.id}>{f.label || "Champ sans libellé"}</option>)}</Select> :
               block.type === "signature" ? <div className="grid gap-2 sm:grid-cols-2"><Input aria-label="Libellé de signature" placeholder="Libellé (facultatif)" value={block.text || ""} onChange={(e: any) => updateSection(si, { ...section, blocks: section.blocks.map((b: Block, j: number) => j === bi ? { ...b, text: e.target.value } : b) })} /><Select aria-label="Champ de signature" value={block.fieldId || ""} onChange={(e: any) => updateSection(si, { ...section, blocks: section.blocks.map((b: Block, j: number) => j === bi ? { ...b, fieldId: e.target.value } : b) })}><option value="">Sélectionner un champ…</option>{definition.fields.map((f: DocField) => <option key={f.id} value={f.id}>{f.label || "Champ sans libellé"}</option>)}</Select></div> :
              block.type === "heading" ? <Input aria-label="Texte du titre" placeholder="Texte du titre" value={block.text || ""} onChange={(e: any) => updateSection(si, { ...section, blocks: section.blocks.map((b: Block, j: number) => j === bi ? { ...b, text: e.target.value } : b) })} /> :
              <Textarea aria-label="Texte du paragraphe" rows={2} placeholder="Texte du paragraphe" value={block.text || ""} onChange={(e: any) => updateSection(si, { ...section, blocks: section.blocks.map((b: Block, j: number) => j === bi ? { ...b, text: e.target.value } : b) })} />}
          </div>)}
          <div className="flex flex-wrap gap-2">{(["heading", "paragraph", "field", "signature"] as const).map(type => <ControlButton key={type} icon={Plus} disabled={(type === "field" || type === "signature") && definition.fields.length === 0} onClick={() => updateSection(si, { ...section, blocks: [...section.blocks, { id: newId(), type, ...((type === "field" || type === "signature") ? { fieldId: definition.fields[0]?.id || "", ...(type === "signature" ? { text: "" } : {}) } : { text: "" }) }] })}>Ajouter {({ heading: "un titre", paragraph: "un paragraphe", field: "un champ", signature: "une signature" } as any)[type]}</ControlButton>)}</div>
        </div>
      </div>)}</div>
    </div>
    <Field label="Pied de page"><Textarea aria-label="Pied de page du modèle" rows={2} value={definition.footer} onChange={(e: any) => setDef({ footer: e.target.value })} /></Field></>}
    <div className="flex justify-end border-t pt-4" style={{ borderColor: C.line }}><PrimaryBtn icon={Save} disabled={saving} onClick={onSave}>{saving ? "Enregistrement…" : "Enregistrer le modèle"}</PrimaryBtn></div>
  </div>;
}
