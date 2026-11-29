import "./_group.css";
import { LanguageProvider } from "./_shared/LanguageContext";
import Home from "./_source/pages/Home";

export function CurrentHome() {
  return (
    <LanguageProvider>
      <Home />
    </LanguageProvider>
  );
}
