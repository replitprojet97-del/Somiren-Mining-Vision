import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatchAdminDocument } from "@workspace/api-client-react";
import { Check, Eye, FileCheck2, FileText, Send } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { getApiBase } from "@/lib/api";
import { C, Feedback, Field, GhostBtn, Input, PrimaryBtn, Select, Textarea, CollaboratorIdentity } from "./shared";
import { useAdminApi } from "./api";
import { isDocxDocument } from "./word/LibraryWordActions";
import PdfPreview from "@/components/documents/PdfPreview";

export type DispatchDocument = {
  id: number; title: string; assetId: string | null; contentType?: string | null;
  fileName?: string | null; manualContent?: string | null; caseId?: number | null; taskId?: number | null;
};
type Person = { id: number; fullName: string; email: string; role: string; isActive: boolean };
type Work = { id: number; title: string; assigneeId: number; caseId?: number | null; status: string };
type Preview = { docId: number; url?: string; text?: string; sheets?: Array<{ name: string; rows: string[][] }>; note?: string };

const failure = (error: unknown) => {
  const e = error as { error?: string; message?: string };
  return e?.error || e?.message || "La préparation a échoué. Réessayez.";
};

function formatTag(doc: DispatchDocument): string {
  const name = (doc.fileName || "").toLowerCase();
  if (isDocxDocument(doc) || name.endsWith(".docx")) return "DOCX (Word)";
  if (name.endsWith(".pdf") || doc.contentType?.includes("pdf")) return "PDF";
  if (name.endsWith(".xlsx") || doc.contentType?.includes("spreadsheet")) return "XLSX (Excel)";
  return doc.manualContent ? "Texte" : "Document";
}

export default function DocumentDispatchDialog({
  document: singleDocument,
  documents: batchDocuments,
  onClose,
  onSent,
}: {
  document?: DispatchDocument;
  documents?: DispatchDocument[];
  onClose: () => void;
  onSent: (message: string) => void;
}) {
  const docs = useMemo(
    () => (batchDocuments && batchDocuments.length > 0 ? batchDocuments : singleDocument ? [singleDocument] : []),
    [batchDocuments, singleDocument],
  );
  const isBatch = docs.length > 1;
  const primaryDoc = docs[0];

  const api = useAdminApi();
  const dispatch = useDispatchAdminDocument();
  const batchRequestIds = useRef<Record<number, string>>({});
  const [step, setStep] = useState(0);
  const [checked, setChecked] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewBusyId, setPreviewBusyId] = useState<number | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [cases, setCases] = useState<Work[]>([]);
  const [tasks, setTasks] = useState<Work[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [instruction, setInstruction] = useState("");
  const [mode, setMode] = useState("create");
  const [taskTitle, setTaskTitle] = useState(
    isBatch ? `Lot de ${docs.length} documents` : (primaryDoc?.title || "Document à traiter"),
  );
  const [caseId, setCaseId] = useState("");
  const [taskId, setTaskId] = useState("");
  const [priority, setPriority] = useState<"normal" | "low" | "high" | "urgent">("normal");
  const [dueAt, setDueAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [sendProgress, setSendProgress] = useState("");
  const [error, setError] = useState("");
  const [deliveries, setDeliveries] = useState<number | null>(null);
  const previewUrlRef = useRef<string>("");

  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setChecked(false);
    (async () => {
      try {
        const [p, c, t] = await Promise.all([api.get("/admin/collaborators"), api.get("/admin/cases"), api.get("/admin/tasks")]);
        if (!active) return;
        const loadedPeople: Person[] = p.collaborators.filter((person: Person) => person.role !== "ADMIN");
        const loadedCases: Work[] = c.cases.map((item: Work | { case: Work }) => "case" in item ? item.case : item);
        const loadedTasks: Work[] = t.tasks.map((item: Work | { task: Work }) => "task" in item ? item.task : item);
        setPeople(loadedPeople);
        setCases(loadedCases);
        setTasks(loadedTasks);
        const prelinkedTaskId = docs.find(d => d.taskId)?.taskId;
        if (prelinkedTaskId) {
          const linked = loadedTasks.find(item => item.id === prelinkedTaskId);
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
    return () => {
      active = false;
      if (previewUrlRef.current) { URL.revokeObjectURL(previewUrlRef.current); previewUrlRef.current = ""; }
    };
  }, [api, docs]);

  const loadOptionalPreview = async (doc: DispatchDocument, convertToPdf: boolean) => {
    setPreviewBusyId(doc.id);
    setError("");
    if (previewUrlRef.current) { URL.revokeObjectURL(previewUrlRef.current); previewUrlRef.current = ""; }
    try {
      if (!doc.assetId && doc.manualContent) {
        setPreview({ docId: doc.id, text: doc.manualContent });
        return;
      }
      const endpoint = `/admin/document-management/documents/${doc.id}/${convertToPdf ? "pdf" : "preview"}`;
      const res = await fetch(`${getApiBase()}${endpoint}`, { credentials: "include" });
      if (!res.ok) {
        const msg = (await res.json().catch(() => null))?.error || `Aperçu indisponible (HTTP ${res.status}).`;
        setPreview({
          docId: doc.id,
          note: convertToPdf
            ? `${msg} Vous pouvez tout de même envoyer le fichier original sans conversion PDF.`
            : `${msg} Le fichier original reste intact et prêt à être envoyé.`,
        });
        return;
      }
      if (res.headers.get("content-type")?.includes("application/json")) {
        const data = await res.json();
        setPreview({ docId: doc.id, ...data });
      } else {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        previewUrlRef.current = url;
        setPreview({ docId: doc.id, url });
      }
    } catch (e) {
      setPreview({
        docId: doc.id,
        note: `${failure(e)} Le fichier original reste intact et prêt à être envoyé.`,
      });
    } finally {
      setPreviewBusyId(null);
    }
  };

  const recipients = people.filter(p => selected.includes(p.id));
  const availableCases = cases.filter(c => selected.length === 1 && c.assigneeId === selected[0] && !["submitted", "completed"].includes(c.status));
  const availableTasks = tasks.filter(t => selected.length === 1 && t.assigneeId === selected[0] && (!caseId || t.caseId === Number(caseId)));
  const canContinue = docs.length > 0 && recipients.length > 0 && recipients.length <= 20 && (mode !== "create" || !!taskTitle.trim()) && (mode !== "link" || !!taskId);
  const change = (action: () => void) => { batchRequestIds.current = {}; setError(""); action(); };

  const send = async () => {
    if (!checked || !canContinue || sending || deliveries !== null) return;
    setSending(true);
    setError("");
    try {
      const createdTaskByCollaborator = new Map<number, number>();
      let totalRecipientCount = 0;

      for (let i = 0; i < docs.length; i++) {
        const doc = docs[i];
        setSendProgress(isBatch ? `${i + 1}/${docs.length}` : "");
        if (!batchRequestIds.current[doc.id]) {
          batchRequestIds.current[doc.id] = crypto.randomUUID();
        }
        const shouldCreateTaskNow = mode === "create" && i === 0;
        const receipt = await dispatch.mutateAsync({
          id: doc.id,
          data: {
            requestId: batchRequestIds.current[doc.id],
            expectedAssetId: doc.assetId,
            instruction,
            recipients: recipients.map(p => ({
              collaboratorId: p.id,
              caseId: recipients.length === 1 && caseId ? Number(caseId) : null,
              taskId: mode === "link"
                ? Number(taskId)
                : (mode === "create" && i > 0 ? (createdTaskByCollaborator.get(p.id) ?? null) : null),
            })),
            ...(shouldCreateTaskNow ? {
              newTask: {
                title: taskTitle.trim(),
                description: instruction,
                priority,
                dueAt: dueAt ? new Date(`${dueAt}T17:00:00`).toISOString() : null,
              },
            } : {}),
          },
        });
        if (shouldCreateTaskNow) {
          for (const d of receipt.deliveries) {
            if (d.taskId) createdTaskByCollaborator.set(d.collaboratorId, d.taskId);
          }
        }
        totalRecipientCount = receipt.deliveries.length;
      }
      setDeliveries(totalRecipientCount);
    } catch (e) {
      setError(failure(e));
    } finally {
      setSendProgress("");
      setSending(false);
    }
  };

  const finish = () => onSent(
    `${docs.length} document${docs.length > 1 ? "s" : ""} envoyé${docs.length > 1 ? "s" : ""} à ${deliveries} destinataire${deliveries === 1 ? "" : "s"}. ${mode === "create" ? "Une tâche unique a été créée et attend leur acceptation." : mode === "link" ? "Tous les documents ont été associés à la tâche." : "Transmission sans tâche effectuée."}`,
  );

  if (!primaryDoc) return null;

  return <Dialog open onOpenChange={open => { if (!open && !sending) deliveries !== null ? finish() : onClose(); }}>
    <DialogContent className="adm-root max-h-[92dvh] w-[calc(100%-1rem)] max-w-4xl overflow-y-auto bg-white p-4 sm:p-6" onInteractOutside={e => { if (sending) e.preventDefault(); }}>
      <DialogHeader>
        <DialogTitle>
          {deliveries !== null
            ? "Transmission effectuée"
            : isBatch
              ? `Préparer la transmission en lot (${docs.length} documents)`
              : "Préparer la transmission"}
        </DialogTitle>
        <DialogDescription>
          {isBatch
            ? `${docs.length} documents sélectionnés — envoyés dans leur format d’origine (conversion PDF facultative).`
            : `${primaryDoc.title} — envoyé dans son format d’origine (conversion PDF facultative).`}
        </DialogDescription>
      </DialogHeader>
      {deliveries !== null ? <div className="space-y-5 py-4">
        <FileCheck2 size={36} style={{ color: C.green }} />
        <p role="status">
          {docs.length} document{docs.length > 1 ? "s" : ""} transmis à {deliveries} destinataire{deliveries === 1 ? "" : "s"} avec notification.
        </p>
        {mode === "create" && <p>Une tâche unique regroupe {isBatch ? `les ${docs.length} documents` : "le document"} et attend l’acceptation du collaborateur.</p>}
        <PrimaryBtn icon={Check} onClick={finish}>Terminer</PrimaryBtn>
      </div> : <>
        <ol aria-label="Étapes de transmission" className="flex flex-wrap gap-3 border-y py-3 text-sm" style={{ borderColor: C.line }}>
          {[isBatch ? "Vérifier les documents" : "Vérifier le document", "Destinataires et travail", "Confirmer l’envoi"].map((label, i) => (
            <li key={label} aria-current={step === i ? "step" : undefined} className={step === i ? "font-bold" : ""} style={{ color: step === i ? C.navy : C.inkSoft }}>
              {i + 1}. {label}
            </li>
          ))}
        </ol>
        <Feedback msg={error} type="error" />
        {loading ? <p role="status">Chargement des destinataires et des tâches…</p> : <>
          {step === 0 && <div className="space-y-4">
            <div className="rounded-md border px-3.5 py-2.5 text-sm" style={{ borderColor: C.line, background: "#F4F8FB", color: C.navy }} data-testid="dispatch-no-pdf-required-note">
              Les fichiers sont envoyés directement dans leur format d’origine (Word, PDF, Excel) sans conversion PDF obligatoire. L’aperçu et la conversion PDF restent optionnels ci-dessous.
            </div>
            <div className="divide-y rounded-md border" style={{ borderColor: C.line }} data-testid="dispatch-documents-list">
              {docs.map(doc => (
                <div key={doc.id} className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <FileText size={16} className="mt-0.5 shrink-0" style={{ color: C.navy }} aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold break-words" style={{ color: C.ink }}>{doc.title}</p>
                      <p className="text-xs" style={{ color: C.inkSoft }}>
                        {formatTag(doc)}{doc.fileName ? ` · ${doc.fileName}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    <GhostBtn
                      icon={Eye}
                      disabled={previewBusyId === doc.id}
                      onClick={() => void loadOptionalPreview(doc, false)}
                    >
                      {previewBusyId === doc.id ? "Chargement…" : "Aperçu (optionnel)"}
                    </GhostBtn>
                    {isDocxDocument(doc) && (
                      <GhostBtn
                        disabled={previewBusyId === doc.id}
                        onClick={() => void loadOptionalPreview(doc, true)}
                      >
                        Convertir en PDF (optionnel)
                      </GhostBtn>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {preview && (
              <div className="space-y-2 rounded-md border p-3" style={{ borderColor: C.line, background: "#FAFBFC" }}>
                {preview.note && <p className="text-sm" style={{ color: C.amber }}>{preview.note}</p>}
                {preview.url && <PdfPreview title="Aperçu PDF optionnel" url={preview.url} className="h-[44vh]" />}
                {preview.text !== undefined && <pre className="max-h-[40vh] overflow-auto whitespace-pre-wrap rounded border bg-white p-3 text-sm">{preview.text}</pre>}
                {preview.sheets?.map(sheet => (
                  <section key={sheet.name}>
                    <h3 className="mb-1.5 font-semibold text-sm">{sheet.name}</h3>
                    <div className="max-h-[36vh] overflow-auto border bg-white">
                      <table className="w-full text-sm"><tbody>{sheet.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} className="border p-2">{cell}</td>)}</tr>)}</tbody></table>
                    </div>
                  </section>
                ))}
              </div>
            )}
            <label className="flex items-start gap-3 text-sm cursor-pointer">
              <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} className="mt-0.5 h-4 w-4" data-testid="checkbox-dispatch-verified" />
              {isBatch
                ? `J’ai vérifié les ${docs.length} documents à transmettre dans leur format d’origine.`
                : "J’ai vérifié le document à transmettre dans son format d’origine."}
            </label>
          </div>}
          {step === 1 && <div className="space-y-5">
            <fieldset><legend className="mb-2 font-semibold">Destinataires — {recipients.length}/20</legend>
              {!people.length && <p>Aucun collaborateur ne peut recevoir ces documents.</p>}
              <div className="max-h-44 space-y-1 overflow-auto rounded-md border p-2">
                {people.map(p => (
                  <label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded p-2 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={selected.includes(p.id)}
                      disabled={!selected.includes(p.id) && selected.length >= 20}
                      onChange={() => change(() => {
                        setSelected(ids => ids.includes(p.id) ? ids.filter(id => id !== p.id) : [...ids, p.id]);
                        setCaseId(""); setTaskId("");
                        if (mode === "link") setMode("create");
                      })}
                    />
                    <CollaboratorIdentity person={p} showStatus />
                  </label>
                ))}
              </div>
              {recipients.some(person => !person.isActive) && <p className="mt-2 rounded-md px-3 py-2 text-sm" style={{ color: C.amber, background: C.amberBg }}>Un compte suspendu recevra les documents et la tâche, mais ne pourra les consulter qu’après sa réactivation.</p>}
            </fieldset>
            <Field label="Consignes au destinataire"><Textarea rows={3} maxLength={5000} value={instruction} onChange={e => change(() => setInstruction(e.target.value))} /></Field>
            <Field label="Travail associé">
              <Select value={mode} onChange={e => change(() => { setMode(e.target.value); setTaskId(""); })} data-testid="select-dispatch-mode">
                <option value="create">{isBatch ? "Créer une tâche unique regroupant tout le lot" : "Créer une tâche pour chaque destinataire"}</option>
                {selected.length === 1 && <option value="link">{isBatch ? "Associer tout le lot à une tâche existante" : "Associer une tâche existante"}</option>}
                <option value="none">{isBatch ? "Transmettre les documents sans tâche" : "Transmettre le document sans tâche"}</option>
              </Select>
            </Field>
            {selected.length === 1 && mode !== "none" && (
              <Field label="Dossier associé">
                <Select value={caseId} onChange={e => change(() => { setCaseId(e.target.value); setTaskId(""); })}>
                  <option value="">Sans dossier</option>
                  {availableCases.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
                </Select>
              </Field>
            )}
            {mode === "create" && <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><Field label="Titre de la tâche"><Input maxLength={300} value={taskTitle} onChange={e => change(() => setTaskTitle(e.target.value))} /></Field></div>
              <Field label="Priorité"><Select value={priority} onChange={e => change(() => setPriority(e.target.value as typeof priority))}><option value="low">Basse</option><option value="normal">Normale</option><option value="high">Haute</option><option value="urgent">Urgente</option></Select></Field>
              <Field label="Échéance"><Input type="date" value={dueAt} onChange={e => change(() => setDueAt(e.target.value))} /></Field>
            </div>}
            {mode === "link" && (
              <Field label="Tâche existante">
                <Select value={taskId} onChange={e => change(() => setTaskId(e.target.value))} data-testid="select-dispatch-existing-task">
                  <option value="">Choisir une tâche…</option>
                  {availableTasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
                </Select>
              </Field>
            )}
            {selected.length > 1 && mode === "create" && <p className="text-sm" style={{ color: C.inkSoft }}>Une tâche indépendante regroupant les documents sera créée pour chacun des destinataires.</p>}
          </div>}
          {step === 2 && <section className="space-y-4 rounded-lg border p-4 text-sm">
            <div>
              <h3 className="font-semibold mb-1.5">{isBatch ? `Documents du lot (${docs.length}) :` : "Document à envoyer :"}</h3>
              <ul className="list-disc pl-5 space-y-1">
                {docs.map(d => <li key={d.id}>{d.title} <span style={{ color: C.inkSoft }}>({formatTag(d)})</span></li>)}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold mb-1.5">Destinataire(s) :</h3>
              <ul className="space-y-1">{recipients.map(p => <li key={p.id}><CollaboratorIdentity person={p} showStatus /></li>)}</ul>
            </div>
            <p>{mode === "create" ? `Tâche unique créée : ${taskTitle}` : mode === "link" ? `Tâche associée : ${tasks.find(t => t.id === Number(taskId))?.title}` : "Aucune tâche créée."}</p>
            {instruction && <p className="whitespace-pre-wrap">{instruction}</p>}
            <p style={{ color: C.inkSoft }}>Les fichiers sont transmis dans leur format d’origine sans conversion PDF obligatoire.</p>
          </section>}
          <div className="flex flex-wrap justify-between gap-3 border-t pt-4" style={{ borderColor: C.line }}>
            <GhostBtn disabled={sending} onClick={() => step ? setStep(s => s - 1) : onClose()}>{step ? "Retour" : "Fermer sans envoyer"}</GhostBtn>
            {step < 2
              ? <PrimaryBtn disabled={step === 0 ? !checked : !canContinue} onClick={() => { setError(""); setStep(s => s + 1); }}>Continuer</PrimaryBtn>
              : <PrimaryBtn icon={Send} disabled={sending || !canContinue} onClick={send}>{sending ? `Transmission ${sendProgress}…` : "Confirmer et notifier"}</PrimaryBtn>}
          </div>
        </>}
      </>}
    </DialogContent>
  </Dialog>;
}
