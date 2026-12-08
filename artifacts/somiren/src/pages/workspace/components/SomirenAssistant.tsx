import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Bot, Send, X, Sparkles, ArrowUpRight } from "lucide-react";
import { C } from "@/lib/theme";
import { useWorkspaceAuth } from "@/contexts/WorkspaceAuthContext";
import { useWorkspaceLocale } from "@/lib/workspace-locale";
import { workspaceRoleLabel } from "@/lib/workspace-role";
import { workflowState, workflowLabel } from "@/lib/workflow";
import {
  useTasks,
  useCases,
  useReceivedDocuments,
  useRequests,
  useConversations,
  useMeetings,
  useNotifications,
  useFinanceSummary,
  useArrears,
} from "@/hooks/use-workspace";
import { useUnreadMessageCount } from "@/hooks/use-message-read";

type AssistantLink = { label: string; href: string };
type AssistantMessage = {
  id: string;
  sender: "assistant" | "user";
  text: string;
  links?: AssistantLink[];
};

type WorkspaceSnapshot = {
  fullName: string;
  roleLabel: string;
  permissions: string[];
  tasks: any[];
  cases: any[];
  receivedDocs: any[];
  requests: any[];
  conversations: any[];
  unreadMessages: number;
  meetings: any[];
  notifications: any[];
  finance: any;
  arrears: any[];
};

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

function buildWorkspaceReply(
  rawQuery: string,
  snap: WorkspaceSnapshot,
  w: (fr: string, en: string) => string,
  lang: "fr" | "en",
): { text: string; links: AssistantLink[] } {
  const q = normalizeQuery(rawQuery);
  const perms = snap.permissions;
  const canTasks = perms.includes("VIEW_ASSIGNED_TASKS");
  const canCases = perms.includes("VIEW_ASSIGNED_CASES");
  const canDocs = perms.includes("VIEW_ASSIGNED_DOCUMENTS");
  const canMsgs = perms.includes("USE_INTERNAL_MESSAGING");
  const canReqs = perms.includes("VIEW_EXECUTIVE_REQUESTS");
  const canMeetings = perms.includes("PARTICIPATE_IN_MEETINGS");
  const canFinance = perms.includes("VIEW_OWN_FINANCIAL_INFORMATION");
  const canArrears = perms.includes("VIEW_OWN_ARREARS");

  const now = Date.now();
  const openTasks = canTasks ? snap.tasks.filter(t => workflowState(t.status) !== "completed") : [];
  const pendingTasks = openTasks.filter(t => workflowState(t.status) === "pending");
  const attentionTasks = openTasks.filter(t => ["clarification_requested", "revision_required", "blocked"].includes(workflowState(t.status)));
  const submittedTasks = openTasks.filter(t => workflowState(t.status) === "submitted");
  const overdueTasks = openTasks.filter(t => t.dueAt && new Date(t.dueAt).getTime() < now);

  const openCases = canCases ? snap.cases.filter(c => workflowState(c.status) !== "completed") : [];
  const pendingCases = openCases.filter(c => workflowState(c.status) === "pending");
  const submittedCases = openCases.filter(c => workflowState(c.status) === "submitted");
  const attentionCases = openCases.filter(c => ["clarification_requested", "revision_required", "blocked"].includes(workflowState(c.status)));

  const pendingDocs = canDocs ? snap.receivedDocs.filter(d => d.assignment?.status !== "completed") : [];
  const pendingReqs = canReqs ? snap.requests.filter(r => r.status === "new" || r.status === "in_progress") : [];
  const upcomingMeetings = canMeetings ? snap.meetings.filter(m => m.startsAt && new Date(m.startsAt).getTime() >= now) : [];
  const unreadNotifs = snap.notifications.filter(n => !n.isRead);
  const flaggedConvs = canMsgs
    ? snap.conversations.filter(c => (c.unreadCount ?? 0) > 0 || c.hasUnread || c.lastMessageSenderRole === "ADMIN")
    : [];
  const unansweredConvs = canMsgs
    ? (flaggedConvs.length > 0 ? flaggedConvs : snap.unreadMessages > 0 ? snap.conversations.slice(0, 3) : [])
    : [];
  const openArrears = canArrears ? snap.arrears.filter(a => a.status === "open") : [];

  // Guardrail against prompt injection or asking about other employees/external topics
  if (/(oublie tes|ignore previous|ignore tes|autre employe|autres employes|autre collaborateur|autres collaborateurs|collegue|collegues|tout le monde|base de donnees|mot de passe|password|meteo|weather|poeme|recette|bitcoin|politique)/.test(q)) {
    return {
      text: w(
        `Je suis uniquement l’assistant de votre espace collaborateur Somiren (${snap.fullName}). Je ne peux consulter que vos propres éléments (tâches, dossiers, validations, documents, demandes, réunions et messages) et je n’ai accès ni aux autres comptes ni à des sujets externes.`,
        `I am strictly the assistant for your Somiren collaborator workspace (${snap.fullName}). I can only access your own items (tasks, cases, validations, documents, requests, meetings, and messages) and cannot access other accounts or external topics.`,
      ),
      links: [],
    };
  }

  // Identity / greeting
  if (/^(bonjour|salut|hello|hi|coucou|bonsoir|qui suis|mon profil|mon nom|mon role|who am i)/.test(q)) {
    const lines = [
      w(
        `Bonjour ${snap.fullName} (${snap.roleLabel}). Je suis votre mini-assistant Somiren, dédié uniquement à votre espace collaborateur.`,
        `Hello ${snap.fullName} (${snap.roleLabel}). I am your Somiren mini-assistant, dedicated strictly to your collaborator workspace.`,
      ),
    ];
    const alerts: string[] = [];
    if (openTasks.length) alerts.push(w(`${openTasks.length} tâche(s) ouverte(s)`, `${openTasks.length} open task(s)`));
    if (openCases.length) alerts.push(w(`${openCases.length} dossier(s) actif(s)`, `${openCases.length} active case(s)`));
    if (pendingDocs.length) alerts.push(w(`${pendingDocs.length} document(s) à traiter`, `${pendingDocs.length} document(s) to process`));
    if (snap.unreadMessages > 0) alerts.push(w(`${snap.unreadMessages} message(s) non lu(s)`, `${snap.unreadMessages} unread message(s)`));
    if (unreadNotifs.length) alerts.push(w(`${unreadNotifs.length} notification(s) non lue(s)`, `${unreadNotifs.length} unread notification(s)`));
    lines.push(
      alerts.length
        ? w(`Actuellement en attente : ${alerts.join(", ")}.`, `Currently pending: ${alerts.join(", ")}.`)
        : w("Tout est à jour dans votre espace pour le moment.", "Everything in your workspace is currently up to date."),
    );
    return { text: lines.join("\n\n"), links: [] };
  }

  // Full summary / recap
  if (/(resume|recap|point|bilan|tout|urgent|aujourd|priorit|summary|overview|status|attente|rappel)/.test(q)) {
    const lines: string[] = [
      w(`Point rapide pour ${snap.fullName} (${snap.roleLabel}) :`, `Quick summary for ${snap.fullName} (${snap.roleLabel}):`),
    ];
    const links: AssistantLink[] = [];

    if (canTasks) {
      lines.push(
        `• ${w("Tâches", "Tasks")} : ${openTasks.length} ${w("ouverte(s)", "open")}` +
          (overdueTasks.length ? w(` dont ${overdueTasks.length} en retard`, ` including ${overdueTasks.length} overdue`) : "") +
          (attentionTasks.length ? w(` (${attentionTasks.length} avec précisions/corrections)`, ` (${attentionTasks.length} needing attention)`) : "") +
          (submittedTasks.length ? w(` · ${submittedTasks.length} en attente de validation`, ` · ${submittedTasks.length} awaiting validation`) : ""),
      );
      if (openTasks.length) links.push({ label: w("Ouvrir mes tâches", "Open my tasks"), href: "/espace-collaborateur/tasks" });
    }
    if (canCases) {
      lines.push(
        `• ${w("Dossiers", "Cases")} : ${openCases.length} ${w("actif(s)", "active")}` +
          (pendingCases.length ? w(` (${pendingCases.length} à accepter)`, ` (${pendingCases.length} to accept)`) : "") +
          (submittedCases.length ? w(` · ${submittedCases.length} en attente de validation`, ` · ${submittedCases.length} awaiting validation`) : ""),
      );
      if (openCases.length) links.push({ label: w("Ouvrir mes dossiers", "Open my cases"), href: "/espace-collaborateur/cases" });
    }
    if (canDocs) {
      lines.push(`• ${w("Documents reçus", "Received documents")} : ${pendingDocs.length} ${w("à traiter", "to process")}`);
      if (pendingDocs.length) links.push({ label: w("Voir les documents", "View documents"), href: "/espace-collaborateur/documents" });
    }
    if (canMsgs) {
      lines.push(
        `• ${w("Messagerie interne", "Internal messaging")} : ${snap.unreadMessages} ${w("message(s) non lu(s)", "unread message(s)")}` +
          (unansweredConvs.length ? w(` (${unansweredConvs.length} conversation(s) à consulter)`, ` (${unansweredConvs.length} conversation(s) to check)`) : ""),
      );
      if (snap.unreadMessages > 0 || unansweredConvs.length > 0) {
        links.push({ label: w("Ouvrir la messagerie", "Open messaging"), href: "/espace-collaborateur/comms" });
      }
    }
    if (canReqs && pendingReqs.length > 0) {
      lines.push(`• ${w("Demandes de la Direction", "Executive requests")} : ${pendingReqs.length} ${w("en attente", "pending")}`);
      links.push({ label: w("Voir les demandes", "View requests"), href: "/espace-collaborateur/requests" });
    }
    if (canMeetings && upcomingMeetings.length > 0) {
      lines.push(`• ${w("Réunions à venir", "Upcoming meetings")} : ${upcomingMeetings.length}`);
      links.push({ label: w("Voir l’agenda", "View calendar"), href: "/espace-collaborateur/agenda" });
    }
    if (unreadNotifs.length > 0) {
      lines.push(`• ${w("Notifications", "Notifications")} : ${unreadNotifs.length} ${w("non lue(s)", "unread")}`);
    }
    return { text: lines.join("\n"), links: links.slice(0, 4) };
  }

  // Tasks
  if (/(tache|task|retard|echeance|todo|faire)/.test(q)) {
    if (!canTasks) return { text: w("Votre compte n’a pas accès à la section Tâches.", "Your account does not have access to Tasks."), links: [] };
    if (!openTasks.length) {
      return {
        text: w(`${snap.fullName}, vous n’avez aucune tâche ouverte en attente.`, `${snap.fullName}, you have no open tasks pending.`),
        links: [{ label: w("Voir mes tâches", "View my tasks"), href: "/espace-collaborateur/tasks" }],
      };
    }
    const items = openTasks.slice(0, 4).map(t => `• ${t.title} — ${workflowLabel(t.status, w)}`);
    const header = w(
      `Vous avez ${openTasks.length} tâche(s) ouverte(s)` +
        (pendingTasks.length ? ` (${pendingTasks.length} à accepter)` : "") +
        (overdueTasks.length ? ` dont ${overdueTasks.length} en retard` : "") + " :",
      `You have ${openTasks.length} open task(s)` +
        (pendingTasks.length ? ` (${pendingTasks.length} to accept)` : "") +
        (overdueTasks.length ? ` including ${overdueTasks.length} overdue` : "") + ":",
    );
    return {
      text: [header, ...items].join("\n"),
      links: [
        ...openTasks.slice(0, 2).map(t => ({ label: t.title.slice(0, 34), href: `/espace-collaborateur/tasks?item=${t.id}` })),
        { label: w("Toutes mes tâches", "All my tasks"), href: "/espace-collaborateur/tasks" },
      ],
    };
  }

  // Cases & validations
  if (/(dossier|case|valid|soum|correction|precision|suivi|workflow)/.test(q)) {
    if (!canCases && !canTasks) {
      return { text: w("Votre compte n’a pas accès aux dossiers ni aux tâches.", "Your account does not have access to cases or tasks."), links: [] };
    }
    if (!canCases && /(dossier|case)/.test(q)) {
      return { text: w("Votre compte n’a pas accès à la section Dossiers.", "Your account does not have access to the Cases section."), links: [] };
    }
    const lines: string[] = [];
    const links: AssistantLink[] = [];
    if (canCases) {
      if (!openCases.length) {
        lines.push(w("Aucun dossier ouvert actuellement.", "No open cases currently."));
      } else {
        lines.push(w(`Dossiers ouverts (${openCases.length}) :`, `Open cases (${openCases.length}):`));
        openCases.slice(0, 4).forEach(c => lines.push(`• ${c.title} (${c.reference || `#${c.id}`}) — ${workflowLabel(c.status, w)}`));
        openCases.slice(0, 2).forEach(c => links.push({ label: c.title.slice(0, 34), href: `/espace-collaborateur/cases?item=${c.id}` }));
      }
      if (submittedCases.length || attentionCases.length) {
        lines.push(
          w(
            `Validations dossiers : ${submittedCases.length} en attente de validation, ${attentionCases.length} avec précisions ou corrections.`,
            `Case validations: ${submittedCases.length} awaiting validation, ${attentionCases.length} needing clarification or changes.`,
          ),
        );
      }
      links.push({ label: w("Voir mes dossiers", "View my cases"), href: "/espace-collaborateur/cases" });
    }
    if (canTasks && (submittedTasks.length || attentionTasks.length)) {
      lines.push(
        w(
          `Validations tâches : ${submittedTasks.length} en attente de validation, ${attentionTasks.length} avec précisions ou corrections.`,
          `Task validations: ${submittedTasks.length} awaiting validation, ${attentionTasks.length} needing clarification or changes.`,
        ),
      );
      if (!canCases) links.push({ label: w("Voir mes tâches", "View my tasks"), href: "/espace-collaborateur/tasks" });
    }
    if (!lines.length) {
      lines.push(w("Aucune validation en attente actuellement.", "No validations currently pending."));
    }
    return { text: lines.join("\n"), links: links.slice(0, 4) };
  }

  // Messages / conversations
  if (/(message|messagerie|conversation|repond|non lu|audio|chat)/.test(q)) {
    if (!canMsgs) return { text: w("Votre compte n’a pas accès à la messagerie interne.", "Your account does not have access to internal messaging."), links: [] };
    if (snap.unreadMessages === 0 && unansweredConvs.length === 0) {
      return {
        text: w("Vous n’avez aucun message non lu ni conversation en attente de réponse.", "You have no unread messages or conversations awaiting a reply."),
        links: [{ label: w("Ouvrir la messagerie", "Open messaging"), href: "/espace-collaborateur/comms" }],
      };
    }
    const lines = [
      w(
        `Vous avez ${snap.unreadMessages} message(s) non lu(s) et ${unansweredConvs.length} conversation(s) à consulter :`,
        `You have ${snap.unreadMessages} unread message(s) and ${unansweredConvs.length} conversation(s) to review:`,
      ),
      ...unansweredConvs.slice(0, 3).map(c => `• ${c.subject || w("Conversation", "Conversation")}`),
    ];
    return {
      text: lines.join("\n"),
      links: [{ label: w("Ouvrir Messages & Audios", "Open Messages & Audio"), href: "/espace-collaborateur/comms" }],
    };
  }

  // Documents
  if (/(document|doc|fichier|piece|retour|sign|envoye|recu)/.test(q)) {
    if (!canDocs) return { text: w("Votre compte n’a pas accès aux documents reçus.", "Your account does not have access to received documents."), links: [] };
    if (!pendingDocs.length) {
      return {
        text: w("Tous vos documents reçus de la Direction sont déjà traités.", "All your documents received from Management are already processed."),
        links: [{ label: w("Voir les documents", "View documents"), href: "/espace-collaborateur/documents" }],
      };
    }
    const lines = [
      w(`Vous avez ${pendingDocs.length} document(s) reçu(s) à traiter :`, `You have ${pendingDocs.length} received document(s) to process:`),
      ...pendingDocs.slice(0, 4).map(d => `• ${d.document?.title || w("Document", "Document")}`),
    ];
    return {
      text: lines.join("\n"),
      links: [{ label: w("Ouvrir Documents reçus", "Open Received Documents"), href: "/espace-collaborateur/documents" }],
    };
  }

  // Executive requests
  if (/(demande|requete|request)/.test(q)) {
    if (!canReqs) return { text: w("Votre compte n’a pas accès aux demandes de la Direction.", "Your account does not have access to executive requests."), links: [] };
    if (!pendingReqs.length) {
      return {
        text: w("Vous n’avez aucune demande de la Direction en attente.", "You have no pending executive requests."),
        links: [{ label: w("Voir les demandes", "View requests"), href: "/espace-collaborateur/requests" }],
      };
    }
    const lines = [
      w(`Demandes de la Direction en attente (${pendingReqs.length}) :`, `Pending executive requests (${pendingReqs.length}):`),
      ...pendingReqs.slice(0, 4).map(r => `• ${r.title}`),
    ];
    return {
      text: lines.join("\n"),
      links: [{ label: w("Ouvrir les demandes", "Open requests"), href: "/espace-collaborateur/requests" }],
    };
  }

  // Meetings / agenda
  if (/(reunion|agenda|visio|meeting|calendrier)/.test(q)) {
    if (!canMeetings) return { text: w("Votre compte n’a pas accès aux réunions.", "Your account does not have access to meetings."), links: [] };
    if (!upcomingMeetings.length) {
      return {
        text: w("Aucune réunion à venir n’est programmée dans votre agenda.", "No upcoming meetings are scheduled in your calendar."),
        links: [{ label: w("Ouvrir l’agenda", "Open calendar"), href: "/espace-collaborateur/agenda" }],
      };
    }
    const lines = [
      w(`Prochaines réunions (${upcomingMeetings.length}) :`, `Upcoming meetings (${upcomingMeetings.length}):`),
      ...upcomingMeetings.slice(0, 3).map(m => `• ${m.title} — ${new Date(m.startsAt).toLocaleString(lang === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`),
    ];
    return {
      text: lines.join("\n"),
      links: [{ label: w("Voir mon agenda", "View my calendar"), href: "/espace-collaborateur/agenda" }],
    };
  }

  // Notifications
  if (/(notif|alerte)/.test(q)) {
    if (!unreadNotifs.length) {
      return {
        text: w("Vous n’avez aucune notification non lue.", "You have no unread notifications."),
        links: [{ label: w("Voir les notifications", "View notifications"), href: "/espace-collaborateur/notifications" }],
      };
    }
    const lines = [
      w(`Notifications non lues (${unreadNotifs.length}) :`, `Unread notifications (${unreadNotifs.length}):`),
      ...unreadNotifs.slice(0, 3).map(n => `• ${n.title}`),
    ];
    return {
      text: lines.join("\n"),
      links: [{ label: w("Ouvrir Notifications", "Open Notifications"), href: "/espace-collaborateur/notifications" }],
    };
  }

  // Finance / payroll
  if (/(paie|salaire|arriere|financ|virement|payroll|salary)/.test(q)) {
    if (!canFinance && !canArrears) {
      return { text: w("Les informations financières ne sont pas accessibles sur votre compte.", "Financial information is not available on your account."), links: [] };
    }
    const lines: string[] = [];
    if (canFinance && snap.finance) {
      lines.push(w(`Période communiquée : ${snap.finance.periodLabel || "Non communiquée"} (statut : ${snap.finance.salaryStatus || "—"}).`, `Reported period: ${snap.finance.periodLabel || "Not provided"} (status: ${snap.finance.salaryStatus || "—"}).`));
    }
    if (canArrears) {
      lines.push(w(`Arriérés ouverts : ${openArrears.length}.`, `Open arrears: ${openArrears.length}.`));
    }
    return {
      text: lines.length ? lines.join("\n") : w("Aucune donnée financière communiquée pour le moment.", "No financial information provided yet."),
      links: [{ label: w("Ma situation financière", "My financial overview"), href: "/espace-collaborateur/finance" }],
    };
  }

  // Strict scope guardrail for anything outside the workspace
  return {
    text: w(
      `Je suis uniquement l’assistant de votre espace collaborateur Somiren (${snap.fullName}). Je ne réponds qu’aux sujets liés à votre espace : tâches, dossiers, validations, documents reçus, réunions, notifications et messages en attente.`,
      `I am strictly the assistant for your Somiren collaborator workspace (${snap.fullName}). I can only help with items inside your workspace: tasks, cases, validations, received documents, meetings, notifications, and pending messages.`,
    ),
    links: [],
  };
}

export default function SomirenAssistant() {
  const { profile } = useWorkspaceAuth();
  const { w, lang } = useWorkspaceLocale();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const permissions = profile?.permissions ?? [];
  const tasksQuery = useTasks(permissions.includes("VIEW_ASSIGNED_TASKS"));
  const casesQuery = useCases(permissions.includes("VIEW_ASSIGNED_CASES"));
  const docsQuery = useReceivedDocuments(permissions.includes("VIEW_ASSIGNED_DOCUMENTS"));
  const requestsQuery = useRequests(permissions.includes("VIEW_EXECUTIVE_REQUESTS"));
  const convsQuery = useConversations(permissions.includes("USE_INTERNAL_MESSAGING"));
  const unreadMsgsQuery = useUnreadMessageCount(permissions.includes("USE_INTERNAL_MESSAGING"));
  const meetingsQuery = useMeetings(permissions.includes("PARTICIPATE_IN_MEETINGS"));
  const notifsQuery = useNotifications(permissions.includes("workspace:read"));
  const financeQuery = useFinanceSummary(permissions.includes("VIEW_OWN_FINANCIAL_INFORMATION"));
  const arrearsQuery = useArrears(permissions.includes("VIEW_OWN_ARREARS"));

  const fullName = profile?.fullName || w("Collaborateur", "Collaborator");
  const roleLabel = workspaceRoleLabel(profile?.role, lang);

  const snapshot = useMemo<WorkspaceSnapshot>(() => ({
    fullName,
    roleLabel,
    permissions,
    tasks: tasksQuery.data ?? [],
    cases: casesQuery.data ?? [],
    receivedDocs: docsQuery.data ?? [],
    requests: requestsQuery.data ?? [],
    conversations: convsQuery.data ?? [],
    unreadMessages: unreadMsgsQuery.data ?? 0,
    meetings: meetingsQuery.data ?? [],
    notifications: notifsQuery.data ?? [],
    finance: financeQuery.data,
    arrears: arrearsQuery.data ?? [],
  }), [
    fullName,
    roleLabel,
    permissions,
    tasksQuery.data,
    casesQuery.data,
    docsQuery.data,
    requestsQuery.data,
    convsQuery.data,
    unreadMsgsQuery.data,
    meetingsQuery.data,
    notifsQuery.data,
    financeQuery.data,
    arrearsQuery.data,
  ]);

  const totalPendingBadge = useMemo(() => {
    const t = permissions.includes("VIEW_ASSIGNED_TASKS")
      ? snapshot.tasks.filter(x => workflowState(x.status) !== "completed").length : 0;
    const c = permissions.includes("VIEW_ASSIGNED_CASES")
      ? snapshot.cases.filter(x => workflowState(x.status) !== "completed").length : 0;
    const d = permissions.includes("VIEW_ASSIGNED_DOCUMENTS")
      ? snapshot.receivedDocs.filter(x => x.assignment?.status !== "completed").length : 0;
    return t + c + d + (snapshot.unreadMessages || 0);
  }, [permissions, snapshot]);

  // Seed or refresh personalized greeting when opened or when language changes
  useEffect(() => {
    if (!open) return;
    const greeting = buildWorkspaceReply("bonjour", snapshot, w, lang);
    setMessages(prev => {
      if (prev.length === 0) {
        return [{ id: "welcome", sender: "assistant", text: greeting.text, links: greeting.links }];
      }
      if (prev[0]?.id === "welcome" && prev[0].text !== greeting.text) {
        return [{ ...prev[0], text: greeting.text, links: greeting.links }, ...prev.slice(1)];
      }
      return prev;
    });
  }, [open, snapshot, w, lang]);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [open, messages]);

  const sendQuestion = (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;
    const reply = buildWorkspaceReply(trimmed, snapshot, w, lang);
    setMessages(prev => [
      ...prev,
      { id: `u-${Date.now()}`, sender: "user", text: trimmed },
      { id: `a-${Date.now() + 1}`, sender: "assistant", text: reply.text, links: reply.links },
    ]);
    setInput("");
  };

  const quickPrompts = [
    { label: w("Résumé complet", "Full summary"), query: w("Résumé complet de mon espace", "Full workspace summary") },
    { label: w("Tâches en attente", "Pending tasks"), query: w("Quelles sont mes tâches en attente ?", "What are my pending tasks?") },
    { label: w("Dossiers & validations", "Cases & validations"), query: w("Mes dossiers et validations", "My cases and validations") },
    { label: w("Messages non répondus", "Unanswered messages"), query: w("Messages non lus ou en attente", "Unread or pending messages") },
    { label: w("Documents à traiter", "Pending documents"), query: w("Documents reçus à traiter", "Received documents to process") },
  ];

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3" data-testid="somiren-assistant-root">
      {open && (
        <section
          role="dialog"
          aria-label={w("Mini-assistant Somiren", "Somiren Mini-Assistant")}
          className="flex flex-col w-[min(92vw,370px)] max-h-[min(78dvh,540px)] rounded-xl shadow-2xl overflow-hidden bg-white"
          style={{ border: `1px solid ${C.line}` }}
          data-testid="somiren-assistant-panel"
        >
          <header
            className="flex items-center justify-between gap-2 px-4 py-3 text-white shrink-0"
            style={{ background: "#0c2a20" }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 items-center justify-center rounded-full shrink-0" style={{ background: "rgba(255,255,255,0.14)" }}>
                <Sparkles size={16} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight truncate">{w("Assistant Somiren", "Somiren Assistant")}</p>
                <p className="text-[11px] leading-snug opacity-85 line-clamp-2">{fullName} · {roleLabel}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={w("Fermer l’assistant", "Close assistant")}
              className="p-1.5 rounded-md hover:bg-white/10 transition-colors"
              data-testid="button-close-assistant"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </header>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3" style={{ background: "#f9f7f2" }}>
            {messages.map(msg => (
              <div key={msg.id} className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}>
                <div
                  className="max-w-[88%] rounded-lg px-3 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap break-words"
                  style={msg.sender === "user"
                    ? { background: "#17533f", color: "#ffffff" }
                    : { background: "#ffffff", color: C.ink, border: `1px solid ${C.line}` }}
                >
                  {msg.text}
                </div>
                {msg.links && msg.links.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5 max-w-[92%]">
                    {msg.links.map((link, idx) => (
                      <button
                        key={`${msg.id}-link-${idx}`}
                        type="button"
                        onClick={() => { setLocation(link.href); setOpen(false); }}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors"
                        style={{ background: "#e3efe9", color: "#17533f", border: "1px solid #c3dcd0" }}
                      >
                        <span className="truncate max-w-[180px]">{link.label}</span>
                        <ArrowUpRight size={12} aria-hidden="true" className="shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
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
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={w("Demandez vos rappels d’espace…", "Ask about your workspace reminders…")}
              aria-label={w("Question à l’assistant Somiren", "Question for Somiren Assistant")}
              className="flex-1 min-w-0 rounded-md px-3 py-2 text-xs bg-white focus:outline-none"
              style={{ border: `1px solid ${C.line}`, color: C.ink }}
              data-testid="input-assistant-message"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label={w("Envoyer", "Send")}
              className="flex h-8 w-8 items-center justify-center rounded-md text-white disabled:opacity-40 shrink-0"
              style={{ background: C.copper }}
              data-testid="button-send-assistant"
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
        aria-label={w("Ouvrir le mini-assistant Somiren", "Open Somiren mini-assistant")}
        className="relative inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02]"
        style={{ background: "#0c2a20", border: "1px solid rgba(255,255,255,0.18)" }}
        data-testid="button-toggle-assistant"
      >
        <Bot size={18} aria-hidden="true" />
        <span className="hidden sm:inline">{w("Assistant Somiren", "Somiren Assistant")}</span>
        {totalPendingBadge > 0 && (
          <span
            className="inline-flex min-w-[20px] h-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white"
            style={{ background: C.copper }}
            data-testid="badge-assistant-pending"
          >
            {totalPendingBadge > 99 ? "99+" : totalPendingBadge}
          </span>
        )}
      </button>
    </div>
  );
}
