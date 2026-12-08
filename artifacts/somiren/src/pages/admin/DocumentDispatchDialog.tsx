import { useEffect, useRef, useState } from "react";
import { useDispatchAdminDocument } from "@workspace/api-client-react";
import { Check, FileCheck2, Send } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { getApiBase } from "@/lib/api";
import { C, Feedback, Field, GhostBtn, Input, PrimaryBtn, Select, Textarea, CollaboratorIdentity, collaboratorOptionLabel } from "./shared";
import { useAdminApi } from "./api";
import { isDocxDocument } from "./word/LibraryWordActions";
import PdfPreview from "@/components/documents/PdfPreview";

export type DispatchDocument = {
  id: number; title: string; assetId: string | null; contentType?: string | null;
  fileName?: string | null; manualContent?: string | null; caseId?: number | null; taskId?: number | null;
};
type Person = { id: number; fullName: string; email: string; role: string; isActive: boolean };
type Work = { id: number; title: string; assigneeId: number; caseId?: number | null; status: string };
type Preview = { url?: string; text?: string; sheets?: Array<{ name: string; rows: string[][] }>; fallbackNote?: string };
const failure = (error: unknown) => {
  const e = error as { error?: string; message?: string };
  return e?.error || e?.message || "La préparation a échoué. Réessayez.";
};

export default function DocumentDispatchDialog({ document, onClose, onSent }: {
  document: DispatchDocument; onClose: () => void; onSent: (message: string) => void;
}) {
  const api = useAdminApi();
  const dispatch = useDispatchAdminDocument();
  const requestId = useRef(crypto.randomUUID());
  const [step, setStep] = useState(0);
  const [checked, setChecked] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [cases, setCases] = useState<Work[]>([]);
  const [tasks, setTasks] = useState<Work[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [instruction, setInstruction] = useState("");
  const [mode, setMode] = useState("create");
  const [taskTitle, setTaskTitle] = useState(document.title);
  const [caseId, setCaseId] = useState("");
  const [taskId, setTaskId] = useState("");
  const [priority, setPriority] = useState<"normal" | "low" | "high" | "urgent">("normal");
  const [dueAt, setDueAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);
  const [deliveries, setDeliveries] = useState<number | null>(null);
  const submission = useRef<Parameters<typeof dispatch.mutateAsync>[0] | null>(null);
  useEffect(() => {
    let active = true;
    let url = "";
    const controller = new AbortController();
    setLoading(true); setError(""); setPreview(null); setChecked(false);
    (async () => {
      try {
        const [p, c, t] = await Promise.all([api.get("/admin/collaborators"), api.get("/admin/cases"), api.get("/admin/tasks")]);
        let rendered: Preview;
        if (!document.assetId && document.manualContent) rendered = { text: document.manualContent };
        else {
          const loadPreviewFallback = async (pdfErrorMessage?: string): Promise<Preview> => {
            try {
              const pr = await fetch(`${getApiBase()}/admin/document-management/documents/${document.id}/preview`, { credentials: "include", signal: controller.signal });
              if (pr.ok) {
                if (pr.headers.get("content-type")?.includes("application/json")) {
                  const data = await pr.json();
                  return {
                    ...data,
                    fallbackNote: pdfErrorMessage
                      ? "Aperçu PDF indisponible sur le serveur — aperçu texte affiché ci-dessous. Le fichier DOCX original sera transmis intact."
                      : undefined,
                  };
                }
                const blob = await pr.blob();
                if (blob.type.includes("pdf")) {
                  url = URL.createObjectURL(blob);
                  return { url };
                }
              }
            } catch {
              // Fall through to metadata-only verification below
            }
            return {
              fallbackNote: pdfErrorMessage
                ? "Aperçu PDF indisponible sur le serveur. Le fichier original reste intact et prêt à être attribué."
                : "L’aperçu intégré n’est pas disponible pour ce fichier, mais le document original reste intact et prêt à être attribué.",
            };
          };

          if (isDocxDocument(document)) {
            try {
              const r = await fetch(`${getApiBase()}/admin/document-management/documents/${document.id}/pdf`, { credentials: "include", signal: controller.signal });
              if (!r.ok) {
                const msg = (await r.json().catch(() => null))?.error || `HTTP ${r.status}`;
                rendered = await loadPreviewFallback(msg);
              } else {
                const blob = await r.blob();
                if (blob.type.includes("pdf")) {
                  url = URL.createObjectURL(blob);
                  rendered = { url };
                } else {
                  rendered = await loadPreviewFallback("PDF non valide");
                }
              }
            } catch {
              rendered = await loadPreviewFallback("Conversion PDF interrompue");
            }
          } else {
            rendered = await loadPreviewFallback();
          }
        }
        if (!active) { if (url) URL.revokeObjectURL(url); return; }
        const loadedPeople: Person[] = p.collaborators.filter((person: Person) => person.role !== "ADMIN");
        const loadedCases: Work[] = c.cases.map((item: Work | { case: Work }) => "case" in item ? item.case : item);
        const loadedTasks: Work[] = t.tasks.map((item: Work | { task: Work }) => "task" in item ? item.task : item);
        setPeople(loadedPeople);
        setCases(loadedCases);
        setTasks(loadedTasks);
        setPreview(rendered);
        if (document.taskId) {
          const linked = loadedTasks.find(item => item.id === document.taskId);
          if (linked && loadedPeople.some(person => person.id === linked.assigneeId)) {
            setSelected([linked.assigneeId]);
            setMode("link");
            setTaskId(String(linked.id));
            if (linked.caseId) setCaseId(String(linked.caseId));
          }
        }
      } catch (e) { if (active) setError(failure(e)); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [api, document, nonce]);
  const recipients = people.filter(p => selected.includes(p.id));
  const availableCases = cases.filter(c => selected.length === 1 && c.assigneeId === selected[0] && !["submitted", "completed"].includes(c.status));
  const availableTasks = tasks.filter(t => selected.length === 1 && t.assigneeId === selected[0] && (!caseId || t.caseId === Number(caseId)));
  const canContinue = recipients.length > 0 && recipients.length <= 20 && (mode !== "create" || !!taskTitle.trim()) && (mode !== "link" || !!taskId);
  const change = (action: () => void) => { submission.current = null; requestId.current = crypto.randomUUID(); setError(""); action(); };
  const send = async () => {
    if (!checked || !canContinue || dispatch.isPending || deliveries !== null) return;
    if (!submission.current) submission.current = { id: document.id, data: {
      requestId: requestId.current, expectedAssetId: document.assetId,
      instruction, recipients: recipients.map(p => ({
        collaboratorId: p.id, caseId: recipients.length === 1 && caseId ? Number(caseId) : null,
        taskId: mode === "link" ? Number(taskId) : null,
      })),
      ...(mode === "create" ? { newTask: {
        title: taskTitle.trim(), description: instruction, priority,
        dueAt: dueAt ? new Date(`${dueAt}T17:00:00`).toISOString() : null,
      } } : {}),
    } };
    setError("");
    try {
      const receipt = await dispatch.mutateAsync(submission.current);
      setDeliveries(receipt.deliveries.length);
    } catch (e) { setError(failure(e)); }
  };
  const finish = () => onSent(`${deliveries} destinataire${deliveries === 1 ? "" : "s"} notifié${deliveries === 1 ? "" : "s"}. ${mode === "create" ? "Les tâches attendent leur acceptation." : "Le document a été attribué."}`);
  return <Dialog open onOpenChange={open => { if (!open && !dispatch.isPending) deliveries !== null ? finish() : onClose(); }}>
    <DialogContent className="adm-root max-h-[92dvh] w-[calc(100%-1rem)] max-w-4xl overflow-y-auto bg-white p-4 sm:p-6" onInteractOutside={e => { if (dispatch.isPending) e.preventDefault(); }}>
      <DialogHeader>
        <DialogTitle>{deliveries !== null ? "Transmission effectuée" : "Préparer la transmission"}</DialogTitle>
        <DialogDescription>{document.title} — le fichier enregistré reste indépendant du modèle source.</DialogDescription>
      </DialogHeader>
      {deliveries !== null ? <div className="space-y-5 py-4">
        <FileCheck2 size={36} style={{ color: C.green }} /><p role="status">{deliveries} destinataire{deliveries === 1 ? "" : "s"} a{deliveries === 1 ? "" : "ont"} reçu le document et une notification.</p>
        {mode === "create" && <p>Chaque tâche commence en attente d’acceptation. Le collaborateur pourra accepter ou demander des précisions.</p>}
        <PrimaryBtn icon={Check} onClick={finish}>Terminer</PrimaryBtn>
      </div> : <>
        <ol aria-label="Étapes de transmission" className="flex flex-wrap gap-3 border-y py-3 text-sm" style={{ borderColor: C.line }}>
          {["Vérifier le document", "Destinataires et travail", "Confirmer l’envoi"].map((label, i) => <li key={label} aria-current={step === i ? "step" : undefined} className={step === i ? "font-bold" : ""} style={{ color: step === i ? C.navy : C.inkSoft }}>{i + 1}. {label}</li>)}
        </ol>
        <Feedback msg={error} type="error" />
        {loading ? <p role="status">Préparation du document et des destinataires…</p> : !preview ? <GhostBtn onClick={() => setNonce(n => n + 1)}>Réessayer</GhostBtn> : <>
          {step === 0 && <div className="space-y-4">
            {preview.fallbackNote && (
              <div className="rounded-md border px-3.5 py-2.5 text-sm" style={{ borderColor: "#EAD9B8", background: "#FFFBF3", color: C.amber }} data-testid="dispatch-preview-fallback-note">
                {preview.fallbackNote}
              </div>
            )}
            {preview.url && <PdfPreview title="Fichier final à transmettre" url={preview.url} className="h-[52vh]" />}
            {preview.text !== undefined && <pre className="max-h-[52vh] overflow-auto whitespace-pre-wrap rounded-md border p-4 text-sm">{preview.text}</pre>}
            {preview.sheets?.map(sheet => <section key={sheet.name}><h3 className="mb-2 font-semibold">{sheet.name}</h3><div className="max-h-[40vh] overflow-auto border"><table className="w-full text-sm"><tbody>{sheet.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} className="border p-2">{cell}</td>)}</tr>)}</tbody></table></div></section>)}
            {!preview.url && preview.text === undefined && !preview.sheets && (
              <div className="rounded-md border p-4 text-sm" style={{ borderColor: C.line, background: "#F8FAFB", color: C.ink }}>
                <p className="font-semibold">{document.title}</p>
                {document.fileName && <p className="mt-1 text-xs" style={{ color: C.inkSoft }}>Fichier : {document.fileName}</p>}
              </div>
            )}
            <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} className="mt-0.5 h-4 w-4" data-testid="checkbox-dispatch-verified" />J’ai vérifié le document final avant de le transmettre.</label>
          </div>}
          {step === 1 && <div className="space-y-5">
            <fieldset><legend className="mb-2 font-semibold">Destinataires — {recipients.length}/20</legend>
              {!people.length && <p>Aucun collaborateur ne peut recevoir ce document.</p>}
              <div className="max-h-44 space-y-1 overflow-auto rounded-md border p-2">{people.map(p => <label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded p-2 hover:bg-slate-50"><input type="checkbox" checked={selected.includes(p.id)} disabled={!selected.includes(p.id) && selected.length >= 20} onChange={() => change(() => { setSelected(ids => ids.includes(p.id) ? ids.filter(id => id !== p.id) : [...ids, p.id]); setCaseId(""); setTaskId(""); if (mode === "link") setMode("create"); })} /><CollaboratorIdentity person={p} showStatus /></label>)}</div>
              {recipients.some(person => !person.isActive) && <p className="mt-2 rounded-md px-3 py-2 text-sm" style={{ color: C.amber, background: C.amberBg }}>Un compte suspendu recevra le document et la tâche, mais ne pourra les consulter qu’après sa réactivation.</p>}
            </fieldset>
            <Field label="Consignes au destinataire"><Textarea rows={3} maxLength={5000} value={instruction} onChange={e => change(() => setInstruction(e.target.value))} /></Field>
            <Field label="Travail associé"><Select value={mode} onChange={e => change(() => { setMode(e.target.value); setTaskId(""); })}><option value="create">Créer une tâche pour chaque destinataire</option>{selected.length === 1 && <option value="link">Associer une tâche existante</option>}<option value="none">Transmettre le document sans tâche</option></Select></Field>
            {selected.length === 1 && mode !== "none" && <Field label="Dossier associé"><Select value={caseId} onChange={e => change(() => { setCaseId(e.target.value); setTaskId(""); })}><option value="">Sans dossier</option>{availableCases.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</Select></Field>}
            {mode === "create" && <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><Field label="Titre de la tâche"><Input maxLength={300} value={taskTitle} onChange={e => change(() => setTaskTitle(e.target.value))} /></Field></div>
              <Field label="Priorité"><Select value={priority} onChange={e => change(() => setPriority(e.target.value as typeof priority))}><option value="low">Basse</option><option value="normal">Normale</option><option value="high">Haute</option><option value="urgent">Urgente</option></Select></Field>
              <Field label="Échéance"><Input type="date" value={dueAt} onChange={e => change(() => setDueAt(e.target.value))} /></Field>
            </div>}
            {mode === "link" && <Field label="Tâche existante"><Select value={taskId} onChange={e => change(() => setTaskId(e.target.value))}><option value="">Choisir une tâche…</option>{availableTasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</Select></Field>}
            {selected.length > 1 && mode === "create" && <p className="text-sm" style={{ color: C.inkSoft }}>Une tâche indépendante sera créée pour chacun des destinataires, sans dossier commun.</p>}
          </div>}
          {step === 2 && <section className="space-y-4 rounded-lg border p-4 text-sm">
            <h3 className="font-semibold">Le document vérifié sera envoyé à :</h3><ul className="space-y-1">{recipients.map(p => <li key={p.id}><CollaboratorIdentity person={p} showStatus /></li>)}</ul>
            <p>{mode === "create" ? `Tâche créée pour chaque destinataire : ${taskTitle}` : mode === "link" ? `Tâche associée : ${tasks.find(t => t.id === Number(taskId))?.title}` : "Aucune tâche créée."}</p>
            {instruction && <p className="whitespace-pre-wrap">{instruction}</p>}
            <p style={{ color: C.inkSoft }}>Le modèle source ne sera pas modifié. Chaque destinataire recevra sa propre attribution et une notification.</p>
          </section>}
          <div className="flex flex-wrap justify-between gap-3 border-t pt-4" style={{ borderColor: C.line }}>
            <GhostBtn disabled={dispatch.isPending} onClick={() => step ? setStep(s => s - 1) : onClose()}>{step ? "Retour" : "Fermer sans envoyer"}</GhostBtn>
            {step < 2 ? <PrimaryBtn disabled={step === 0 ? !checked : !canContinue} onClick={() => { setError(""); setStep(s => s + 1); }}>Continuer</PrimaryBtn> : <PrimaryBtn icon={Send} disabled={dispatch.isPending || !canContinue} onClick={send}>{dispatch.isPending ? "Transmission…" : "Confirmer et notifier"}</PrimaryBtn>}
          </div>
        </>}
      </>}
    </DialogContent>
  </Dialog>;
}
