import { useMemo, useState } from "react";
import { CheckSquare, Search } from "lucide-react";
import { C } from "@/lib/theme";
import { Pill, priorityTone, Tabs, EmptyState } from "./components/UI";
import { useTasks } from "@/hooks/use-workspace";
import { format } from "date-fns";
import { useWorkspaceLocale } from "@/lib/workspace-locale";
import { Link, useSearch } from "wouter";
import WorkflowPanel from "@/components/workflow/WorkflowPanel";
import { workflowLabel, workflowState, workflowStatuses } from "@/lib/workflow";

type W = (french: string, english: string) => string;

export default function Tasks() {
  const { w, locale } = useWorkspaceLocale();
  const focusedId = new URLSearchParams(useSearch()).get("item");
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("all");
  const { data: tasks, isLoading, isError, refetch } = useTasks();

  const tabDefs: [string, string][] = [["all", w("Toutes", "All")], ...workflowStatuses.map(s => [s, workflowLabel(s, w)] as [string, string])];
  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase(locale);
    return (tasks || []).filter((t: any) => focusedId ? String(t.id) === focusedId : (tab === "all" || workflowState(t.status) === tab) && (priority === "all" || t.priority === priority) && (!q || [t.title, t.description, t.comment, t.caseTitle].some(v => String(v || "").toLocaleLowerCase(locale).includes(q))));
  }, [tasks, tab, priority, search, locale, focusedId]);

  if (isLoading) return <div className="p-8 flex justify-center">{w("Chargement...", "Loading...")}</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h1 className="text-xl font-semibold" style={{ color: C.ink }}>{w("Mes tâches", "My tasks")}</h1>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
          <select value={priority} onChange={e => setPriority(e.target.value)} aria-label={w("Priorité", "Priority")} className="py-2 px-2 text-sm rounded-md" style={{ border: `1px solid ${C.line}`, background: "white" }}>
            <option value="all">{w("Toutes priorités", "All priorities")}</option>
            {["urgent", "high", "normal", "low"].map(p => <option key={p} value={p}>{priorityLabel(p, w)}</option>)}
          </select>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder={w("Rechercher...", "Search...")} aria-label={w("Rechercher dans les tâches", "Search tasks")} className="pl-9 pr-4 py-2 text-sm rounded-md w-full md:w-64" style={{ border: `1px solid ${C.line}`, background: "white" }} />
          </div>
        </div>
      </div>
      {isError && <p className="text-sm text-red-600" role="alert">{w("Impossible de charger les tâches.", "Unable to load tasks.")} <button className="underline" onClick={() => refetch()}>{w("Réessayer", "Try again")}</button></p>}
      {focusedId && <Link href="/espace-collaborateur/tasks" className="text-sm underline">{w("Voir toutes mes tâches", "View all my tasks")}</Link>}
      <Tabs tabs={tabDefs.map(t => t[1])} active={tabDefs.find(t => t[0] === tab)![1]} setActive={label => setTab(tabDefs.find(t => t[1] === label)![0])} />
      {!isError && (!filtered.length ? <EmptyState icon={CheckSquare} text={w("Aucune tâche trouvée.", "No tasks found.")} /> : (
        <div className="space-y-3">{filtered.map((t: any) => <TaskCard key={t.id} t={t} />)}</div>
      ))}
    </div>
  );
}

function TaskCard({ t }: { t: any }) {
  const { w, dateLocale } = useWorkspaceLocale();
  const [expanded, setExpanded] = useState(false);
  const desc = String(t.description || "");
  const isLongDesc = desc.length > 220 || desc.split("\n").length > 3;
  return (
    <div className="bg-white rounded-lg p-5 overflow-hidden" style={{ border: `1px solid ${C.line}`, opacity: t.status === "completed" ? 0.85 : 1 }} data-testid={`card-task-${t.id}`}>
      <div className="flex flex-wrap justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium break-words" style={{ color: C.ink }}>{t.title}</p>
          {desc && (
            <div className="mt-1">
              <p className={`text-sm whitespace-pre-wrap break-words ${isLongDesc && !expanded ? "line-clamp-3" : ""}`} style={{ color: C.inkSoft }}>
                {desc}
              </p>
              {isLongDesc && (
                <button
                  type="button"
                  onClick={() => setExpanded(v => !v)}
                  className="mt-1 text-xs font-medium underline"
                  style={{ color: C.copper }}
                  data-testid={`button-toggle-task-desc-${t.id}`}
                >
                  {expanded ? w("Réduire les consignes", "Show less") : w("Afficher toutes les consignes", "Show all instructions")}
                </button>
              )}
            </div>
          )}
          <p className="text-[12.5px] mt-2 break-words" style={{ color: C.inkSoft }}>
            {w("Échéance", "Due")} : {t.dueAt ? format(new Date(t.dueAt), "dd MMM yyyy", { locale: dateLocale }) : "—"}
            {t.caseId && <> · <Link className="underline" href={`/espace-collaborateur/cases?item=${t.caseId}`}>{w("Dossier", "Case")} : {t.caseTitle || `#${t.caseId}`}</Link></>}
          </p>
        </div>
        <div className="flex items-start gap-2 shrink-0"><Pill tone={priorityTone(t.priority)}>{priorityLabel(t.priority, w)}</Pill></div>
      </div>
      <WorkflowPanel kind="task" id={t.id} />
      {t.comment && <div className="mt-3 p-3 rounded-md overflow-hidden" style={{ background: C.bg, color: C.ink }}>
        <p className="text-xs font-semibold mb-1">{w("Commentaire antérieur", "Previous comment")}</p><p className="text-sm whitespace-pre-wrap break-words">{t.comment}</p>
      </div>}
    </div>
  );
}

function priorityLabel(priority: string, w: W) {
  const labels: Record<string, [string, string]> = { urgent: ["Urgente", "Urgent"], high: ["Haute", "High"], normal: ["Normale", "Normal"], low: ["Basse", "Low"] };
  const label = labels[priority];
  return label ? w(...label) : priority;
}
