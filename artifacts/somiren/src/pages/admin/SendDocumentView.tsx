import { useState, useEffect, useCallback } from "react";
import { Send, Paperclip, RefreshCw, Trash2, Search, AlertTriangle, X, Save, FileText } from "lucide-react";
import { uploadPrivateFile } from "@/lib/private-media";
import { MAX_DOC_BYTES } from "@/types/media";
import {
  C, SectionCard, PrimaryBtn, GhostBtn, Field, Input, Select, Textarea, Feedback, Pill,
  priorityTone, PriorityLabel, collaboratorOptionLabel, CollaboratorIdentity,
} from "./shared";
import { useAdminApi } from "./api";
import DocumentReturnsPanel from "./DocumentReturnsPanel";
import { DocOpenButton } from "../workspace/components/DocOpen";

type SentAssignment = {
  assignment: {
    id: number;
    documentId: number;
    collaboratorId: number;
    instruction: string | null;
    priority: string;
    dueAt: string | null;
    status: string;
    createdAt: string;
    updatedAt: string;
  };
  document: {
    id: number;
    caseId: number | null;
    title: string;
    manualContent: string | null;
    assetId: string | null;
    fileName: string | null;
    contentType: string | null;
  };
  collaborator: {
    id: number;
    fullName: string;
    email: string;
    role?: string;
    isActive?: boolean;
  };
  case: { id: number; title: string; reference: string } | null;
  returnsCount?: number;
};

const STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  received: { label: "Reçu", tone: "info" },
  in_progress: { label: "En cours", tone: "moyenne" },
  submitted: { label: "Retour envoyé", tone: "actif" },
  completed: { label: "Traité", tone: "basse" },
  pending: { label: "En attente", tone: "neutral" },
};

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}

export default function SendDocumentView() {
  const api = useAdminApi();
  const [users, setUsers] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<SentAssignment[]>([]);
  const [loadingAssignments, setLoadingAssignments] = useState(true);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [form, setForm] = useState({
    collaboratorId: "", caseId: "", priority: "normal", dueAt: "", title: "", instruction: "", manualContent: ""
  });
  const [file, setFile] = useState<File | null>(null);

  const [replacing, setReplacing] = useState<SentAssignment | null>(null);
  const [replaceForm, setReplaceForm] = useState({
    title: "", caseId: "", priority: "normal", dueAt: "", instruction: "", manualContent: "", removeAttachment: false,
  });
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replacingBusy, setReplacingBusy] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState<SentAssignment | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadAssignments = useCallback(async () => {
    setLoadingAssignments(true);
    try {
      const res = await api.get("/admin/document-assignments");
      setAssignments(res.assignments || []);
    } catch (err: any) {
      setError(err.error || "Erreur lors du chargement des documents envoyés.");
    } finally {
      setLoadingAssignments(false);
    }
  }, [api]);

  useEffect(() => {
    api.get("/admin/collaborators").then(r => setUsers(r.collaborators || [])).catch(() => {});
    api.get("/admin/cases").then(r => setCases(r.cases || [])).catch(() => {});
    void loadAssignments();
  }, [api, loadAssignments]);

  const submit = async () => {
    if (!form.collaboratorId || !form.title) {
      setError("Remplissez les champs obligatoires (*)");
      setSuccess(null);
      return;
    }
    if (!form.manualContent.trim() && !file) { setError("Rédigez le document ou joignez un fichier."); setSuccess(null); return; }
    setLoading(true); setError(null); setSuccess(null);
    try {
      const payload: any = { ...form };
      if (!payload.caseId) delete payload.caseId;
      if (!payload.manualContent.trim()) delete payload.manualContent;
      if (file) payload.assetId = await uploadPrivateFile(file, "document", file.name);
      if (!payload.dueAt) delete payload.dueAt;
      if (!payload.instruction) delete payload.instruction;

      await api.post("/admin/document-assignments", payload);
      setSuccess("Assignation créée avec succès.");
      setForm({ collaboratorId: "", caseId: "", priority: "normal", dueAt: "", title: "", instruction: "", manualContent: "" });
      setFile(null);
      await loadAssignments();
    } catch (err: any) {
      setError(err.error || err.message || "Erreur lors de la création.");
    } finally {
      setLoading(false);
    }
  };

  const openReplace = (item: SentAssignment) => {
    setError(null);
    setSuccess(null);
    setReplacing(item);
    setReplaceFile(null);
    setReplaceForm({
      title: item.document.title || "",
      caseId: item.document.caseId ? String(item.document.caseId) : "",
      priority: item.assignment.priority || "normal",
      dueAt: item.assignment.dueAt ? String(item.assignment.dueAt).slice(0, 10) : "",
      instruction: item.assignment.instruction || "",
      manualContent: item.document.manualContent || "",
      removeAttachment: false,
    });
  };

  const submitReplace = async () => {
    if (!replacing || replacingBusy) return;
    if (!replaceForm.title.trim()) {
      setError("Le titre du document est obligatoire.");
      return;
    }
    const keepsExistingAttachment = Boolean(replacing.document.assetId && !replaceForm.removeAttachment);
    const hasAttachment = Boolean(replaceFile || keepsExistingAttachment);
    if (!replaceForm.manualContent.trim() && !hasAttachment) {
      setError("Un fichier joint ou un contenu rédigé est obligatoire.");
      return;
    }
    setReplacingBusy(true); setError(null); setSuccess(null);
    try {
      const payload: Record<string, any> = {
        title: replaceForm.title.trim(),
        manualContent: replaceForm.manualContent.trim() ? replaceForm.manualContent : null,
        caseId: replaceForm.caseId ? Number(replaceForm.caseId) : null,
        priority: replaceForm.priority,
        dueAt: replaceForm.dueAt ? replaceForm.dueAt : null,
        instruction: replaceForm.instruction.trim() ? replaceForm.instruction : null,
      };
      if (replaceFile) {
        payload.assetId = await uploadPrivateFile(replaceFile, "document", replaceFile.name);
      } else if (replaceForm.removeAttachment) {
        payload.removeAttachment = true;
      }
      await api.patch(`/admin/document-assignments/${replacing.assignment.id}`, payload);
      setSuccess(`Le document « ${payload.title} » envoyé à ${replacing.collaborator.fullName} a été remplacé.`);
      setReplacing(null);
      setReplaceFile(null);
      await loadAssignments();
    } catch (err: any) {
      setError(err.error || err.message || "Erreur lors du remplacement du document.");
    } finally {
      setReplacingBusy(false);
    }
  };

  const handleDeleteAssignment = async (item: SentAssignment) => {
    if (deletingId === item.assignment.id) return;
    setDeletingId(item.assignment.id); setError(null); setSuccess(null);
    try {
      await api.del(`/admin/document-assignments/${item.assignment.id}`);
      setSuccess(`Le document « ${item.document.title} » a été retiré de l’espace de ${item.collaborator.fullName}.`);
      setConfirmDelete(null);
      if (replacing?.assignment.id === item.assignment.id) setReplacing(null);
      await loadAssignments();
    } catch (err: any) {
      setError(err.error || err.message || "Impossible de supprimer ce document envoyé.");
    } finally {
      setDeletingId(null);
    }
  };

  const filteredCases = form.collaboratorId
    ? cases.filter((item) => String(item.assignee?.id ?? item.case.assigneeId) === form.collaboratorId)
    : [];

  const replaceCases = replacing
    ? cases.filter((item) => String(item.assignee?.id ?? item.case.assigneeId) === String(replacing.collaborator.id))
    : [];

  const filteredAssignments = assignments.filter((item) => {
    if (!search.trim()) return true;
    const needle = search.trim().toLocaleLowerCase("fr");
    return [
      item.document.title,
      item.document.fileName,
      item.assignment.instruction,
      item.collaborator.fullName,
      item.collaborator.email,
      item.case?.title,
      item.case?.reference,
    ].some((v) => String(v || "").toLocaleLowerCase("fr").includes(needle));
  });

  return (
    <div className="space-y-4">
      <Feedback error={error} success={success} />
      <SectionCard title="Envoyer un document (Assignation) à un collaborateur">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Destinataire *">
            <Select value={form.collaboratorId} onChange={(e: any) => setForm(f => ({ ...f, collaboratorId: e.target.value, caseId: "" }))}>
              <option value="">Sélectionner...</option>
              {users.map(u => <option key={u.id} value={u.id}>{collaboratorOptionLabel(u)}</option>)}
            </Select>
          </Field>
          {users.some(user => String(user.id) === form.collaboratorId && !user.isActive) && <p className="text-xs sm:col-span-2 rounded-md px-3 py-2" style={{ color: C.amber, background: C.amberBg }}>Ce compte suspendu recevra l’assignation, mais ne pourra consulter le document qu’après sa réactivation.</p>}
          <Field label="Dossier associé (facultatif)">
            <Select value={form.caseId} onChange={(e: any) => setForm(f => ({ ...f, caseId: e.target.value }))} disabled={!form.collaboratorId}>
              <option value="">Aucun dossier</option>
              {filteredCases.map(item => <option key={item.case.id} value={item.case.id}>{item.case.title} ({item.case.reference})</option>)}
            </Select>
          </Field>
          <Field label="Titre du document *">
            <Input value={form.title} onChange={(e: any) => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Ex: Rapport Zone X" />
          </Field>
          <Field label="Priorité">
            <Select value={form.priority} onChange={(e: any) => setForm(f => ({ ...f, priority: e.target.value }))}>
              <option value="low">Basse</option><option value="normal">Normale</option><option value="high">Haute</option><option value="urgent">Urgente</option>
            </Select>
          </Field>
          <Field label="Échéance">
            <Input type="date" value={form.dueAt} onChange={(e: any) => setForm(f => ({ ...f, dueAt: e.target.value }))} />
          </Field>
          <Field label="Rédaction du document (10 000 caractères maximum)" full>
            <Textarea rows={8} maxLength={10000} value={form.manualContent} onChange={(e: any) => setForm(f => ({ ...f, manualContent: e.target.value }))} placeholder="Rédigez ici le contenu confidentiel..." />
          </Field>
          <Field label="Pièce jointe (facultative, 20 Mo max)" full>
            <label className="flex items-center gap-2 text-sm cursor-pointer" style={{ color: C.inkSoft }}>
              <Paperclip size={15} />
              <input type="file" onChange={(e) => { const x = e.target.files?.[0] || null; if (x && x.size > MAX_DOC_BYTES) { setError("Fichier trop volumineux (20 Mo maximum)."); e.target.value = ""; return; } setError(null); setFile(x); }} />
            </label>
            {file && <p className="text-xs mt-1" style={{ color: C.inkSoft }}>{file.name} <button type="button" className="underline ml-2" onClick={() => setFile(null)}>Retirer</button></p>}
          </Field>
          <Field label="Instruction" full>
            <Textarea rows={3} value={form.instruction} onChange={(e: any) => setForm(f => ({ ...f, instruction: e.target.value }))} placeholder="Ex. Analyser et préparer une synthèse..." />
          </Field>
        </div>
        <div className="flex justify-end mt-4">
          <PrimaryBtn icon={Send} onClick={submit} disabled={loading || !form.collaboratorId || !form.title || (!form.manualContent.trim() && !file)}>{loading ? "Création..." : "Créer l'assignation"}</PrimaryBtn>
        </div>
      </SectionCard>

      <SectionCard
        title="Documents envoyés aux collaborateurs"
        action={<GhostBtn icon={RefreshCw} onClick={() => void loadAssignments()} disabled={loadingAssignments}>Actualiser</GhostBtn>}
      >
        <div className="flex items-center gap-2 px-3 py-2 rounded-md mb-4 bg-white" style={{ border: `1px solid ${C.line}` }}>
          <Search size={15} style={{ color: C.inkFaint }} />
          <input
            aria-label="Rechercher un document envoyé"
            data-testid="input-search-sent-documents"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par titre, fichier, collaborateur ou instruction…"
            className="flex-1 text-sm outline-none bg-transparent"
          />
        </div>

        {loadingAssignments ? (
          <p className="text-sm py-3" style={{ color: C.inkSoft }}>Chargement…</p>
        ) : filteredAssignments.length === 0 ? (
          <p className="text-sm py-3" style={{ color: C.inkSoft }}>
            {search.trim() ? "Aucun document envoyé ne correspond à votre recherche." : "Aucun document envoyé pour le moment."}
          </p>
        ) : (
          <div className="space-y-3">
            {filteredAssignments.map((item) => {
              const statusMeta = STATUS_LABELS[item.assignment.status] || { label: item.assignment.status, tone: "neutral" };
              return (
                <article
                  key={item.assignment.id}
                  data-testid={`card-sent-document-${item.assignment.id}`}
                  className="rounded-md border p-4 bg-white space-y-2.5"
                  style={{ borderColor: C.line }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <FileText size={15} style={{ color: C.navy }} aria-hidden />
                        <h4 className="font-semibold text-sm" style={{ color: C.ink }}>{item.document.title}</h4>
                        <Pill tone={priorityTone(item.assignment.priority)}>
                          <PriorityLabel p={item.assignment.priority} />
                        </Pill>
                        <Pill tone={statusMeta.tone}>{statusMeta.label}</Pill>
                        {(item.returnsCount ?? 0) > 0 && (
                          <Pill tone="actif">{item.returnsCount} retour{(item.returnsCount ?? 0) > 1 ? "s" : ""}</Pill>
                        )}
                      </div>
                      <p className="text-xs" style={{ color: C.inkSoft }}>
                        Destinataire : <CollaboratorIdentity person={item.collaborator} showRole showStatus />
                      </p>
                      <p className="text-xs" style={{ color: C.inkFaint }}>
                        Mis à jour le {formatDate(item.assignment.updatedAt)}
                        {item.assignment.dueAt ? ` · Échéance : ${formatDate(item.assignment.dueAt)}` : ""}
                        {item.case ? ` · Dossier : ${item.case.title} (${item.case.reference})` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openReplace(item)}
                        data-testid={`button-replace-assignment-${item.assignment.id}`}
                        className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium hover:bg-gray-50 transition-colors"
                        style={{ color: C.navy, border: `1px solid ${C.line}`, background: "white" }}
                      >
                        <RefreshCw size={13} aria-hidden /> Remplacer
                      </button>
                      <button
                        type="button"
                        onClick={() => { setError(null); setSuccess(null); setConfirmDelete(item); }}
                        disabled={deletingId === item.assignment.id}
                        data-testid={`button-delete-assignment-${item.assignment.id}`}
                        className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium hover:bg-red-50 transition-colors disabled:opacity-50"
                        style={{ color: C.red, border: `1px solid ${C.line}`, background: "white" }}
                      >
                        <Trash2 size={13} aria-hidden /> Supprimer
                      </button>
                    </div>
                  </div>

                  {item.assignment.instruction && (
                    <p className="text-xs whitespace-pre-wrap break-words" style={{ color: C.inkSoft }}>
                      <span className="font-medium" style={{ color: C.ink }}>Instruction : </span>
                      {item.assignment.instruction}
                    </p>
                  )}

                  {item.document.assetId && (
                    <div>
                      <DocOpenButton
                        doc={{
                          ...item.document,
                          downloadPath: `/admin/document-assignments/${item.assignment.id}/file`,
                        }}
                        compact
                        testId={`button-admin-open-sent-${item.assignment.id}`}
                      />
                    </div>
                  )}

                  {item.document.manualContent && (
                    <details className="text-xs">
                      <summary className="cursor-pointer font-medium" style={{ color: C.navy }}>
                        Afficher le texte du document
                      </summary>
                      <div className="mt-2 rounded-md p-3 text-sm whitespace-pre-wrap break-words" style={{ background: C.bg, color: C.ink }}>
                        {item.document.manualContent}
                      </div>
                    </details>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </SectionCard>

      {replacing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="replace-assignment-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(14, 34, 51, 0.55)" }}
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg bg-white p-5 shadow-xl space-y-4" style={{ border: `1px solid ${C.line}`, color: C.ink }}>
            <div className="flex items-start justify-between gap-3 pb-3" style={{ borderBottom: `1px solid ${C.line}` }}>
              <div>
                <h2 id="replace-assignment-title" className="text-base font-semibold" style={{ color: C.ink }}>
                  Remplacer le document envoyé
                </h2>
                <p className="mt-1 text-xs" style={{ color: C.inkSoft }}>
                  Destinataire : <CollaboratorIdentity person={replacing.collaborator} showRole showStatus />
                </p>
              </div>
              <button
                type="button"
                aria-label="Fermer"
                disabled={replacingBusy}
                onClick={() => setReplacing(null)}
                className="rounded-md p-1.5 hover:bg-gray-100 disabled:opacity-50"
                style={{ color: C.inkSoft }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Titre du document *" full>
                <Input
                  data-testid="input-replace-title"
                  value={replaceForm.title}
                  onChange={(e: any) => setReplaceForm(f => ({ ...f, title: e.target.value }))}
                  disabled={replacingBusy}
                />
              </Field>
              <Field label="Dossier associé (facultatif)">
                <Select
                  value={replaceForm.caseId}
                  onChange={(e: any) => setReplaceForm(f => ({ ...f, caseId: e.target.value }))}
                  disabled={replacingBusy}
                >
                  <option value="">Aucun dossier</option>
                  {replaceCases.map(item => <option key={item.case.id} value={item.case.id}>{item.case.title} ({item.case.reference})</option>)}
                </Select>
              </Field>
              <Field label="Priorité">
                <Select
                  value={replaceForm.priority}
                  onChange={(e: any) => setReplaceForm(f => ({ ...f, priority: e.target.value }))}
                  disabled={replacingBusy}
                >
                  <option value="low">Basse</option><option value="normal">Normale</option><option value="high">Haute</option><option value="urgent">Urgente</option>
                </Select>
              </Field>
              <Field label="Échéance">
                <Input
                  type="date"
                  value={replaceForm.dueAt}
                  onChange={(e: any) => setReplaceForm(f => ({ ...f, dueAt: e.target.value }))}
                  disabled={replacingBusy}
                />
              </Field>
              <Field label="Nouveau fichier de remplacement (20 Mo max)" full>
                {replacing.document.fileName && !replaceFile && !replaceForm.removeAttachment && (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2 text-xs" style={{ background: C.bg, color: C.inkSoft }}>
                    <span>Fichier actuel : <strong style={{ color: C.ink }}>{replacing.document.fileName}</strong></span>
                    <button
                      type="button"
                      disabled={replacingBusy}
                      onClick={() => setReplaceForm(f => ({ ...f, removeAttachment: true }))}
                      className="underline font-medium"
                      style={{ color: C.red }}
                    >
                      Retirer le fichier actuel
                    </button>
                  </div>
                )}
                {replaceForm.removeAttachment && !replaceFile && (
                  <p className="mb-2 text-xs" style={{ color: C.amber }}>
                    Le fichier actuel sera retiré lors de l’enregistrement.{" "}
                    <button type="button" className="underline" onClick={() => setReplaceForm(f => ({ ...f, removeAttachment: false }))}>Annuler le retrait</button>
                  </p>
                )}
                <label className="flex items-center gap-2 text-sm cursor-pointer" style={{ color: C.inkSoft }}>
                  <Paperclip size={15} />
                  <input
                    type="file"
                    data-testid="input-replace-file"
                    disabled={replacingBusy}
                    onChange={(e) => {
                      const picked = e.target.files?.[0] || null;
                      if (picked && picked.size > MAX_DOC_BYTES) {
                        setError("Fichier trop volumineux (20 Mo maximum).");
                        e.target.value = "";
                        return;
                      }
                      setError(null);
                      setReplaceFile(picked);
                      if (picked) setReplaceForm(f => ({ ...f, removeAttachment: false }));
                    }}
                  />
                </label>
                {replaceFile && (
                  <p className="text-xs mt-1" style={{ color: C.green }}>
                    Nouveau fichier sélectionné : {replaceFile.name}{" "}
                    <button type="button" className="underline ml-2" style={{ color: C.inkSoft }} onClick={() => setReplaceFile(null)}>Retirer</button>
                  </p>
                )}
              </Field>
              <Field label="Rédaction du document (10 000 caractères maximum)" full>
                <Textarea
                  rows={6}
                  maxLength={10000}
                  data-testid="input-replace-content"
                  value={replaceForm.manualContent}
                  onChange={(e: any) => setReplaceForm(f => ({ ...f, manualContent: e.target.value }))}
                  disabled={replacingBusy}
                />
              </Field>
              <Field label="Instruction" full>
                <Textarea
                  rows={3}
                  data-testid="input-replace-instruction"
                  value={replaceForm.instruction}
                  onChange={(e: any) => setReplaceForm(f => ({ ...f, instruction: e.target.value }))}
                  disabled={replacingBusy}
                />
              </Field>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2" style={{ borderTop: `1px solid ${C.line}` }}>
              <button
                type="button"
                disabled={replacingBusy}
                onClick={() => setReplacing(null)}
                className="inline-flex items-center justify-center rounded-md px-3.5 py-2 text-[13px] font-medium disabled:opacity-50"
                style={{ background: "white", color: C.ink, border: `1px solid ${C.line}` }}
                data-testid="button-cancel-replace-assignment"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={replacingBusy || !replaceForm.title.trim()}
                onClick={() => void submitReplace()}
                className="inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ background: C.navy, color: "white" }}
                data-testid="button-confirm-replace-assignment"
              >
                <Save size={14} aria-hidden />
                {replacingBusy ? "Remplacement…" : "Enregistrer le remplacement"}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-assignment-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(14, 34, 51, 0.55)" }}
        >
          <div className="w-full max-w-lg rounded-lg bg-white p-5 shadow-xl space-y-4" style={{ border: `1px solid ${C.line}`, color: C.ink }}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: C.redBg, color: C.red }}>
                  <AlertTriangle size={18} aria-hidden />
                </span>
                <div>
                  <h2 id="delete-assignment-title" className="text-base font-semibold" style={{ color: C.ink }}>
                    Supprimer ce document envoyé ?
                  </h2>
                  <p className="mt-1 text-sm font-medium" style={{ color: C.ink }}>
                    {confirmDelete.document.title}
                  </p>
                  <p className="mt-0.5 text-xs" style={{ color: C.inkSoft }}>
                    Destinataire : <CollaboratorIdentity person={confirmDelete.collaborator} showRole={false} />
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fermer"
                disabled={deletingId === confirmDelete.assignment.id}
                onClick={() => setConfirmDelete(null)}
                className="rounded-md p-1.5 hover:bg-gray-100 disabled:opacity-50"
                style={{ color: C.inkSoft }}
              >
                <X size={16} />
              </button>
            </div>
            <div className="rounded-md p-3.5 text-sm" style={{ background: C.redBg, color: C.red }}>
              Ce document sera immédiatement retiré de l’espace du collaborateur
              {(confirmDelete.returnsCount ?? 0) > 0 ? " ainsi que ses fichiers retournés associés" : ""}.
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingId === confirmDelete.assignment.id}
                onClick={() => setConfirmDelete(null)}
                className="inline-flex items-center justify-center rounded-md px-3.5 py-2 text-[13px] font-medium disabled:opacity-50"
                style={{ background: "white", color: C.ink, border: `1px solid ${C.line}` }}
                data-testid="button-cancel-delete-assignment"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={deletingId === confirmDelete.assignment.id}
                onClick={() => void handleDeleteAssignment(confirmDelete)}
                className="inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ background: C.red, color: "white" }}
                data-testid="button-confirm-delete-assignment"
              >
                <Trash2 size={14} aria-hidden />
                {deletingId === confirmDelete.assignment.id ? "Suppression…" : "Supprimer le document"}
              </button>
            </div>
          </div>
        </div>
      )}

      <DocumentReturnsPanel />
    </div>
  );
}
