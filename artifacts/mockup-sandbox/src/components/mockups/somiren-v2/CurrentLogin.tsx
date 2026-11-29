import "./_group.css";
import { LanguageProvider } from "./_shared/LanguageContext";
import CollaboratorLogin from "./_source/pages/workspace/CollaboratorLogin";

export function CurrentLogin() {
  return (
    <LanguageProvider>
      <div className="mockup-somiren-v2 min-h-screen">
        <CollaboratorLogin />
      </div>
    </LanguageProvider>
  );
}
