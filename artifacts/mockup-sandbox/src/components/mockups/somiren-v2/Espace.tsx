import { useEffect, useState } from "react";
import { ArrowRight, Bell, BriefcaseBusiness, CalendarDays, CheckSquare, ChevronRight, ClipboardList, FileText, Folder, LayoutDashboard, LockKeyhole, Menu, MessageSquare, NotebookPen, ShieldCheck, UserRound, Video, WalletCards, X } from "lucide-react";
import { LanguageProvider, useLang } from "./_shared/LanguageContext";
import { Brand, LanguageMenu } from "./_shared/v2/Chrome";
import "./_shared/v2/theme.css";

function EspaceContent() {
  const { lang } = useLang();
  const english = lang === "en";
  const [mobileOpen, setMobileOpen] = useState(false);
  const copy = (fr: string, en: string) => english ? en : fr;
  const navGroups = [
    {
      title: copy("VUE GÉNÉRALE", "OVERVIEW"),
      links: [
        { label: copy("Tableau de bord", "Dashboard"), href: "/espace-collaborateur", icon: LayoutDashboard, active: true },
      ],
    },
    {
      title: copy("SUIVI DU TRAVAIL", "WORK"),
      links: [
        { label: copy("Mes dossiers", "My cases"), href: "/espace-collaborateur/cases", icon: Folder },
        { label: copy("Mes tâches", "My tasks"), href: "/espace-collaborateur/tasks", icon: CheckSquare },
        { label: copy("Demandes exécutives", "Executive requests"), href: "/espace-collaborateur/requests", icon: BriefcaseBusiness },
      ],
    },
    {
      title: copy("COLLABORATION", "COLLABORATION"),
      links: [
        { label: copy("Documents reçus", "Received documents"), href: "/espace-collaborateur/documents", icon: FileText },
        { label: copy("Agenda & Réunions", "Calendar & meetings"), href: "/espace-collaborateur/agenda", icon: CalendarDays },
        { label: copy("Visioconférences", "Video conferences"), href: "/espace-collaborateur/video", icon: Video },
        { label: copy("Messages & Audios", "Messages & audio"), href: "/espace-collaborateur/comms", icon: MessageSquare },
        { label: copy("Notifications", "Notifications"), href: "/espace-collaborateur/notifications", icon: Bell },
      ],
    },
    {
      title: copy("MON ESPACE", "MY ACCOUNT"),
      links: [
        { label: copy("Finances & arriérés", "Finance & arrears"), href: "/espace-collaborateur/finance", icon: WalletCards },
        { label: copy("Notes stratégiques", "Strategic notes"), href: "/espace-collaborateur/notes", icon: NotebookPen },
        { label: copy("Mon profil", "My profile"), href: "/espace-collaborateur/profile", icon: UserRound },
        { label: copy("Sécurité & Sessions", "Security & sessions"), href: "/espace-collaborateur/security", icon: ShieldCheck },
      ],
    },
  ];
  const shortcuts = [
    { label: copy("Mes tâches", "My tasks"), hint: copy("Travail attribué", "Assigned work"), href: "/espace-collaborateur/tasks", icon: CheckSquare },
    { label: copy("Documents reçus", "Received documents"), hint: copy("Documents personnels", "Personal documents"), href: "/espace-collaborateur/documents", icon: FileText },
    { label: copy("Demandes exécutives", "Executive requests"), hint: copy("Suivi des demandes", "Request tracking"), href: "/espace-collaborateur/requests", icon: BriefcaseBusiness },
    { label: copy("Notifications", "Notifications"), hint: copy("Vos notifications", "Your notifications"), href: "/espace-collaborateur/notifications", icon: Bell },
  ];
  const closeMenu = () => setMobileOpen(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const unavailable = copy(
    "Connectez-vous pour consulter les informations de votre compte.",
    "Sign in to view information from your account.",
  );
  const Panel = ({ title, href, icon: Icon, text, note }: {
    title: string;
    href: string;
    icon: typeof FileText;
    text: string;
    note?: string;
  }) => <section className="v2-dashboard-panel">
    <div className="v2-panel-heading">
      <div className="v2-panel-title"><span><Icon size={16} /></span><h2>{title}</h2></div>
      <a href={href}>{copy("Ouvrir", "Open")} <ArrowRight size={12} /></a>
    </div>
    <div className="v2-panel-state">
      <p>{text}</p>
      <a href={href}>{copy("Accéder à la rubrique", "Open section")} <ChevronRight size={13} /></a>
    </div>
    {note && <p className="v2-panel-footnote">{note}</p>}
  </section>;

  return <div className="somiren-v2">
    {mobileOpen && <button className="v2-app-scrim" type="button" aria-label={copy("Fermer la navigation", "Close navigation")} onClick={closeMenu} />}
    <div className="v2-app-shell">
      <aside className={`v2-app-sidebar${mobileOpen ? " open" : ""}`} id="workspace-navigation" aria-label={copy("Navigation de l’espace collaborateur", "Collaborator workspace navigation")} aria-modal={mobileOpen || undefined} role={mobileOpen ? "dialog" : undefined}>
        <div className="v2-app-sidebar-head">
          <Brand />
          <div className="v2-app-label">{copy("ESPACE COLLABORATEUR", "COLLABORATOR SPACE")}</div>
        </div>
        <nav className="v2-app-nav">
          {navGroups.map(group => <div className="v2-app-nav-group" key={group.title}>
            <span className="v2-app-nav-title">{group.title}</span>
            {group.links.map(link => {
              const Icon = link.icon;
              return <a key={link.href} href={link.href} aria-current={"active" in link && link.active ? "page" : undefined} onClick={closeMenu}>
                <Icon size={15} aria-hidden="true" /><span>{link.label}</span>
              </a>;
            })}
          </div>)}
          <div className="v2-app-nav-group">
            <span className="v2-app-nav-title">{copy("ASSISTANCE", "SUPPORT")}</span>
            <a href="/espace-collaborateur/support" onClick={closeMenu}><ClipboardList size={15} aria-hidden="true" /><span>{copy("Aide & Support", "Help & support")}</span></a>
          </div>
        </nav>
        <div className="v2-app-sidebar-bottom">
          <div className="v2-app-disconnect"><i aria-hidden="true" /><span>{copy("Session non établie · données personnelles indisponibles", "No active session · personal data unavailable")}</span></div>
          <a href="/" onClick={closeMenu}>{copy("Retour au site public", "Return to public site")} <ArrowRight size={12} /></a>
        </div>
      </aside>

      <div className="v2-app-main">
        <header className="v2-app-topbar">
          <div className="v2-app-context">
            <button className="v2-app-menu-button" type="button" aria-label={mobileOpen ? copy("Fermer le menu", "Close menu") : copy("Ouvrir le menu", "Open menu")} aria-expanded={mobileOpen} aria-controls="workspace-navigation" onClick={() => setMobileOpen(!mobileOpen)}>
              {mobileOpen ? <X size={17} /> : <Menu size={17} />}
            </button>
            <span>{copy("Espace collaborateur", "Collaborator space")}</span><ChevronRight size={12} /><strong>{copy("Tableau de bord", "Dashboard")}</strong>
          </div>
          <Brand />
          <div className="v2-app-top-actions">
            <button className="v2-app-menu-button" type="button" aria-label={mobileOpen ? copy("Fermer le menu", "Close menu") : copy("Ouvrir le menu", "Open menu")} aria-expanded={mobileOpen} aria-controls="workspace-navigation" onClick={() => setMobileOpen(!mobileOpen)}>
              {mobileOpen ? <X size={17} /> : <Menu size={17} />}
            </button>
            <a className="v2-app-icon-link" href="/espace-collaborateur/notifications" aria-label={copy("Notifications", "Notifications")}><Bell size={16} /></a>
            <a className="v2-app-icon-link" href="/espace-collaborateur/profile" aria-label={copy("Mon profil", "My profile")}><UserRound size={16} /></a>
            <LanguageMenu />
          </div>
        </header>

        <main className="v2-app-content">
          <div className="v2-app-heading">
            <div><span className="v2-eyebrow">{copy("SOMIREN · ESPACE COLLABORATEUR", "SOMIREN · COLLABORATOR SPACE")}</span><h1 className="v2-display">{copy("Tableau de bord", "Dashboard")}</h1><p>{copy("Vos outils de travail, réunis au même endroit.", "Your work tools, brought together.")}</p></div>
            <a className="v2-button" href="/sign-in">{copy("Se connecter", "Sign in")} <LockKeyhole size={14} /></a>
          </div>

          <div className="v2-data-banner" role="status">
            <LockKeyhole size={16} aria-hidden="true" />
            <div><strong>{copy("Espace non connecté", "Workspace not connected")}</strong><span>{copy("Les données de compte apparaîtront après votre connexion sécurisée.", "Account data will be available after secure sign-in.")}</span></div>
          </div>

          <nav className="v2-dash-shortcuts" aria-label={copy("Accès rapides", "Quick access")}>
            {shortcuts.map(shortcut => {
              const Icon = shortcut.icon;
              return <a className="v2-dash-shortcut" href={shortcut.href} key={shortcut.href}>
                <span><Icon size={16} /></span><span><strong>{shortcut.label}</strong><small>{shortcut.hint}</small></span>
              </a>;
            })}
          </nav>

          <div className="v2-dashboard-grid">
            <div className="v2-dashboard-primary">
              <Panel title={copy("Documents reçus", "Received documents")} href="/espace-collaborateur/documents" icon={FileText} text={unavailable} />
              <Panel title={copy("Mes tâches", "My tasks")} href="/espace-collaborateur/tasks" icon={CheckSquare} text={copy("Les tâches qui vous sont attribuées seront présentées ici.", "Tasks assigned to you will appear here.")} />
              <Panel title={copy("Demandes exécutives", "Executive requests")} href="/espace-collaborateur/requests" icon={BriefcaseBusiness} text={copy("Retrouvez ici les demandes relevant de votre espace.", "Requests for your workspace are available here.")} />
            </div>
            <aside className="v2-dashboard-rail" aria-label={copy("Informations du tableau de bord", "Dashboard information")}>
              <Panel title={copy("Notifications", "Notifications")} href="/espace-collaborateur/notifications" icon={Bell} text={copy("Vos notifications seront consultables après connexion.", "Your notifications will be available after sign-in.")} />
              <section className="v2-dashboard-panel">
                <div className="v2-panel-heading"><div className="v2-panel-title"><span><WalletCards size={16} /></span><h2>{copy("Finances & arriérés", "Finance & arrears")}</h2></div><a href="/espace-collaborateur/finance">{copy("Ouvrir", "Open")} <ArrowRight size={12} /></a></div>
                <div className="v2-mini-finance">
                  <div><span>{copy("Informations financières", "Financial information")}</span><strong>{copy("Après connexion", "After sign-in")}</strong></div>
                  <div><span>{copy("Arriérés", "Arrears")}</span><strong>{copy("Après connexion", "After sign-in")}</strong></div>
                </div>
              </section>
              <Panel title={copy("Agenda & Réunions", "Calendar & meetings")} href="/espace-collaborateur/agenda" icon={CalendarDays} text={copy("Consultez votre agenda et les réunions après connexion.", "View your calendar and meetings after sign-in.")} />
              <Panel title={copy("Visioconférences", "Video conferences")} href="/espace-collaborateur/video" icon={Video} text={copy("Vos réunions accessibles apparaîtront dans cette rubrique.", "Your available meetings will appear in this section.")} />
            </aside>
          </div>
          <div className="v2-app-bottom-links">
            <a href="/espace-collaborateur/cases"><Folder size={14} />{copy("Mes dossiers", "My cases")}</a>
            <a href="/espace-collaborateur/comms"><MessageSquare size={14} />{copy("Messages & Audios", "Messages & audio")}</a>
            <a href="/espace-collaborateur/notes"><NotebookPen size={14} />{copy("Notes stratégiques", "Strategic notes")}</a>
            <a href="/espace-collaborateur/security"><ShieldCheck size={14} />{copy("Sécurité & Sessions", "Security & sessions")}</a>
          </div>
        </main>
      </div>
    </div>
  </div>;
}

export function Espace() {
  return <LanguageProvider><EspaceContent /></LanguageProvider>;
}
