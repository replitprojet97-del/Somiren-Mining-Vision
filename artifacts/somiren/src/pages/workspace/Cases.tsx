import { useMemo, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { Search, Folder, FileText, ArrowLeft, Send, Upload } from "lucide-react";
import { format } from "date-fns";
import { C } from "@/lib/theme";
import { useCase, useCases } from "@/hooks/use-workspace";
import { useWorkspaceAuth } from "@/contexts/WorkspaceAuthContext";
import { useWorkspaceLocale } from "@/lib/workspace-locale";
import { Pill, priorityTone, Tabs, EmptyState } from "./components/UI";
import { DocOpenButton } from "./components/DocOpen";
import WorkflowPanel from "@/components/workflow/WorkflowPanel";
import { workflowLabel, workflowState, workflowStatuses } from "@/lib/workflow";
import { uploadPrivateFile } from "@/lib/private-media";
import { getApiBase } from "@/lib/api";
import { MAX_DOC_BYTES } from "@/types/media";

export default function Cases() {
  const { w, dateLocale, locale } = useWorkspaceLocale();
  const { data: cases, isLoading, isError, refetch } = useCases();
  const focusedId = new URLSearchParams(useSearch()).get("item");
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const tabDefs: [string, string][] = [["all", w("Tous", "All")], ...workflowStatuses.map(s => [s, workflowLabel(s, w)] as [string, string])];
  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase(locale);
    return (cases || []).filter((c: any) => (tab === "all" || workflowState(c.status) === tab) && (!q || [c.title, c.reference, c.summary].some(v => String(v || "").toLocaleLowerCase(locale).includes(q))));
  }, [cases, tab, search, locale]);
  if (focusedId) return <CaseDetail id={focusedId} onBack={() => setLocation("/espace-collaborateur/cases")} />;
  if (isLoading) return <p>{w("Chargement…", "Loading…")}</p>;
  return <div className="space-y-5">
    <div className="flex flex-col md:flex-row justify-between gap-4">
      <h1 className="text-xl font-semibold" style={{ color: C.ink }}>{w("Mes dossiers", "My cases")}</h1>
      <label className="relative">
        <Search size={16} className="absolute left-3 top-3 text-gray-400" />
        <input aria-label={w("Rechercher dans les dossiers", "Search cases")} value={search} onChange={e => setSearch(e.target.value)} placeholder={w("Rechercher…", "Search…")} className="pl-9 pr-4 py-2 text-sm border rounded-md" />
      </label>
    </div>
    {isError && <p role="alert" className="text-red-700">{w("Dossiers indisponibles.", "Cases unavailable.")} <button onClick={() => refetch()} className="underline">{w("Réessayer", "Retry")}</button></p>}
    <Tabs tabs={tabDefs.map(t => t[1])} active={tabDefs.find(t => t[0] === tab)![1]} setActive={label => setTab(tabDefs.find(t => t[1] === label)![0])} />
    <div className="rounded-lg border bg-white overflow-x-auto" style={{ borderColor: C.line }}>
      <table className="w-full text-left text-sm"><thead style={{ background: C.bg }}><tr>
        {[w("Dossier", "Case"), w("Échéance", "Due date"), w("Priorité", "Priority"), w("Statut", "Status")].map(label => <th key={label} className="p-4 font-medium">{label}</th>)}
      </tr></thead><tbody>
        {!filtered.length && !isError && <tr><td colSpan={4}><EmptyState icon={Folder} text={w("Aucun dossier trouvé.", "No cases found.")} /></td></tr>}
        {filtered.map((c: any) => <tr key={c.id} className="border-t" style={{ borderColor: C.line }}>
          <td className="p-4 min-w-48"><Link className="font-medium underline underline-offset-4 hover:opacity-75 text-left" style={{ color: C.green }} href={`/espace-collaborateur/cases?item=${c.id}`} aria-label={`${w("Ouvrir le dossier", "Open case")} : ${c.title}`} data-testid={`button-case-${c.id}`}>{c.title}</Link><p className="text-xs mt-1">{c.reference}</p></td>
          <td className="p-4 whitespace-nowrap">{c.dueDate ? format(new Date(c.dueDate), "dd MMM yyyy", { locale: dateLocale }) : "—"}</td>
          <td className="p-4"><Pill tone={priorityTone(c.priority)}>{priorityLabel(c.priority, w)}</Pill></td>
          <td className="p-4"><Pill tone={c.status === "completed" ? "basse" : "info"}>{workflowLabel(c.status, w)}</Pill></td>
        </tr>)}
      </tbody></table>
    </div>
  </div>;
}

function CaseDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const { w, dateLocale } = useWorkspaceLocale();
  const { profile } = useWorkspaceAuth();
  const { data, isLoading, isError, refetch } = useCase(id);
  const [readId, setReadId] = useState<number | null>(null);
  const [showSendForm, setShowSendForm] = useState(false);
  const [delivTitle, setDelivTitle] = useState("");
  const [delivContent, setDelivContent] = useState("");
  const [delivFile, setDelivFile] = useState<File | null>(null);
  const [delivBusy, setDelivBusy] = useState(false);
  const [delivError, setDelivError] = useState<string | null>(null);
  const [delivSuccess, setDelivSuccess] = useState<string | null>(null);
  const perms = profile?.permissions ?? [];
  const canSubmitDeliverable = perms.includes("MANAGE_ASSIGNED_CASES") && perms.includes("SUBMIT_DOCUMENTS");
  const canUploadFile = perms.includes("UPLOAD_DOCUMENTS");
  const box = "bg-white rounded-lg border p-5";
  const back = <button type="button" onClick={onBack} className="flex items-center gap-2 text-sm underline"><ArrowLeft size={15} />{w("Mes dossiers", "My cases")}</button>;
  if (isLoading) return <div>{back}<p>{w("Chargement…", "Loading…")}</p></div>;
  if (isError || !data?.case) return <div>{back}<p role="alert">{w("Dossier indisponible.", "Case unavailable.")} <button className="underline" onClick={() => refetch()}>{w("Réessayer", "Retry")}</button></p></div>;
  const c = data.case;
  const tasks: any[] = data.tasks || [];
  const docs: any[] = data.documents || [];
  const date = (value: string | null) => value ? format(new Date(value), "dd MMM yyyy", { locale: dateLocale }) : "—";

  const handleSendDeliverable = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!delivTitle.trim()) {
      setDelivError(w("Indiquez un titre pour le dossier traité.", "Enter a title for the processed case deliverable."));
      return;
    }
    if (!delivContent.trim() && !delivFile) {
      setDelivError(w("Rédigez un compte rendu ou joignez un fichier traité.", "Write a summary or attach a processed file."));
      return;
    }
    setDelivBusy(true);
    setDelivError(null);
    setDelivSuccess(null);
    try {
      let assetId: string | undefined;
      if (delivFile) {
        assetId = await uploadPrivateFile(delivFile, "document", delivFile.name);
      }
      const res = await fetch(`${getApiBase()}/workspace/cases/${c.id}/documents`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: delivTitle.trim(),
          ...(delivContent.trim() ? { content: delivContent.trim() } : {}),
          ...(assetId ? { assetId } : {}),
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || w("Impossible de transmettre le dossier traité.", "Unable to send the processed case."));
      setDelivTitle("");
      setDelivContent("");
      setDelivFile(null);
      setShowSendForm(false);
      setDelivSuccess(w("Le livrable du dossier traité a été envoyé à la Direction et la Direction a été notifiée.", "The processed case deliverable has been sent to Management and Management has been notified."));
      await refetch();
    } catch (err: any) {
      setDelivError(err?.message || w("Échec de l’envoi du dossier traité.", "Failed to send the processed case."));
    } finally {
      setDelivBusy(false);
    }
  };

  return <div className="space-y-5">{back}
    <div className={box} style={{ borderColor: C.line }}>
      <div className="flex flex-wrap justify-between gap-3"><div className="min-w-0 flex-1"><h1 className="text-xl font-semibold break-words">{c.title}</h1><p className="text-xs mt-1">{c.reference}</p></div>
        <Pill tone={priorityTone(c.priority)}>{priorityLabel(c.priority, w)}</Pill></div>
      <dl className="grid sm:grid-cols-3 gap-4 mt-4 text-sm">
        <div><dt>{w("Échéance", "Due date")}</dt><dd>{date(c.dueDate)}</dd></div>
        <div><dt>{w("Avancement validé", "Validated progress")}</dt><dd>{c.progress}%</dd></div>
        <div><dt>{w("Mis à jour", "Updated")}</dt><dd>{date(c.updatedAt)}</dd></div>
      </dl>
      <WorkflowPanel kind="case" id={Number(id)} />
    </div>
    {[[w("Résumé", "Summary"), c.summary], [w("Description", "Description"), c.description], [w("Instructions", "Instructions"), c.instructions], [w("Notes", "Notes"), c.notes]].filter(x => x[1]).map(([title, text]) =>
      <section key={title} className={box} style={{ borderColor: C.line }}><h2 className="text-sm font-semibold mb-2">{title}</h2><p className="text-sm whitespace-pre-wrap break-words">{text}</p></section>)}
    <section className={box} style={{ borderColor: C.line }}>
      <h2 className="text-sm font-semibold">{w("Tâches", "Tasks")} ({tasks.length})</h2>
      {!tasks.length && <EmptyState icon={Folder} text={w("Aucune tâche associée.", "No associated tasks.")} />}
      {tasks.map(task => <div key={task.id} className="py-4 border-b last:border-b-0" style={{ borderColor: C.line }}>
        <Link href={`/espace-collaborateur/tasks?item=${task.id}`} className="text-sm font-semibold hover:underline break-words">{task.title}</Link>
        <p className="text-xs mt-1">{date(task.dueAt)}</p>
        {task.description && <p className="text-sm whitespace-pre-wrap break-words mt-1">{task.description}</p>}
        {task.comment && <p className="text-sm whitespace-pre-wrap break-words mt-1">{task.comment}</p>}
        <WorkflowPanel kind="task" id={task.id} />
      </div>)}
    </section>
    <section className={box} style={{ borderColor: C.line }}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <h2 className="text-sm font-semibold">{w("Documents & livrables du dossier", "Case documents & deliverables")} ({docs.length})</h2>
        {canSubmitDeliverable && (
          <button
            type="button"
            onClick={() => { setShowSendForm(v => !v); setDelivError(null); setDelivSuccess(null); }}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-white"
            style={{ background: C.navy }}
            data-testid="button-open-case-deliverable"
          >
            <Send size={13} aria-hidden="true" />
            {showSendForm ? w("Fermer le formulaire", "Close form") : w("Envoyer un dossier traité à la Direction", "Send processed case to Management")}
          </button>
        )}
      </div>
      {delivSuccess && (
        <p role="status" className="mb-3 rounded-md p-3 text-xs font-medium" style={{ background: C.greenBg, color: C.green }} data-testid="status-case-deliverable-sent">
          {delivSuccess}
        </p>
      )}
      {showSendForm && (
        <form onSubmit={handleSendDeliverable} className="mb-4 rounded-md p-4 space-y-3" style={{ background: C.bg, border: `1px solid ${C.line}` }} data-testid="form-case-deliverable">
          <p className="text-xs" style={{ color: C.inkSoft }}>
            {w("Transmettez votre synthèse écrite et/ou un fichier complété directement sur ce dossier. La Direction sera notifiée immédiatement.", "Send your written summary and/or completed file directly on this case. Management will be notified immediately.")}
          </p>
          <label className="block text-xs font-medium" style={{ color: C.ink }}>
            {w("Titre du livrable *", "Deliverable title *")}
            <input
              type="text"
              required
              maxLength={300}
              disabled={delivBusy}
              value={delivTitle}
              onChange={e => setDelivTitle(e.target.value)}
              placeholder={w("Ex : Dossier traité — Synthèse et pièces finales", "E.g. Processed case — Final summary & attachments")}
              className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm"
              style={{ borderColor: C.line }}
              data-testid="input-case-deliverable-title"
            />
          </label>
          <label className="block text-xs font-medium" style={{ color: C.ink }}>
            {w("Compte rendu / contenu traité", "Written report / processed content")}
            <textarea
              rows={4}
              maxLength={10000}
              disabled={delivBusy}
              value={delivContent}
              onChange={e => setDelivContent(e.target.value)}
              placeholder={w("Résumez les actions réalisées, conclusions ou points à valider par la Direction…", "Summarize completed actions, findings, or items for Management validation…")}
              className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm"
              style={{ borderColor: C.line }}
              data-testid="input-case-deliverable-content"
            />
          </label>
          {canUploadFile && (
            <label className="block text-xs font-medium" style={{ color: C.ink }}>
              <span className="inline-flex items-center gap-1.5"><Upload size={13} aria-hidden="true" /> {w("Fichier traité (facultatif, 20 Mo max)", "Processed file (optional, 20 MB max)")}</span>
              <input
                type="file"
                disabled={delivBusy}
                className="mt-1 block w-full text-xs"
                data-testid="input-case-deliverable-file"
                onChange={e => {
                  const f = e.target.files?.[0] ?? null;
                  setDelivError(null);
                  if (f && (f.size === 0 || f.size > MAX_DOC_BYTES)) {
                    setDelivFile(null);
                    e.target.value = "";
                    setDelivError(w("Choisissez un fichier non vide de 20 Mo maximum.", "Choose a non-empty file up to 20 MB."));
                    return;
                  }
                  setDelivFile(f);
                }}
              />
            </label>
          )}
          {delivError && <p role="alert" className="text-xs font-medium" style={{ color: C.red }}>{delivError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={delivBusy} onClick={() => setShowSendForm(false)} className="px-3 py-1.5 text-xs font-medium rounded-md border bg-white" style={{ borderColor: C.line, color: C.ink }}>
              {w("Annuler", "Cancel")}
            </button>
            <button type="submit" disabled={delivBusy} className="inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50" style={{ background: C.copper }} data-testid="button-submit-case-deliverable">
              <Send size={13} aria-hidden="true" />
              {delivBusy ? w("Envoi en cours…", "Sending…") : w("Transmettre à la Direction", "Send to Management")}
            </button>
          </div>
        </form>
      )}
      {!docs.length && <EmptyState icon={FileText} text={w("Aucun document autorisé.", "No authorized documents.")} />}
      {docs.map((doc, index) => <div key={`${doc.id}-${doc.assignmentId ?? index}`} className="py-3 border-b last:border-b-0" style={{ borderColor: C.line }}>
        <div className="flex flex-wrap justify-between items-center gap-2"><div className="min-w-0 flex-1"><p className="text-sm font-medium break-words">{doc.title}</p><p className="text-xs">{[doc.category, doc.confidentiality, doc.fileName].filter(Boolean).join(" · ")}</p></div>
          <div className="flex gap-4 shrink-0">{doc.manualContent && <button className="text-xs underline" onClick={() => setReadId(readId === index ? null : index)}>{readId === index ? w("Masquer", "Hide") : w("Lire", "Read")}</button>}<DocOpenButton doc={doc} compact /></div>
        </div>
        {readId === index && <p className="mt-3 p-3 text-sm whitespace-pre-wrap break-words rounded" style={{ background: C.bg }}>{doc.manualContent}</p>}
      </div>)}
    </section>
  </div>;
}

function priorityLabel(value: string, w: (fr: string, en: string) => string) {
  const labels: Record<string, [string, string]> = { urgent: ["Urgente", "Urgent"], high: ["Haute", "High"], normal: ["Normale", "Normal"], low: ["Basse", "Low"] };
  return labels[value] ? w(...labels[value]) : value;
}
