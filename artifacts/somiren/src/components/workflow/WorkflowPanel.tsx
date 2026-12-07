import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getApiBase } from "@/lib/api";
import { useWorkspaceLocale } from "@/lib/workspace-locale";
import { C } from "@/lib/theme";
import { workflowActionLabel, workflowLabel, workflowState } from "@/lib/workflow";

type Event = { id: number; action: string; author: string; message: string; createdAt: string };
type Workflow = { status: string; actions: string[]; openTaskCount: number; history: Event[] };

async function workflowRequest(path: string, body?: object) {
  const response = await fetch(`${getApiBase()}${path}`, {
    credentials: "include",
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Erreur ${response.status}`);
  return data;
}

export default function WorkflowPanel({ scope = "workspace", kind, id, onChanged }: {
  scope?: "workspace" | "admin"; kind: "task" | "case"; id: number; onChanged?: () => void;
}) {
  const locale = useWorkspaceLocale();
  const w = scope === "admin" ? (fr: string, _en: string) => fr : locale.w;
  const client = useQueryClient();
  const path = `/${scope}/work-items/${kind}/${id}/workflow`;
  const query = useQuery<Workflow>({ queryKey: ["workflow", scope, kind, id], queryFn: () => workflowRequest(path), refetchInterval: 20_000 });
  const [action, setAction] = useState("");
  const [message, setMessage] = useState("");
  const [allHistory, setAllHistory] = useState(false);
  const [saved, setSaved] = useState(false);
  const mutation = useMutation({
    mutationFn: () => workflowRequest(path, { action, expectedStatus: query.data!.status, message }),
    onSuccess: () => {
      setAction(""); setMessage(""); setSaved(true);
      client.invalidateQueries({ queryKey: ["workflow"] });
      client.invalidateQueries({ queryKey: ["workflow-summary"] });
      client.invalidateQueries({ queryKey: ["workspace"] });
      client.invalidateQueries({ queryKey: ["admin"] });
      onChanged?.();
    },
    onError: () => { client.invalidateQueries({ queryKey: ["workflow", scope, kind, id] }); },
  });
  if (query.isLoading) return <p className="text-xs py-3">{w("Chargement du suivi…", "Loading workflow…")}</p>;
  if (query.isError || !query.data) return <p role="alert" className="text-sm text-red-700 py-3">
    {w("Suivi indisponible.", "Workflow unavailable.")} <button className="underline" onClick={() => query.refetch()}>{w("Réessayer", "Retry")}</button>
  </p>;
  const data = query.data;
  const needsMessage = ["clarify", "answer", "revise", "reopen"].includes(action);
  const history = allHistory ? data.history : data.history.slice(-4);
  return <section className="mt-4 border-t pt-4 space-y-3" style={{ borderColor: C.line }} aria-label={w("Suivi du travail", "Work tracking")} data-testid={`workflow-${kind}-${id}`}>
    <div className="flex flex-wrap gap-2 items-center">
      <span className="rounded-md px-3 py-1 text-xs font-semibold" style={{ background: C.bg, color: C.ink }}>{workflowLabel(data.status, w)}</span>
      {data.status === "submitted" && <span className="text-xs" style={{ color: C.inkSoft }}>{w("La Direction doit examiner le travail.", "Management will review the work.")}</span>}
    </div>
    {kind === "case" && data.status !== "completed" && <p className="text-xs" style={{ color: C.inkSoft }}>
      {data.openTaskCount
        ? w(`${data.openTaskCount} tâche(s) à faire valider avant de soumettre ce dossier.`, `${data.openTaskCount} task(s) must be validated before submitting this case.`)
        : w("Aucune tâche ouverte. Le dossier reste à soumettre séparément lorsque son traitement est terminé.", "No open tasks. Submit the case separately when its work is complete.")}
    </p>}
    {saved && <p role="status" className="text-xs" style={{ color: C.green }}>{w("Action enregistrée et destinataire notifié.", "Action recorded and recipient notified.")}</p>}
    {!action && <div className="flex flex-wrap gap-2">
      {data.actions.map((name, i) => <button key={name} type="button" onClick={() => { setAction(name); setSaved(false); mutation.reset(); }}
        className="min-h-10 rounded-md px-3 py-2 text-sm font-medium border"
        style={{ background: i === 0 ? C.copper : "white", color: i === 0 ? "white" : C.ink, borderColor: C.line }}
        data-testid={`workflow-${name}-${kind}-${id}`}>{workflowActionLabel(name, w)}</button>)}
    </div>}
    {action && <form className="space-y-3 rounded-md border p-3" style={{ borderColor: C.line }} onSubmit={event => { event.preventDefault(); mutation.mutate(); }}>
      <p className="text-sm font-semibold">{workflowActionLabel(action, w)}</p>
      {action === "answer" && <p className="text-xs">{w("La réponse remet l’élément à accepter; elle ne démarre pas le travail à la place du collaborateur.", "Replying returns the item to acceptance; it does not start work on the collaborator's behalf.")}</p>}
      {action === "submit" && <p className="text-xs">{w("Le travail sera transmis à la Direction pour validation. Les fichiers attendus doivent être envoyés séparément.", "Work will be submitted to Management for validation. Required files must be sent separately.")}</p>}
      <label className="block text-sm">
        {needsMessage ? w("Précisions ou consignes", "Question or instructions") : w("Compte rendu", "Work report")}
        <textarea required={needsMessage} maxLength={5000} rows={3} value={message} disabled={mutation.isPending}
          onChange={e => setMessage(e.target.value)} className="mt-1 w-full rounded border p-2 text-sm" style={{ borderColor: C.line }} />
      </label>
      {mutation.isError && <p role="alert" className="text-sm text-red-700">{mutation.error.message}</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={mutation.isPending || (needsMessage && !message.trim()) || !data.actions.includes(action)} className="min-h-10 rounded-md px-4 py-2 text-sm text-white disabled:opacity-50" style={{ background: C.copper }}>
          {mutation.isPending ? w("Enregistrement…", "Saving…") : w("Confirmer", "Confirm")}
        </button>
        <button type="button" disabled={mutation.isPending} onClick={() => { setAction(""); setMessage(""); }} className="px-3 text-sm">{w("Annuler", "Cancel")}</button>
      </div>
    </form>}
    {!!history.length && <div className="space-y-2">
      <h3 className="text-xs font-semibold">{w("Historique et échanges", "History and exchanges")}</h3>
      {history.map(event => <div key={event.id} className="border-l-2 pl-3 py-1 text-xs" style={{ borderColor: C.line }}>
        <p className="font-medium">{workflowActionLabel(event.action, w)} · {event.author}</p>
        <time style={{ color: C.inkSoft }}>{new Date(event.createdAt).toLocaleString(scope === "admin" ? "fr-FR" : locale.locale)}</time>
        {event.message && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{event.message}</p>}
      </div>)}
      {data.history.length > 4 && <button type="button" onClick={() => setAllHistory(!allHistory)} className="text-xs underline">{allHistory ? w("Réduire", "Show less") : w("Tout l’historique", "Show all history")}</button>}
    </div>}
  </section>;
}

export function WorkflowOverview({ scope = "workspace", onOpen }: { scope?: "workspace" | "admin"; onOpen: (state: string) => void }) {
  const locale = useWorkspaceLocale();
  const w = scope === "admin" ? (fr: string, _en: string) => fr : locale.w;
  const [selected, setSelected] = useState("");
  const query = useQuery<{ counts: Record<string, number>; items: { id: number; kind: string; title: string; status: string; due: string | null }[] }>({ queryKey: ["workflow-summary", scope], queryFn: () => workflowRequest(`/${scope}/workflow-summary`), refetchInterval: 20_000 });
  if (query.isError) return <p className="text-sm text-red-700">{w("Synthèse du travail indisponible.", "Work summary unavailable.")} <button className="underline" onClick={() => query.refetch()}>{w("Réessayer", "Retry")}</button></p>;
  const states = scope === "admin" ? ["clarification_requested", "submitted", "overdue", "in_progress"] : ["pending", "in_progress", "attention", "submitted"];
  const counts: Record<string, number> | null = query.data ? { ...query.data.counts, attention: query.data.items.filter(item => ["clarification_requested", "revision_required", "blocked"].includes(workflowState(item.status))).length } : null;
  return <section aria-label={w("Suivi des tâches et dossiers", "Tasks and cases overview")} className="space-y-3">
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
    {states.map(state => <button type="button" key={state} aria-pressed={selected === state} onClick={() => setSelected(selected === state ? "" : state)} className="rounded-lg border p-4 text-left bg-white" style={{ borderColor: selected === state ? C.copper : C.line }}>
      <p className="text-2xl font-semibold" style={{ color: C.ink }}>{counts?.[state] ?? "—"}</p>
      <p className="text-xs mt-1" style={{ color: C.inkSoft }}>{workflowLabel(state, w)}</p>
      <p className="text-[11px] mt-1" style={{ color: C.inkSoft }}>{w("Tâches et dossiers", "Tasks and cases")}</p>
    </button>)}</div>
    {selected && <div className="rounded-lg border bg-white p-4 space-y-2" style={{ borderColor: C.line }}>
      <h2 className="text-sm font-semibold">{workflowLabel(selected, w)}</h2>
      {query.data?.items.filter(item => selected === "overdue" ? item.status !== "completed" && item.due && new Date(item.due) < new Date() : selected === "attention" ? ["clarification_requested", "revision_required", "blocked"].includes(workflowState(item.status)) : workflowState(item.status) === selected).map(item =>
        <button key={`${item.kind}-${item.id}`} type="button" className="block w-full border-b py-2 text-left text-sm hover:underline"
          onClick={() => onOpen(scope === "admin" ? `/admin?view=${item.kind === "task" ? "tasks" : "cases"}&item=${item.id}` : `/espace-collaborateur/${item.kind === "task" ? "tasks" : "cases"}?item=${item.id}`)}>
          <span className="text-xs mr-2">{item.kind === "task" ? w("Tâche", "Task") : w("Dossier", "Case")}</span>{item.title}
        </button>)}
      {counts?.[selected] === 0 && <p className="text-sm">{w("Aucun élément dans cette catégorie.", "No items in this category.")}</p>}
    </div>}
  </section>;
}
