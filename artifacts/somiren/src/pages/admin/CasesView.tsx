import { useState, useEffect } from "react";
import { Plus, Save, X } from "lucide-react";
import { C, SectionCard, PrimaryBtn, GhostBtn, Pill, priorityTone, PriorityLabel, Feedback, Input, Select, Textarea, Field, SkeletonRows, EmptyState, CollaboratorIdentity, collaboratorOptionLabel } from "./shared";
import { useAdminApi } from "./api";
import { Link, useSearch } from "wouter";
import WorkflowPanel from "@/components/workflow/WorkflowPanel";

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
    const refresh = () => { if (!showCreate) load(); };
    const timer = setInterval(refresh, 20_000);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [showCreate]);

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
              return (
              <div key={c.id} className="p-4 rounded-md bg-white" style={{ border: `1px solid ${C.line}` }}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium" style={{ color: C.ink }}>{c.title} <span className="font-normal text-xs ml-2 text-gray-500">{c.reference}</span></p>
                  <p className="text-[12.5px]" style={{ color: C.inkSoft }}>Assigné à {assigneeIdentity?.fullName ? <CollaboratorIdentity person={assigneeIdentity} showStatus /> : "Personne"}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Pill tone={priorityTone(c.priority)}><PriorityLabel p={c.priority} /></Pill>
                </div>
                </div>
                <p className="text-sm mt-3 whitespace-pre-wrap">{c.summary}</p>
                {c.instructions && <p className="text-sm mt-2 whitespace-pre-wrap">{c.instructions}</p>}
                <p className="text-xs mt-2">Échéance : {c.dueDate ? new Date(c.dueDate).toLocaleDateString("fr-FR") : "—"} · Avancement validé : {c.progress}%</p>
                <WorkflowPanel scope="admin" kind="case" id={c.id} onChanged={load} />
                <Link className="text-sm underline" href={`/admin?view=tasks&case=${c.id}`}>Consulter les tâches associées</Link>
              </div>
            )})}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
