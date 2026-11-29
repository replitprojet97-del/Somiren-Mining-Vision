import { useState } from "react";
import "./_group.css";
import "./_source/pages/workspace/WorkspaceReference.css";
import { LanguageProvider } from "./_shared/LanguageContext";
import Dashboard from "./_source/pages/workspace/Dashboard";
import { Sidebar, Topbar } from "./_source/pages/workspace/components/Layout";

export function CurrentWorkspace() {
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <LanguageProvider>
      <div className="sr-app mockup-somiren-v2">
        <Topbar onOpenMobile={() => setMobileOpen(open => !open)} mobileOpen={mobileOpen} />
        <div className="sr-workspace">
          <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
          <main className="sr-main">
            <Dashboard />
          </main>
        </div>
      </div>
    </LanguageProvider>
  );
}
