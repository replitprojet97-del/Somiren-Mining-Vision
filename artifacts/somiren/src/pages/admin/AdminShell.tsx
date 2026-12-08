import { useState, useEffect, useRef } from "react";
import { useLocation, useSearch } from "wouter";
import { Home, Users, Folder, FileText, Briefcase, Calendar, Shield, Activity, Lock, Package, MessageSquare, Bell, Wallet, CheckSquare } from "lucide-react";
import { Sidebar, Topbar } from "./layout";
import { C } from "./shared";
import "./admin-ui.css";
import { playNotificationSound } from "@/lib/notification-sound";
import { useSeenIds } from "@/lib/seen-items";
import AdminAssistant from "./AdminAssistant";
import DashboardView from "./DashboardView";
import UsersView from "./UsersView";
import CasesView from "./CasesView";
import SendDocumentView from "./SendDocumentView";
import RequestsView from "./RequestsView";
import MeetingsView from "./MeetingsView";
import PermissionsView from "./PermissionsView";
import ActivityView from "./ActivityView";
import SecurityView from "./SecurityView";
import CommunicationsView from "./CommunicationsView";
import { useAdminNotifications, useAdminConversations } from "@/hooks/use-workspace";
import NotificationsView from "./NotificationsView";
import PayrollView from "./PayrollView";
import TasksView from "./TasksView";
import ShipmentsView from "./ShipmentsView";
import AdminDocumentWorkspace from "./AdminDocumentWorkspace";

const NAV = [
  { id: "dashboard", label: "Tableau de bord", icon: Home },
  { id: "users", label: "Collaborateurs", icon: Users },
  { id: "cases", label: "Dossiers", icon: Folder },
  { id: "tasks", label: "Tâches", icon: CheckSquare },
  { id: "documents", label: "Documents", icon: FileText },
  { id: "requests", label: "Demandes de la Direction", icon: Briefcase },
  { id: "meetings", label: "Réunions", icon: Calendar },
  { id: "conversations", label: "Conversations", icon: MessageSquare },
  { id: "payroll", label: "Paie & Arriérés", icon: Wallet },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "shipments", label: "Suivi des envois", icon: Package },
  { id: "permissions", label: "Rôles & Permissions", icon: Shield },
  { id: "activity", label: "Journal d'activité", icon: Activity },
  { id: "security", label: "Sécurité", icon: Lock },
];

export default function AdminShell({ profile, onLogout }: any) {
  const confidential = profile.role === "ADMIN";
  const allowedNav = confidential ? NAV : NAV.filter(n => n.id === "permissions" || (n.id === "users" && profile.permissions.includes("MANAGE_USERS")));
  const initialView = allowedNav[0]?.id || "permissions";
  const notifs = useAdminNotifications(confidential);
  const adminConvs = useAdminConversations();
  const seenAdminConvs = useSeenIds("admin_conversations", profile?.id);
  const unread = (notifs.data || []).filter((n: any) => !n.isRead).length;
  const seenAdminNotifIdsRef = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!notifs.data) return;
    const ids = new Set<number>((notifs.data as any[]).map(n => Number(n.id)));
    if (seenAdminNotifIdsRef.current === null) {
      seenAdminNotifIdsRef.current = ids;
      return;
    }
    const hasNewUnread = (notifs.data as any[]).some(n => !n.isRead && !seenAdminNotifIdsRef.current!.has(Number(n.id)));
    seenAdminNotifIdsRef.current = ids;
    if (hasNewUnread) {
      playNotificationSound("notification");
    }
  }, [notifs.data]);
  const search = useSearch();
  const [, setLocation] = useLocation();
  const [active, setActiveState] = useState(initialView);
  const unseenConvs = active === "conversations"
    ? 0
    : ((adminConvs.data || []) as any[]).filter(item => {
        const c = item.conversation || item;
        const stamp = `${c.id}:${c.updatedAt || c.createdAt || ""}`;
        return !seenAdminConvs.has(stamp);
      }).length;
  const nav = allowedNav.map(n =>
    n.id === "notifications" ? { ...n, badge: unread } :
    n.id === "conversations" ? { ...n, badge: unseenConvs } :
    n,
  );
  useEffect(() => {
    const view = new URLSearchParams(search).get("view") || initialView;
    setActiveState(allowedNav.some(item => item.id === view) ? view : initialView);
  }, [search, initialView, confidential, profile.permissions]);
  const setActive = (view: string, extraQuery?: string) => {
    if (allowedNav.some(n => n.id === view)) {
      setActiveState(view);
      setLocation(`/admin?view=${view}${extraQuery ? `&${extraQuery}` : ""}`);
    }
  };
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderContent = () => {
    switch (active) {
      case "dashboard": return <DashboardView go={setActive} />;
      case "users": return <UsersView currentUserId={profile?.id} />;
      case "cases": return <CasesView />;
      case "tasks": return <TasksView />;
      case "documents": return <AdminDocumentWorkspace SendDocumentView={SendDocumentView} />;
      case "requests": return <RequestsView />;
      case "meetings": return <MeetingsView />;
      case "conversations": return <CommunicationsView />;
      case "payroll": return <PayrollView />;
      case "notifications": return <NotificationsView />;
      case "shipments": return <ShipmentsView />;
      case "permissions": return <PermissionsView canEdit={confidential || (profile.permissions.includes("MANAGE_USERS") && profile.permissions.includes("MANAGE_PERMISSIONS"))} />;
      case "activity": return <ActivityView />;
      case "security": return <SecurityView />;
      default: return <DashboardView go={setActive} />;
    }
  };

  return (
    <div className="adm-root flex h-[100dvh] w-full font-sans" style={{ background: C.bg, color: C.ink }}>
      <Sidebar 
        nav={nav}
        active={active} 
        setActive={setActive} 
        collapsed={collapsed} 
        setCollapsed={setCollapsed} 
        mobileOpen={mobileOpen} 
        setMobileOpen={setMobileOpen} 
        onLogout={onLogout}
      />
      <div className="flex-1 flex flex-col min-w-0 h-[100dvh] overflow-hidden">
        <Topbar 
          onOpenMobile={() => setMobileOpen(true)} 
          label={NAV.find(n => n.id === active)?.label || "Administration"} 
          profile={profile}
          unread={unread}
          onNavigate={setActive}
          onLogout={onLogout}
        />
        <main id="admin-main" className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-6 lg:p-8">
          <div className="adm-content mx-auto pb-24">
            {renderContent()}
          </div>
        </main>
      </div>
      {confidential && (
        <AdminAssistant
          key={profile?.id}
          adminName={profile?.fullName || "Direction"}
          onNavigate={setActive}
        />
      )}
    </div>
  );
}
