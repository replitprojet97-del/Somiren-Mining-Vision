import { Bell, BriefcaseBusiness, CalendarDays, CheckSquare, ChevronDown, ClipboardList, FileText, Folder, LayoutDashboard, LockKeyhole, MessageSquare, NotebookPen, ShieldCheck, UserRound, Video, WalletCards } from "lucide-react";
import { LanguageProvider, useLang } from "./_shared/LanguageContext";
import { LanguageSwitch, RefonteBrand } from "./_shared/refonte/Chrome";
import "./_shared/refonte/refonte.css";

function EspaceContent() {
  const { lang } = useLang();
  const en = lang === "en";
  const c = (fr: string, english: string) => en ? english : fr;
  const nav = [
    { label: c("Tableau de bord", "Dashboard"), href: "/espace-collaborateur", icon: LayoutDashboard },
    { label: c("Mes dossiers", "My cases"), href: "/espace-collaborateur/cases", icon: Folder },
    { label: c("Mes tâches", "My tasks"), href: "/espace-collaborateur/tasks", icon: CheckSquare },
    { label: c("Demandes exécutives", "Executive requests"), href: "/espace-collaborateur/requests", icon: BriefcaseBusiness },
    { label: c("Documents reçus", "Received documents"), href: "/espace-collaborateur/documents", icon: FileText },
    { label: c("Agenda & Réunions", "Calendar & meetings"), href: "/espace-collaborateur/agenda", icon: CalendarDays },
    { label: c("Visioconférences", "Video conferences"), href: "/espace-collaborateur/video", icon: Video },
    { label: c("Messages & Audios", "Messages & audio"), href: "/espace-collaborateur/comms", icon: MessageSquare },
    { label: c("Notifications", "Notifications"), href: "/espace-collaborateur/notifications", icon: Bell },
    { label: c("Finances & arriérés", "Finance & arrears"), href: "/espace-collaborateur/finance", icon: WalletCards },
    { label: c("Notes stratégiques", "Strategic notes"), href: "/espace-collaborateur/notes", icon: NotebookPen },
    { label: c("Mon profil", "My profile"), href: "/espace-collaborateur/profile", icon: UserRound },
    { label: c("Sécurité & Sessions", "Security & sessions"), href: "/espace-collaborateur/security", icon: ShieldCheck },
    { label: c("Aide & Support", "Help & support"), href: "/espace-collaborateur/support", icon: ClipboardList },
  ];
  const actionGroups = [
    { title: c("À traiter", "Your work"), note: c("Travail et dossiers", "Work and cases"), keys: [1, 2, 3] },
    { title: c("Échanger", "Collaborate"), note: c("Documents, calendrier et échanges", "Documents, calendar and communication"), keys: [4, 5, 6, 7, 8] },
    { title: c("Gérer mon espace", "Manage your space"), note: c("Informations de compte et préférences", "Account information and preferences"), keys: [9, 10, 11, 12, 13] },
  ];
  const shortcuts = [
    { key: 2, hint: c("Travail attribué", "Assigned work") },
    { key: 4, hint: c("Documents personnels", "Personal documents") },
    { key: 3, hint: c("Suivi des demandes", "Request tracking") },
    { key: 8, hint: c("Alertes et mises à jour", "Alerts and updates") },
  ];
  const Action = ({ index, hint }: { index: number; hint?: string }) => {
    const item = nav[index];
    const Icon = item.icon;
    return <a className="refonte-action" href={item.href}><span className="refonte-action-icon"><Icon size={16} /></span><span><strong>{item.label}</strong><small>{hint || c("Ouvrir cette rubrique", "Open this section")}</small></span></a>;
  };
  return <div className="somiren-refonte refonte-workspace">
    <header className="refonte-workspace-head"><div className="refonte-wrap refonte-header-inner"><RefonteBrand /><div className="refonte-top-actions"><LanguageSwitch /><a href="/">↗ {c("Site public", "Public site")}</a></div></div></header>
    <div className="refonte-workspace-layout">
      <aside className="refonte-workspace-rail" aria-label={c("Navigation de l’espace collaborateur", "Collaborator workspace navigation")}>
        <span>{c("ESPACE COLLABORATEUR", "COLLABORATOR SPACE")}</span><nav>
          <div className="rail-group">{c("VUE GÉNÉRALE", "OVERVIEW")}</div>
          {nav.slice(0, 1).map(item => { const Icon = item.icon; return <a key={item.href} aria-current="page" href={item.href}><Icon size={15} />{item.label}</a>; })}
          <div className="rail-group">{c("ORGANISER LE TRAVAIL", "WORK")}</div>
          {nav.slice(1, 4).map(item => { const Icon = item.icon; return <a key={item.href} href={item.href}><Icon size={15} />{item.label}</a>; })}
          <div className="rail-group">{c("COLLABORER", "COLLABORATION")}</div>
          {nav.slice(4, 9).map(item => { const Icon = item.icon; return <a key={item.href} href={item.href}><Icon size={15} />{item.label}</a>; })}
          <div className="rail-group">{c("MON ESPACE", "MY ACCOUNT")}</div>
          {nav.slice(9).map(item => { const Icon = item.icon; return <a key={item.href} href={item.href}><Icon size={15} />{item.label}</a>; })}
        </nav>
        <div className="refonte-workspace-rail-note"><strong>{c("Session non établie", "No active session")}</strong>{c("Les données personnelles sont indisponibles avant la connexion.", "Personal account data is unavailable until sign-in.")}</div>
      </aside>
      <main className="refonte-workspace-main">
        <div className="refonte-workspace-title"><div><span className="refonte-eyebrow">SOMIREN · {c("ESPACE COLLABORATEUR", "COLLABORATOR SPACE")}</span><h1 className="refonte-serif">{c("Point de départ.", "Your starting point.")}</h1><p>{c("Choisissez votre prochaine action de travail.", "Choose your next work action.")}</p></div><a className="refonte-button" href="/sign-in">{c("Se connecter", "Sign in")}<LockKeyhole size={14} /></a></div>
        <div className="refonte-session-banner" role="status"><LockKeyhole size={18} /><div><strong>{c("Espace non connecté", "Workspace not connected")}</strong><span>{c("Connectez-vous pour consulter vos tâches, documents et informations de compte.", "Sign in to view your tasks, documents and account information.")}</span></div></div>
        <section className="refonte-workspace-section" aria-labelledby="quick-title"><div className="refonte-workspace-section-head"><h2 id="quick-title">{c("Accès rapides", "Quick access")}</h2><span>{c("Choisir une destination", "Choose a destination")}</span></div><div className="refonte-action-grid">{shortcuts.map(item => <Action key={item.key} index={item.key} hint={item.hint} />)}</div></section>
        <section className="refonte-workspace-section" aria-labelledby="work-title"><div className="refonte-workspace-section-head"><h2 id="work-title">{c("Parcours de travail", "Work pathways")}</h2><span>{c("Rubriques disponibles", "Available sections")}</span></div>
          <div className="refonte-workspace-more">{actionGroups.map((group, i) => <details key={group.title} open={i === 0}><summary><strong>{group.title}</strong><span>{group.note}</span><ChevronDown size={16} /></summary><div className="refonte-workspace-detail">{group.keys.map(key => <Action key={key} index={key} />)}</div></details>)}</div>
        </section>
        <section className="refonte-workspace-section" aria-labelledby="help-title"><div className="refonte-workspace-section-head"><h2 id="help-title">{c("Besoin d’aide ?", "Need help?")}</h2></div><div className="refonte-action-grid"><Action index={13} hint={c("Assistance pour les rubriques de l’espace", "Help with workspace sections")} /><a className="refonte-action" href="/sign-in"><span className="refonte-action-icon"><LockKeyhole size={16} /></span><span><strong>{c("Accès sécurisé", "Secure access")}</strong><small>{c("Ouvrir le portail officiel", "Open the official sign-in portal")}</small></span></a></div></section>
      </main>
    </div>
    <nav className="refonte-workspace-mobilebar" aria-label={c("Accès rapides", "Quick access")}><a href="/espace-collaborateur"><LayoutDashboard size={17} />{c("Départ", "Home")}</a><a href="/espace-collaborateur/tasks"><CheckSquare size={17} />{c("Tâches", "Tasks")}</a><a href="/espace-collaborateur/documents"><FileText size={17} />{c("Documents", "Files")}</a><a href="/sign-in"><LockKeyhole size={17} />{c("Connexion", "Sign in")}</a></nav>
  </div>;
}
export function RefonteEspace() { return <LanguageProvider><EspaceContent /></LanguageProvider>; }
