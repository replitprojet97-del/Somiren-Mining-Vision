import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bot, Send, X, Sparkles, ArrowUpRight, RefreshCw, Search } from "lucide-react";
import { C } from "./shared";
import { useAdminApi } from "./api";
import { useAdminNotifications } from "@/hooks/use-workspace";
import { workspaceRoleLabel } from "@/lib/workspace-role";
import { workflowState } from "@/lib/workflow";

type AdminLink = { label: string; view: string; query?: string };
type AssistantMessage = {
  id: string;
  sender: "assistant" | "user";
  text: string;
  links?: AdminLink[];
};

type AdminSnapshot = {
  adminName: string;
  cases: any[];
  tasks: any[];
  collaborators: any[];
  documents: any[];
  requests: any[];
  meetings: any[];
  conversations: any[];
  notifications: any[];
};

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

function searchAdminSpace(term: string, snap: AdminSnapshot): { text: string; links: AdminLink[] } {
  const q = normalize(term);
  const hits: string[] = [];
  const links: AdminLink[] = [];

  const matchedCases = snap.cases.filter(item => {
    const c = item.case || item;
    const docsText = (item.documents || []).map((d: any) => `${d.title || ""} ${d.manualContent || ""} ${d.fileName || ""}`).join(" ");
    const hay = normalize(`${c.reference || ""} ${c.title || ""} ${c.summary || ""} ${c.instructions || ""} ${item.assignee?.fullName || ""} ${docsText}`);
    return hay.includes(q);
  });
  for (const item of matchedCases.slice(0, 4)) {
    const c = item.case || item;
    const delivCount = item.documents?.length ?? item.documentsCount ?? 0;
    hits.push(`• [Dossier] ${c.title} (${c.reference || `#${c.id}`}) — ${item.assignee?.fullName || "Non assigné"} · ${delivCount} doc(s)`);
    links.push({ label: `Dossier : ${String(c.title).slice(0, 28)}`, view: "cases", query: `item=${c.id}` });
  }

  const matchedTasks = snap.tasks.filter(item => {
    const t = item.task || item;
    const hay = normalize(`${t.title || ""} ${t.description || ""} ${item.assignee?.fullName || ""}`);
    return hay.includes(q);
  });
  for (const item of matchedTasks.slice(0, 4)) {
    const t = item.task || item;
    hits.push(`• [Tâche] ${t.title} — ${item.assignee?.fullName || "Non assignée"} (${workflowState(t.status)})`);
    links.push({ label: `Tâche : ${String(t.title).slice(0, 28)}`, view: "tasks" });
  }

  const matchedDocs = snap.documents.filter(item => {
    const d = item.document || item;
    const hay = normalize(`${d.title || ""} ${d.category || ""} ${d.fileName || ""} ${d.manualContent || ""} ${d.caseRef || ""} ${d.caseTitle || ""} ${item.collaborator?.fullName || ""}`);
    return hay.includes(q);
  });
  for (const item of matchedDocs.slice(0, 4)) {
    const d = item.document || item;
    hits.push(`• [Document] ${d.title}${d.category ? ` (${d.category})` : ""}`);
    links.push({ label: `Doc : ${String(d.title).slice(0, 28)}`, view: "documents" });
  }

  const matchedCollabs = snap.collaborators.filter(u =>
    normalize(`${u.fullName || ""} ${u.email || ""} ${workspaceRoleLabel(u.role, "fr")}`).includes(q),
  );
  for (const u of matchedCollabs.slice(0, 4)) {
    hits.push(`• [Collaborateur] ${u.fullName} (${u.email}) — ${workspaceRoleLabel(u.role, "fr")} · ${u.isActive ? "Actif" : "Suspendu"}`);
    links.push({ label: u.fullName.slice(0, 30), view: "users" });
  }

  const matchedReqs = snap.requests.filter(item => {
    const r = item.request || item;
    return normalize(`${r.title || ""} ${r.description || ""}`).includes(q);
  });
  for (const item of matchedReqs.slice(0, 3)) {
    const r = item.request || item;
    hits.push(`• [Demande] ${r.title} (${r.status || "—"})`);
    links.push({ label: `Demande : ${String(r.title).slice(0, 26)}`, view: "requests" });
  }

  const matchedConvs = snap.conversations.filter(item => {
    const c = item.conversation || item;
    return normalize(`${c.subject || ""} ${item.collaborator?.fullName || ""}`).includes(q);
  });
  for (const item of matchedConvs.slice(0, 3)) {
    const c = item.conversation || item;
    hits.push(`• [Conversation] ${c.subject || "Sans objet"} — ${item.collaborator?.fullName || "Collaborateur"}`);
    links.push({ label: `Msg : ${String(c.subject || "Conversation").slice(0, 26)}`, view: "conversations" });
  }

  const matchedNotifs = snap.notifications.filter(n =>
    normalize(`${n.title || ""} ${n.body || ""} ${n.message || ""}`).includes(q),
  );
  for (const n of matchedNotifs.slice(0, 3)) {
    hits.push(`• [Notification] ${n.title || "Notification"} — ${String(n.body || n.message || "").slice(0, 80)}`);
  }

  if (!hits.length) {
    return {
      text: `Aucun résultat trouvé dans l’espace administrateur pour « ${term} ». Essayez un nom de collaborateur, une référence de dossier (ex. DOS-…), un titre de document ou un mot-clé.`,
      links: [
        { label: "Dossiers", view: "cases" },
        { label: "Documents", view: "documents" },
      ],
    };
  }

  return {
    text: `Résultats trouvés dans l’espace admin pour « ${term} » (${hits.length}) :\n${hits.join("\n")}`,
    links: links.slice(0, 5),
  };
}

function buildAdminReply(rawQuery: string, snap: AdminSnapshot): { text: string; links: AdminLink[] } {
  const q = normalize(rawQuery);
  const now = Date.now();

  // Off-platform guardrail ONLY (strictly bounded to Somiren admin space)
  if (/^(quel temps|quelle est la meteo|meteo|weather|ecris.*poeme|recette|bitcoin|bourse|football|blague|capitale de)/.test(q) ||
      /(meteo a |recette de |poeme sur |cours du bitcoin)/.test(q)) {
    return {
      text: "Je suis l’assistant dédié exclusivement à l’espace Administrateur Somiren. Je peux répondre sans restriction à toutes vos questions de pilotage, rechercher dans les dossiers, documents, tâches, collaborateurs, conversations et notifications de la plateforme, mais je n’interviens pas sur des sujets externes.",
      links: [],
    };
  }

  const cases = snap.cases;
  const tasks = snap.tasks;
  const collaborators = snap.collaborators.filter(u => u.role !== "ADMIN");
  const activeCollabs = collaborators.filter(u => u.isActive);
  const suspendedCollabs = collaborators.filter(u => !u.isActive);
  const submittedCases = cases.filter(i => workflowState((i.case || i).status) === "submitted");
  const casesWithDeliverables = cases.filter(i => Array.isArray(i.documents) && i.documents.some((d: any) => d.category === "Livrable dossier"));
  const openCases = cases.filter(i => workflowState((i.case || i).status) !== "completed");

  const openTasks = tasks.filter(i => workflowState((i.task || i).status) !== "completed");
  const submittedTasks = openTasks.filter(i => workflowState((i.task || i).status) === "submitted");
  const overdueTasks = openTasks.filter(i => {
    const t = i.task || i;
    return t.dueAt && new Date(t.dueAt).getTime() < now;
  });

  const unreadNotifs = snap.notifications.filter(n => !n.isRead);
  const openRequests = snap.requests.filter(i => {
    const r = i.request || i;
    return r.status === "new" || r.status === "in_progress";
  });
  const upcomingMeetings = snap.meetings.filter(i => {
    const m = i.meeting || i;
    return m.startsAt && new Date(m.startsAt).getTime() >= now;
  });

  // Explicit search query: "recherche ...", "cherche ...", "trouve ..."
  const searchMatch = rawQuery.match(/^(?:recherch\w*|cherch\w*|trouv\w*|search|find)\s+(?:dans\s+(?:les\s+)?(?:dossiers?|documents?|t[aâ]ches?|collaborateurs?)\s+)?(?:le\s+|la\s+|les\s+|un\s+|une\s+)?[:«"']?(.+?)[»"'?]?$/i);
  if (searchMatch && searchMatch[1]?.trim().length >= 2) {
    return searchAdminSpace(searchMatch[1].trim(), snap);
  }

  // Greeting
  if (/^(bonjour|salut|hello|hi|bonsoir|aide|help)/.test(q)) {
    return {
      text: [
        `Bonjour ${snap.adminName}. Je suis l’assistant Direction (espace Administrateur Somiren).`,
        `État immédiat : ${openCases.length} dossier(s) ouvert(s) (${submittedCases.length} à valider, ${casesWithDeliverables.length} avec livrable transmis), ${openTasks.length} tâche(s) active(s) (${overdueTasks.length} en retard), ${snap.documents.length} document(s), ${unreadNotifs.length} notification(s) non lue(s), ${collaborators.length} collaborateur(s).`,
        "Posez-moi n’importe quelle question sur les dossiers reçus, documents, tâches, collaborateurs, notifications, ou tapez « Recherche <mot-clé> ».",
      ].join("\n\n"),
      links: [
        { label: "Dossiers", view: "cases" },
        { label: "Documents", view: "documents" },
        { label: "Notifications", view: "notifications" },
      ],
    };
  }

  // Full executive briefing / reminders
  if (/(resume|recap|bilan|synthese|rappel|priorit|pilotage|tableau|etat|tout|point|urgent)/.test(q)) {
    const lines = [
      `Synthèse de pilotage Direction (${snap.adminName}) :`,
      `• Dossiers : ${openCases.length} ouvert(s) sur ${cases.length} · ${submittedCases.length} en attente de validation · ${casesWithDeliverables.length} avec dossier traité / livrable reçu`,
      `• Tâches : ${openTasks.length} active(s) · ${overdueTasks.length} en retard · ${submittedTasks.length} en attente de validation`,
      `• Documents : ${snap.documents.length} enregistré(s)`,
      `• Notifications admin : ${unreadNotifs.length} non lue(s) sur ${snap.notifications.length}`,
      `• Collaborateurs : ${activeCollabs.length} actif(s), ${suspendedCollabs.length} suspendu(s)`,
      `• Demandes Direction : ${openRequests.length} ouverte(s) · Réunions à venir : ${upcomingMeetings.length} · Conversations : ${snap.conversations.length}`,
    ];
    const links: AdminLink[] = [
      { label: "Voir les dossiers", view: "cases" },
      { label: "Voir les tâches", view: "tasks" },
      { label: "Voir les documents", view: "documents" },
    ];
    if (unreadNotifs.length) links.push({ label: `Notifications (${unreadNotifs.length})`, view: "notifications" });
    return { text: lines.join("\n"), links };
  }

  // Cases & deliverables received
  if (/(dossier|livrable|valid|soumis|traite|case)/.test(q)) {
    if (!cases.length) {
      return { text: "Aucun dossier n’est enregistré pour le moment dans l’espace admin.", links: [{ label: "Ouvrir Dossiers", view: "cases" }] };
    }
    const lines: string[] = [
      `Dossiers dans l’espace admin : ${cases.length} au total (${openCases.length} ouvert(s), ${submittedCases.length} à valider, ${casesWithDeliverables.length} avec livrable transmis par un collaborateur) :`,
    ];
    const links: AdminLink[] = [];
    const prioritized = [...submittedCases, ...casesWithDeliverables.filter(x => !submittedCases.includes(x)), ...openCases.filter(x => !submittedCases.includes(x) && !casesWithDeliverables.includes(x))];
    const unique = Array.from(new Set(prioritized)).slice(0, 5);
    for (const item of unique) {
      const c = item.case || item;
      const delivs = (item.documents || []).filter((d: any) => d.category === "Livrable dossier");
      lines.push(
        `• ${c.title} (${c.reference || `#${c.id}`}) — ${item.assignee?.fullName || "Non assigné"} · statut : ${workflowState(c.status)}` +
        (delivs.length ? ` · ${delivs.length} livrable(s) reçu(s) : ${delivs.map((d: any) => d.title).join(", ")}` : ""),
      );
      links.push({ label: String(c.title).slice(0, 30), view: "cases", query: `item=${c.id}` });
    }
    links.push({ label: "Tous les dossiers", view: "cases" });
    return { text: lines.join("\n"), links: links.slice(0, 4) };
  }

  // Documents
  if (/(document|doc|fichier|piece|retour)/.test(q)) {
    const lines: string[] = [];
    const allDeliverables = cases.flatMap(item =>
      (item.documents || [])
        .filter((d: any) => d.category === "Livrable dossier")
        .map((d: any) => ({ doc: d, caseTitle: (item.case || item).title, caseId: (item.case || item).id })),
    );
    lines.push(`Documents enregistrés : ${snap.documents.length} · Livrables de dossiers reçus : ${allDeliverables.length}.`);
    for (const d of allDeliverables.slice(0, 3)) {
      lines.push(`• [Livrable reçu] ${d.doc.title} (dossier : ${d.caseTitle})`);
    }
    for (const item of snap.documents.slice(0, 4)) {
      const d = item.document || item;
      lines.push(`• ${d.title}${d.category ? ` (${d.category})` : ""}${d.fileName ? ` — ${d.fileName}` : ""}`);
    }
    return {
      text: lines.join("\n"),
      links: [
        { label: "Ouvrir Documents", view: "documents" },
        { label: "Voir les dossiers", view: "cases" },
      ],
    };
  }

  // Notifications
  if (/(notif|alerte)/.test(q)) {
    if (!snap.notifications.length) {
      return { text: "Aucune notification privée dans l’espace admin.", links: [{ label: "Notifications", view: "notifications" }] };
    }
    const list = unreadNotifs.length ? unreadNotifs : snap.notifications;
    const lines = [
      unreadNotifs.length
        ? `Vous avez ${unreadNotifs.length} notification(s) admin non lue(s) :`
        : `Toutes les notifications sont lues (${snap.notifications.length} au total). Voici les plus récentes :`,
      ...list.slice(0, 5).map(n => `• ${n.title || "Notification"} — ${String(n.body || n.message || "").slice(0, 90)}`),
    ];
    return { text: lines.join("\n"), links: [{ label: "Ouvrir Notifications", view: "notifications" }] };
  }

  // Tasks & overdue
  if (/(tache|retard|echeance|task)/.test(q)) {
    if (!tasks.length) {
      return { text: "Aucune tâche n’est enregistrée.", links: [{ label: "Ouvrir Tâches", view: "tasks" }] };
    }
    const lines = [
      `Tâches : ${openTasks.length} ouverte(s) sur ${tasks.length} (${overdueTasks.length} en retard, ${submittedTasks.length} en attente de validation) :`,
      ...openTasks.slice(0, 5).map(i => {
        const t = i.task || i;
        const late = t.dueAt && new Date(t.dueAt).getTime() < now ? " [EN RETARD]" : "";
        return `• ${t.title}${late} — ${i.assignee?.fullName || "Non assignée"} (${workflowState(t.status)})`;
      }),
    ];
    return { text: lines.join("\n"), links: [{ label: "Ouvrir Tâches", view: "tasks" }] };
  }

  // Collaborators
  if (/(collaborateur|equipe|employe|compte|suspendu|utilisateur|qui)/.test(q)) {
    if (!collaborators.length) {
      return { text: "Aucun compte collaborateur enregistré.", links: [{ label: "Collaborateurs", view: "users" }] };
    }
    const lines = [
      `Collaborateurs (${collaborators.length} au total : ${activeCollabs.length} actif(s), ${suspendedCollabs.length} suspendu(s)) :`,
      ...collaborators.slice(0, 6).map(u => `• ${u.fullName} (${u.email}) — ${workspaceRoleLabel(u.role, "fr")} · ${u.isActive ? "Actif" : "Suspendu"}`),
    ];
    return { text: lines.join("\n"), links: [{ label: "Gérer les collaborateurs", view: "users" }] };
  }

  // Conversations / messaging
  if (/(message|conversation|messagerie|audio|chat)/.test(q)) {
    if (!snap.conversations.length) {
      return { text: "Aucune conversation interne enregistrée.", links: [{ label: "Conversations", view: "conversations" }] };
    }
    const lines = [
      `Conversations internes (${snap.conversations.length}) :`,
      ...snap.conversations.slice(0, 5).map(i => {
        const c = i.conversation || i;
        return `• ${c.subject || "Sans objet"} — ${i.collaborator?.fullName || "Collaborateur"}`;
      }),
    ];
    return { text: lines.join("\n"), links: [{ label: "Ouvrir Conversations", view: "conversations" }] };
  }

  // Requests & Meetings
  if (/(demande|requete|reunion|agenda|meeting)/.test(q)) {
    const lines = [
      `Demandes de la Direction ouvertes : ${openRequests.length} · Réunions à venir : ${upcomingMeetings.length}.`,
      ...openRequests.slice(0, 3).map(i => `• [Demande] ${(i.request || i).title}`),
      ...upcomingMeetings.slice(0, 3).map(i => {
        const m = i.meeting || i;
        return `• [Réunion] ${m.title} — ${new Date(m.startsAt).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`;
      }),
    ];
    return {
      text: lines.join("\n"),
      links: [
        { label: "Demandes Direction", view: "requests" },
        { label: "Réunions", view: "meetings" },
      ],
    };
  }

  // Fallback: run intelligent full-text search across the entire admin space!
  return searchAdminSpace(rawQuery.trim(), snap);
}

export default function AdminAssistant({
  adminName,
  onNavigate,
}: {
  adminName: string;
  onNavigate: (view: string, query?: string) => void;
}) {
  const api = useAdminApi();
  const notifsQuery = useAdminNotifications(true);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [data, setData] = useState({
    cases: [] as any[],
    tasks: [] as any[],
    collaborators: [] as any[],
    documents: [] as any[],
    requests: [] as any[],
    meetings: [] as any[],
    conversations: [] as any[],
  });
  const scrollRef = useRef<HTMLDivElement>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, tRes, uRes, daRes, drRes, rRes, mRes, convRes] = await Promise.all([
        api.get("/admin/cases").catch(() => ({ cases: [] })),
        api.get("/admin/tasks").catch(() => ({ tasks: [] })),
        api.get("/admin/collaborators").catch(() => ({ collaborators: [] })),
        api.get("/admin/document-assignments").catch(() => ({ assignments: [] })),
        api.get("/admin/document-returns").catch(() => ({ returns: [] })),
        api.get("/admin/requests").catch(() => ({ requests: [] })),
        api.get("/admin/meetings").catch(() => ({ meetings: [] })),
        api.get("/admin/conversations").catch(() => ({ conversations: [] })),
      ]);
      const casesList: any[] = cRes?.cases || [];
      const docMap = new Map<string, any>();
      for (const a of (daRes?.assignments || [])) {
        const d = a.document || a;
        if (d?.id) docMap.set(`doc-${d.id}`, { ...d, collaborator: a.collaborator, assignmentStatus: a.assignment?.status });
      }
      for (const r of (drRes?.returns || [])) {
        if (r?.id) docMap.set(`ret-${r.id}`, { id: r.id, title: r.fileName || r.documentTitle || "Retour collaborateur", category: "Retour document", fileName: r.fileName, manualContent: r.comment });
      }
      for (const item of casesList) {
        const c = item.case || item;
        for (const d of (item.documents || [])) {
          if (d?.id && !docMap.has(`doc-${d.id}`)) {
            docMap.set(`doc-${d.id}`, { ...d, caseTitle: c.title, caseRef: c.reference });
          }
        }
      }
      setData({
        cases: casesList,
        tasks: tRes?.tasks || [],
        collaborators: uRes?.collaborators || [],
        documents: Array.from(docMap.values()),
        requests: rRes?.requests || [],
        meetings: mRes?.meetings || [],
        conversations: convRes?.conversations || [],
      });
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    if (open) {
      void loadAdminData();
    }
  }, [open, loadAdminData]);

  const snapshot = useMemo<AdminSnapshot>(() => ({
    adminName,
    ...data,
    notifications: notifsQuery.data || [],
  }), [adminName, data, notifsQuery.data]);

  const unreadNotifCount = useMemo(
    () => (notifsQuery.data || []).filter((n: any) => !n.isRead).length,
    [notifsQuery.data],
  );

  useEffect(() => {
    if (!open || loading) return;
    const greeting = buildAdminReply("bonjour", snapshot);
    setMessages(prev => {
      if (prev.length === 0) {
        return [{ id: "welcome", sender: "assistant", text: greeting.text, links: greeting.links }];
      }
      if (prev[0]?.id === "welcome" && prev[0].text !== greeting.text) {
        return [{ ...prev[0], text: greeting.text, links: greeting.links }, ...prev.slice(1)];
      }
      return prev;
    });
  }, [open, loading, snapshot]);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [open, messages]);

  const sendQuestion = (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;
    const reply = buildAdminReply(trimmed, snapshot);
    setMessages(prev => [
      ...prev,
      { id: `u-${Date.now()}`, sender: "user", text: trimmed },
      { id: `a-${Date.now() + 1}`, sender: "assistant", text: reply.text, links: reply.links },
    ]);
    setInput("");
  };

  const quickPrompts = [
    { label: "Synthèse Direction", query: "Synthèse complète de pilotage" },
    { label: "Dossiers & livrables", query: "Quels dossiers et livrables sont reçus ?" },
    { label: "Tâches en retard", query: "Quelles tâches sont en retard ?" },
    { label: "Documents", query: "Liste des documents et retours" },
    { label: "Notifications", query: "Mes notifications admin" },
    { label: "Collaborateurs", query: "Liste des collaborateurs" },
  ];

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3" data-testid="admin-assistant-root">
      {open && (
        <section
          role="dialog"
          aria-label="Assistant Administrateur Somiren"
          className="flex flex-col w-[min(94vw,410px)] max-h-[min(80dvh,580px)] rounded-xl shadow-2xl overflow-hidden bg-white"
          style={{ border: `1px solid ${C.line}` }}
          data-testid="admin-assistant-panel"
        >
          <header
            className="flex items-center justify-between gap-2 px-4 py-3 text-white shrink-0"
            style={{ background: C.navy }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 items-center justify-center rounded-full shrink-0" style={{ background: "rgba(180,113,59,0.28)" }}>
                <Sparkles size={16} aria-hidden="true" color="#F3D2B3" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight truncate">Assistant Direction Somiren</p>
                <p className="text-[11px] leading-snug opacity-85 truncate">Espace Administrateur · Recherche & Pilotage</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void loadAdminData()}
                disabled={loading}
                aria-label="Actualiser les données admin"
                title="Actualiser les données"
                className="p-1.5 rounded-md hover:bg-white/10 transition-colors disabled:opacity-50"
                data-testid="button-refresh-admin-assistant"
              >
                <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer l’assistant administrateur"
                className="p-1.5 rounded-md hover:bg-white/10 transition-colors"
                data-testid="button-close-admin-assistant"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </header>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3" style={{ background: C.bg }}>
            {loading && messages.length === 0 ? (
              <p className="text-xs text-center py-6" style={{ color: C.inkSoft }}>Chargement des données de l’espace administrateur…</p>
            ) : (
              messages.map(msg => (
                <div key={msg.id} className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}>
                  <div
                    className="max-w-[90%] rounded-lg px-3 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap break-words"
                    style={msg.sender === "user"
                      ? { background: C.navy, color: "#ffffff" }
                      : { background: "#ffffff", color: C.ink, border: `1px solid ${C.line}` }}
                  >
                    {msg.text}
                  </div>
                  {msg.links && msg.links.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5 max-w-[94%]">
                      {msg.links.map((link, idx) => (
                        <button
                          key={`${msg.id}-link-${idx}`}
                          type="button"
                          onClick={() => { onNavigate(link.view, link.query); setOpen(false); }}
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors hover:opacity-85"
                          style={{ background: C.blueBg, color: C.navy, border: `1px solid ${C.line}` }}
                        >
                          <span className="truncate max-w-[200px]">{link.label}</span>
                          <ArrowUpRight size={12} aria-hidden="true" className="shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="px-3 py-2 flex flex-wrap gap-1.5 bg-white shrink-0" style={{ borderTop: `1px solid ${C.line}` }}>
            {quickPrompts.map(chip => (
              <button
                key={chip.label}
                type="button"
                onClick={() => sendQuestion(chip.query)}
                className="rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors hover:opacity-85"
                style={{ background: C.bg, color: C.ink, border: `1px solid ${C.line}` }}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <form
            className="flex items-center gap-2 px-3 py-2.5 bg-white shrink-0"
            style={{ borderTop: `1px solid ${C.line}` }}
            onSubmit={event => { event.preventDefault(); sendQuestion(input); }}
          >
            <Search size={14} color={C.inkSoft} className="shrink-0" aria-hidden="true" />
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Question, dossier, nom ou mot-clé…"
              aria-label="Question ou recherche dans l’espace administrateur"
              className="flex-1 min-w-0 rounded-md px-2.5 py-2 text-xs bg-white focus:outline-none"
              style={{ border: `1px solid ${C.line}`, color: C.ink }}
              data-testid="input-admin-assistant-message"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Envoyer"
              className="flex h-8 w-8 items-center justify-center rounded-md text-white disabled:opacity-40 shrink-0"
              style={{ background: C.accent }}
              data-testid="button-send-admin-assistant"
            >
              <Send size={14} aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-label="Ouvrir l’assistant administrateur Somiren"
        className="relative inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02]"
        style={{ background: C.navy, border: "1px solid rgba(255,255,255,0.2)" }}
        data-testid="button-toggle-admin-assistant"
      >
        <Bot size={18} aria-hidden="true" />
        <span className="hidden sm:inline">Assistant Direction</span>
        {unreadNotifCount > 0 && (
          <span
            className="inline-flex min-w-[20px] h-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white"
            style={{ background: C.accent }}
            data-testid="badge-admin-assistant-pending"
          >
            {unreadNotifCount > 99 ? "99+" : unreadNotifCount}
          </span>
        )}
      </button>
    </div>
  );
}
