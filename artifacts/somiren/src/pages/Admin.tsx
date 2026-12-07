import { useState, useEffect } from "react";
import { Redirect } from "wouter";
import AdminShell from "./admin/AdminShell";
import { useWorkspaceAuth } from "@/contexts/WorkspaceAuthContext";
import { canAccessAdministration } from "@/lib/private-entry";

export default function AdminPage() {
  const [error, setError] = useState<string | null>(null);
  const { profile, isLoading, logout, refresh } = useWorkspaceAuth();

  useEffect(() => {
    const onUnauth = () => { void refresh(); };
    window.addEventListener("admin:unauthorized", onUnauth);
    return () => window.removeEventListener("admin:unauthorized", onUnauth);
  }, [refresh]);

  const handleLogout = async () => {
    setError(null);
    try { await logout(); }
    catch { setError("La déconnexion n’a pas pu être confirmée. Réessayez."); }
  };

  if (isLoading && !profile) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-500 font-sans text-sm">Chargement...</div>;
  }

  if (!profile) return <Redirect to="/sign-in" />;
  if (!canAccessAdministration(profile)) return <Redirect to="/espace-collaborateur" />;

  return <>{error && <div role="alert" className="fixed bottom-4 left-4 z-[100] rounded-md border border-red-200 bg-white p-4 text-sm text-red-800 shadow">{error}</div>}<AdminShell profile={profile} onLogout={handleLogout} /></>;
}
