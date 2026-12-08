import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { X, ChevronRight, ChevronLeft, LogOut, Menu, Bell, ShieldCheck, ChevronDown, Volume2, VolumeX } from "lucide-react";
import { C, logoPath } from "./shared";
import { workspaceRoleLabel } from "@/lib/workspace-role";
import { useSoundPreference } from "@/lib/notification-sound";

export function Sidebar({ nav, active, setActive, collapsed, setCollapsed, mobileOpen, setMobileOpen, onLogout }: any) {
  return (
    <>
      {mobileOpen && <div className="fixed inset-0 bg-[#0E2233]/50 z-30 md:hidden" onClick={() => setMobileOpen(false)} aria-hidden />}
      <aside aria-label="Navigation de l’administration" className={`fixed inset-y-0 left-0 md:relative md:inset-auto shrink-0 z-40 h-[100dvh] flex flex-col transition-transform md:transition-[width] duration-200 ${mobileOpen ? "visible translate-x-0" : "invisible md:visible -translate-x-full md:translate-x-0"} ${collapsed ? "md:w-[76px]" : "md:w-[264px] 2xl:w-[288px]"} w-[280px]`} style={{ background: C.navy }}>
        <div className="flex items-center gap-3 px-5 h-16 shrink-0" style={{ borderBottom: `1px solid ${C.navyLine}` }}>
          <div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 bg-white/10 p-1">
            <img src={logoPath} alt="" className="w-full h-full object-contain" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-white text-sm font-bold leading-tight truncate tracking-[0.18em]">SOMIREN</p>
              <p className="text-[10.5px] leading-tight truncate uppercase tracking-[0.2em]" style={{ color: "#8FA6B8" }}>Administration</p>
            </div>
          )}
          <button type="button" aria-label="Fermer le menu" className="ml-auto md:hidden p-2 -mr-2 rounded-md hover:bg-white/10" onClick={() => setMobileOpen(false)}><X size={18} color="#C9D6DF" /></button>
        </div>
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5 custom-scrollbar">
          {nav.map((item: any) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button type="button" key={item.id} onClick={() => { setActive(item.id); setMobileOpen(false); }} aria-current={isActive ? "page" : undefined} aria-label={collapsed ? item.label : undefined} data-testid={`nav-${item.id}`}
                className="adm-nav-item w-full flex items-center gap-3 px-3 min-h-[40px] rounded-md text-[13.5px]" style={{ background: isActive ? C.navySoft : "transparent", color: isActive ? "white" : "#AFC0CC", fontWeight: isActive ? 600 : 500, boxShadow: isActive ? `inset 3px 0 0 ${C.accent}` : "none" }} title={collapsed ? item.label : undefined}>
                <Icon size={17} className="shrink-0" aria-hidden />
                {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                {item.badge > 0 && <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-full text-white shrink-0 tabular-nums" style={{ background: C.accent }} aria-label={`${item.badge} non lues`} data-testid={`badge-${item.id}`}>{item.badge > 99 ? "99+" : item.badge}</span>}
              </button>
            );
          })}
        </nav>
        <div className="px-3 py-3 space-y-1.5" style={{ borderTop: `1px solid ${C.navyLine}` }}>
          {!collapsed && <div className="flex items-center gap-2 px-2 text-[12.5px]" style={{ color: "#CFE0D2" }}><span className="w-2 h-2 rounded-full" style={{ background: "#3FA66C" }} aria-hidden /> Session admin active</div>}
          <button type="button" onClick={onLogout} aria-label="Déconnexion" className="w-full flex items-center gap-2 px-3 min-h-[40px] rounded-md text-sm hover:bg-white/10 transition-colors" style={{ color: "#E2B7AE", background: "rgba(255,255,255,0.04)" }}>
            <LogOut size={16} aria-hidden /> {!collapsed && "Déconnexion"}
          </button>
        </div>
        <button type="button" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Déplier la navigation" : "Replier la navigation"} aria-expanded={!collapsed} className="hidden md:flex items-center justify-center h-7 w-7 rounded-full absolute -right-3.5 top-[76px] shadow-md hover:scale-105 transition-transform" style={{ background: C.accent, color: "white", zIndex: 50, border: "2px solid white" }}>
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </aside>
    </>
  );
}

export function Topbar({ onOpenMobile, label, profile, unread = 0, onNavigate, onLogout }: any) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [soundEnabled, toggleSound] = useSoundPreference();
  const [, setLocation] = useLocation();
  const wrapRef = useRef<HTMLDivElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);
  const initials = profile?.fullName?.split(" ").filter(Boolean).map((n: string) => n[0]).slice(0, 2).join("").toUpperCase() || "A";

  useEffect(() => {
    if (!menuOpen) return;
    firstItemRef.current?.focus();
    const onDown = (e: MouseEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setMenuOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [menuOpen]);

  return (
    <header className="h-16 flex items-center justify-between gap-3 px-3 md:px-6 shrink-0 bg-white" style={{ borderBottom: `1px solid ${C.line}` }}>
      <div className="flex items-center gap-2 min-w-0">
        <button type="button" aria-label="Ouvrir le menu" className="md:hidden p-2.5 -ml-1 rounded-md hover:bg-gray-100" onClick={onOpenMobile}><Menu size={20} color={C.ink} /></button>
        <div className="min-w-0">
          <p className="hidden sm:block text-[10.5px] uppercase tracking-[0.18em] font-semibold" style={{ color: C.accent }}>Direction générale</p>
          <h1 className="text-[16px] font-bold truncate leading-tight" style={{ color: C.ink }}>{label}</h1>
        </div>
      </div>
      <div className="flex items-center gap-1.5 md:gap-3">
        <button
          type="button"
          onClick={toggleSound}
          data-testid="button-admin-toggle-sound"
          aria-label={soundEnabled ? "Couper le son des notifications" : "Activer le son des notifications"}
          title={soundEnabled ? "Sons de notification activés" : "Sons de notification coupés"}
          className="p-2 rounded-md hover:bg-gray-100 transition-colors"
        >
          {soundEnabled ? <Volume2 size={18} color={C.ink} /> : <VolumeX size={18} color={C.inkSoft} />}
        </button>
        {profile?.role === "ADMIN" && <button type="button" onClick={() => onNavigate?.("notifications")} data-testid="button-topbar-notifications"
          aria-label={unread > 0 ? `Notifications : ${unread} non lues` : "Notifications"}
          className="relative p-2.5 rounded-md hover:bg-[#F5F1EF] transition-colors">
          <Bell size={19} color={C.inkSoft} aria-hidden />
          {unread > 0 && <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center tabular-nums" style={{ background: C.accent, border: "2px solid white" }} aria-hidden>{unread > 99 ? "99+" : unread}</span>}
        </button>}
        <div className="relative" ref={wrapRef}>
          <button type="button" onClick={() => setMenuOpen(o => !o)} aria-haspopup="menu" aria-expanded={menuOpen} data-testid="button-profile-menu"
            className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-md hover:bg-[#F5F1EF] transition-colors">
            <span className="w-9 h-9 rounded-full flex items-center justify-center text-white text-[13px] font-bold" style={{ background: C.accent }} aria-hidden>{initials}</span>
            <span className="hidden md:block text-left leading-tight">
              <span className="block text-[13px] font-semibold" style={{ color: C.ink }}>{profile?.fullName || "Administrateur"}</span>
              <span className="block text-[11.5px]" style={{ color: C.inkSoft }}>{profile?.role ? workspaceRoleLabel(profile.role, "fr") : "Administration"}</span>
            </span>
            <ChevronDown size={14} color={C.inkSoft} aria-hidden className={`hidden md:block transition-transform ${menuOpen ? "rotate-180" : ""}`} />
          </button>
          {menuOpen && (
            <div role="menu" aria-label="Compte" className="adm-menu absolute right-0 mt-2 w-64 bg-white rounded-lg z-50 overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
              <div className="px-4 py-3" style={{ borderBottom: `1px solid ${C.line}`, background: "#FAF7F6" }}>
                <p className="text-[13px] font-semibold truncate" style={{ color: C.ink }}>{profile?.fullName || "Administrateur"}</p>
                {profile?.email && <p className="text-[12px] truncate" style={{ color: C.inkSoft }}>{profile.email}</p>}
              </div>
              <button ref={firstItemRef} type="button" role="menuitem" onClick={() => { setMenuOpen(false); setLocation("/espace-collaborateur/security"); }} data-testid="menu-personal-security"
                className="adm-menu-item w-full flex items-center gap-2.5 px-4 py-2.5 text-[13px] text-left" style={{ color: C.ink }}>
                <ShieldCheck size={15} aria-hidden style={{ color: C.accent }} /> Ma sécurité (double authentification)
              </button>
              {profile?.role === "ADMIN" && <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onNavigate?.("security"); }} data-testid="menu-admin-security"
                className="adm-menu-item w-full flex items-center gap-2.5 px-4 py-2.5 text-[13px] text-left" style={{ color: C.ink }}>
                <ShieldCheck size={15} aria-hidden style={{ color: C.inkSoft }} /> Sécurité de la plateforme
              </button>}
              <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onLogout?.(); }} data-testid="menu-logout"
                className="adm-menu-item w-full flex items-center gap-2.5 px-4 py-2.5 text-[13px] text-left" style={{ color: C.red, borderTop: `1px solid ${C.line}` }}>
                <LogOut size={15} aria-hidden /> Déconnexion
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
