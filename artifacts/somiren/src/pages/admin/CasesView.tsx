import { useState, useEffect } from "react";
import { Download, ExternalLink, Plus, Save, Trash2, X } from "lucide-react";
import { C, SectionCard, PrimaryBtn, GhostBtn, Pill, priorityTone, PriorityLabel, Feedback, Input, Select, Textarea, Field, SkeletonRows, EmptyState, CollaboratorIdentity, collaboratorOptionLabel } from "./shared";
import { useAdminApi } from "./api";
import { Link, useSearch } from "wouter";
import WorkflowPanel from "@/components/workflow/WorkflowPanel";
import { downloadPrivateMedia, openPrivateMedia } from "@/lib/private-media";

export default function CasesView() {
  const api = useAdminApi();
  const focusedId = new URLSearchParams(useSearch()).get("item");
  const [cases, setCases] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ reference: "", title: "", summary: "", assigneeId: "", priority: "normal" });
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  const handleDownloadDoc = async (doc: any) => {
    setBusyDocId(`dl-${doc.id}`);
    setError(null);
    try {
      await downloadPrivateMedia(doc.downloadPath || `/admin/document-management/documents/${doc.id}/file`, doc.fileName || doc.title);
    } catch (err: any) {
      setError(err?.error || err?.message || "Impossible de télécharger la pièce jointe.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusyDocId(null);
    }
  };

  const handleOpenDoc = async (doc: any) => {
    setBusyDocId(`open-${doc.id}`);
    setError(null);
    try {
      await openPrivateMedia(doc.downloadPath || `/admin/document-management/documents/${doc.id}/file`);
    } catch (err: any) {
      setError(err?.error || err?.message || "Impossible d’ouvrir la pièce jointe.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusyDocId(null);
    }
  };

  const load = () => {
    setLoading(true);
    Promise.all([
      api.get("/admin/cases").catch(err => { setError(err.error || "Erreur dossiers"); return { cases: [] }; }),
      api.get("/admin/collaborators").catch(() => { return { collaborators: [] }; })
    ]).then(([cRes, uRes]) => {
      setCases(cRes.cases || []);
      setUsers(uRes.collaborators || []);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);
  useEffect(() => {
    const refresh = () => { if (!showCreate && !deleteTarget) load(); };
    const timer = setInterval(refresh, 20_000);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [showCreate, deleteTarget]);

  const handleCreate = async () => {
    if (!form.title || !form.reference || !form.summary || !form.assigneeId) return setError("Remplissez les champs obligatoires (*)");
    setError(null); setSuccess(null); setCreating(true);
    try {
      await api.post("/admin/cases", { ...form, assigneeId: Number(form.assigneeId) });
      setSuccess("Dossier créé avec succès.");
      setShowCreate(false);
      setForm({ reference: "", title: "", summary: "", assigneeId: "", priority: "normal" });
      load();
    } catch (err: any) {
      setError(err.error || "Erreur création dossier");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setError(null); setSuccess(null); setDeleting(true);
    try {
      const res = await api.del(`/admin/cases/${deleteTarget.case.id}`);
      const tasksDeleted = res?.deletedTasksCount ?? 0;
      const docsDeleted = res?.deletedDocumentsCount ?? 0;
      const details: string[] = [];
      if (tasksDeleted > 0) details.push(`${tasksDeleted} tâche${tasksDeleted > 1 ? "s" : ""}`);
      if (docsDeleted > 0) details.push(`${docsDeleted} document${docsDeleted > 1 ? "s" : ""}`);
      setSuccess(details.length ? `Dossier supprimé avec ${details.join(" et ")}.` : "Dossier supprimé définitivement.");
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      setError(err.error || "Erreur suppression du dossier");
    } finally {
      setDeleting(false);
    }
  };

  const selectedAssignee = users.find(user => String(user.id) === form.assigneeId);

  return (
    <div className="space-y-4">
      <Feedback error={error} success={success} />
      <SectionCard title="Dossiers" action={<PrimaryBtn icon={Plus} onClick={() => setShowCreate(!showCreate)}>Nouveau dossier</PrimaryBtn>}>
        
        {showCreate && (
          <div className="mb-6 p-4 bg-gray-50 rounded-md border space-y-4" style={{ borderColor: C.line }}>
            <h4 className="font-medium text-sm" style={{ color: C.ink }}>Créer un dossier</h4>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Référence *"><Input value={form.reference} onChange={(e:any)=>setForm(f=>({...f, reference: e.target.value}))} placeholder="DOS-2024-..." /></Field>
              <Field label="Titre *"><Input value={form.title} onChange={(e:any)=>setForm(f=>({...f, title: e.target.value}))} /></Field>
              <Field label="Assigner à *"><Select value={form.assigneeId} onChange={(e:any)=>setForm(f=>({...f, assigneeId: e.target.value}))}>
                <option value="">Sélectionner...</option>
                {users.filter(u => u.role !== "ADMIN").map(u => <option key={u.id} value={u.id}>{collaboratorOptionLabel(u)}</option>)}
              </Select></Field>
              {selectedAssignee && <div className="sm:col-span-2 rounded-md border px-3 py-2.5" style={{ borderColor: C.line, background: C.blueBg }} aria-live="polite">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: C.inkSoft }}>Destinataire du dossier</p>
                <CollaboratorIdentity person={selectedAssignee} showStatus />
              </div>}
              <p className="text-xs sm:col-span-2" style={{ color: C.inkSoft }}>Un compte suspendu peut recevoir ce dossier ; il devra être réactivé pour y accéder.</p>
              <Field label="Priorité"><Select value={form.priority} onChange={(e:any)=>setForm(f=>({...f, priority: e.target.value}))}>
                <option value="low">Basse</option><option value="normal">Normale</option><option value="high">Haute</option><option value="urgent">Urgente</option>
              </Select></Field>
              <Field label="Résumé *" full><Textarea rows={2} value={form.summary} onChange={(e:any)=>setForm(f=>({...f, summary: e.target.value}))} /></Field>
            </div>
            <div className="flex gap-2 justify-end mt-2">
              <GhostBtn icon={X} onClick={() => setShowCreate(false)}>Annuler</GhostBtn>
              <PrimaryBtn icon={Save} onClick={handleCreate} disabled={creating}>Enregistrer</PrimaryBtn>
            </div>
          </div>
        )}

        {focusedId && <Link href="/admin?view=cases" className="block text-sm underline mb-3">Voir tous les dossiers</Link>}
        {loading && !cases.length ? <SkeletonRows /> : cases.length === 0 ? <EmptyState title="Aucun dossier" hint="Les dossiers assignés aux collaborateurs apparaîtront ici." /> : (
          <div className="space-y-3">
            {cases.filter(item => !focusedId || String(item.case.id) === focusedId).map((item) => {
              const c = item.case;
              const assignee = item.assignee;
              const assigneeIdentity = users.find(user => user.id === assignee?.id) || assignee;
              const tasksCount = item.tasksCount ?? 0;
              const documentsCount = item.documentsCount ?? 0;
              return (
              <div key={c.id} className="p-4 rounded-md bg-white" style={{ border: `1px solid ${C.line}` }}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium" style={{ color: C.ink }}>{c.title} <span className="font-normal text-xs ml-2 text-gray-500">{c.reference}</span></p>
                  <p className="text-[12.5px]" style={{ color: C.inkSoft }}>Assigné à {assigneeIdentity?.fullName ? <CollaboratorIdentity person={assigneeIdentity} showStatus /> : "Personne"}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Pill tone={priorityTone(c.priority)}><PriorityLabel p={c.priority} /></Pill>
                  <GhostBtn icon={Trash2} tone="danger" onClick={() => { setError(null); setSuccess(null); setDeleteTarget(item); }}>Supprimer</GhostBtn>
                </div>
                </div>
                <p className="text-sm mt-3 whitespace-pre-wrap">{c.summary}</p>
                {c.instructions && <p className="text-sm mt-2 whitespace-pre-wrap">{c.instructions}</p>}
                <p className="text-xs mt-2" style={{ color: C.inkSoft }}>
                  Échéance : {c.dueDate ? new Date(c.dueDate).toLocaleDateString("fr-FR") : "—"} · Avancement validé : {c.progress}% · {tasksCount} tâche{tasksCount > 1 ? "s" : ""} · {documentsCount} document{documentsCount > 1 ? "s" : ""}
                </p>
                {Array.isArray(item.documents) && item.documents.length > 0 && (
                  <div className="mt-3 rounded-md p-3 space-y-2" style={{ background: C.bg, border: `1px solid ${C.line}` }}>
                    <p className="text-xs font-semibold" style={{ color: C.ink }}>Documents & livrables du dossier ({item.documents.length})</p>
                    {item.documents.map((doc: any) => (
                      <div key={doc.id} className="text-xs rounded bg-white p-2.5 space-y-2" style={{ border: `1px solid ${C.line}` }}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-medium break-words" style={{ color: C.ink }}>
                              {doc.title}
                              {doc.category && <span className="ml-2 font-normal" style={{ color: C.inkSoft }}>({doc.category})</span>}
                            </span>
                            {doc.fileName && <p className="mt-0.5 break-all text-[11px]" style={{ color: C.inkSoft }}>{doc.fileName}</p>}
                          </div>
                          {(doc.assetId || doc.downloadPath) && (
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={busyDocId === `dl-${doc.id}`}
                                onClick={() => handleDownloadDoc(doc)}
                                data-testid={`button-case-doc-download-${doc.id}`}
                                className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors hover:bg-slate-50 disabled:opacity-50"
                                style={{ borderColor: C.line, color: C.navy }}
                              >
                                <Download size={12} />
                                {busyDocId === `dl-${doc.id}` ? "Téléchargement…" : "Télécharger"}
                              </button>
                              <button
                                type="button"
                                disabled={busyDocId === `open-${doc.id}`}
                                onClick={() => handleOpenDoc(doc)}
                                data-testid={`button-case-doc-open-${doc.id}`}
                                className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors hover:bg-slate-50 disabled:opacity-50"
                                style={{ borderColor: C.line, color: C.ink }}
                              >
                                <ExternalLink size={12} />
                                {busyDocId === `open-${doc.id}` ? "Ouverture…" : "Ouvrir"}
                              </button>
                            </div>
                          )}
                        </div>
                        {doc.manualContent && (
                          <details>
                            <summary className="cursor-pointer font-medium" style={{ color: C.accent }}>Afficher le contenu transmis</summary>
                            <p className="mt-1.5 whitespace-pre-wrap break-words" style={{ color: C.ink }}>{doc.manualContent}</p>
                          </details>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <WorkflowPanel scope="admin" kind="case" id={c.id} onChanged={load} />
                <Link className="text-sm underline" href={`/admin?view=tasks&case=${c.id}`}>Consulter les tâches associées</Link>
              </div>
            )})}
          </div>
        )}
      </SectionCard>

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(15, 23, 42, 0.55)" }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-case-title"
        >
          <div className="w-full max-w-md rounded-md p-5 space-y-4 shadow-lg" style={{ background: C.card, border: `1px solid ${C.line}` }}>
            <div className="space-y-1">
              <h3 id="delete-case-title" className="text-base font-semibold" style={{ color: C.ink }}>
                Supprimer définitivement ce dossier ?
              </h3>
              <p className="text-sm font-medium" style={{ color: C.ink }}>
                {deleteTarget.case.title} <span className="font-normal text-xs" style={{ color: C.inkSoft }}>({deleteTarget.case.reference})</span>
              </p>
              {deleteTarget.assignee?.fullName && (
                <div className="pt-1">
                  <CollaboratorIdentity person={users.find(u => u.id === deleteTarget.assignee.id) || deleteTarget.assignee} showStatus />
                </div>
              )}
            </div>
            <div className="rounded-md p-3 text-xs space-y-1" style={{ background: C.redBg, color: C.red, border: `1px solid ${C.red}` }}>
              <p className="font-semibold">Action irréversible</p>
              <p>
                La suppression de ce dossier entraînera également la suppression définitive de toutes les tâches associées
                ({deleteTarget.tasksCount ?? 0} tâche{(deleteTarget.tasksCount ?? 0) > 1 ? "s" : ""}) ainsi que de tous les documents qui y sont attachés
                ({deleteTarget.documentsCount ?? 0} document{(deleteTarget.documentsCount ?? 0) > 1 ? "s" : ""}) et leurs attributions.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <GhostBtn icon={X} onClick={() => setDeleteTarget(null)} disabled={deleting}>Annuler</GhostBtn>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-opacity disabled:opacity-50"
                style={{ background: C.red, color: "#FFFFFF" }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? "Suppression..." : "Supprimer définitivement"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
