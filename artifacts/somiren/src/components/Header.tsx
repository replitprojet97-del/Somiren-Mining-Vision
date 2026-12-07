import { useEffect, useRef, useState } from "react";
import { Menu, X, ChevronDown, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation, Link } from "wouter";
import { useLang } from "@/contexts/LanguageContext";
import type { Lang } from "@/i18n/translations";
import { useWorkspaceAuth } from "@/contexts/WorkspaceAuthContext";
import { toast } from "sonner";
import { useWorkspaceLocale } from "@/lib/workspace-locale";
import { privateEntry } from "@/lib/private-entry";

const LANGS: { code: Lang; label: string }[] = [
  { code: "fr", label: "FR" },
  { code: "en", label: "EN" },
];

function LangDropdown({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useLang();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const current = LANGS.find((l) => l.code === lang)!;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 font-mono font-semibold tracking-widest border rounded-md transition-colors ${
          open
            ? "border-ochre text-ochre-ink"
            : compact
              ? "border-limestone/30 text-limestone hover:border-ochre hover:text-ochre"
              : "border-foreground/20 text-foreground/80 hover:border-malachite hover:text-malachite"
        } ${compact ? "text-base px-4 py-2" : "text-sm px-3 py-1.5"}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select language"
      >
        {current.label}
        <ChevronDown
          className={`transition-transform duration-200 ${open ? "rotate-180" : ""} ${compact ? "w-4 h-4" : "w-3 h-3"}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 mt-1 w-full min-w-[64px] bg-card border border-border shadow-lg z-50 overflow-hidden rounded-md"
        >
          {LANGS.map((l) => (
            <button
              key={l.code}
              role="option"
              aria-selected={lang === l.code}
              onClick={() => { setLang(l.code); setOpen(false); }}
              className={`w-full text-left px-3 py-2 text-sm font-bold tracking-widest transition-colors ${
                lang === l.code
                  ? "text-malachite bg-sandstone"
                  : "text-foreground/70 hover:text-malachite hover:bg-secondary"
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Header() {
  const { w } = useWorkspaceLocale();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [location, setLocation] = useLocation();
  const { t } = useLang();
  const { profile, logout } = useWorkspaceAuth();
  const isSignedIn = Boolean(profile);

  const handleLogout = async () => {
    try {
      await logout();
      setMobileMenuOpen(false);
      setLocation("/");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : w("Déconnexion impossible.", "Unable to sign out."));
    }
  };

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, target: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    if (target === "/") {
      if (location === "/") window.scrollTo({ top: 0, behavior: "smooth" });
      else setLocation("/");
      return;
    }
    if (target.startsWith("/")) { setLocation(target); return; }
    if (location !== "/") {
      sessionStorage.setItem("somiren:scrollTarget", target);
      setLocation("/");
    } else {
      document.querySelector(target)?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleInvestorClick = () => {
    setMobileMenuOpen(false);
    if (location !== "/") {
      sessionStorage.setItem("somiren:scrollTarget", "#investisseurs");
      setLocation("/");
    } else {
      document.querySelector("#investisseurs")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const navLinks = [
    { name: t.nav.home,       href: "/" },
    { name: t.nav.about,      href: "#apropos" },
    { name: t.nav.activities, href: "#activites" },
    { name: t.nav.projects,   href: "/projets" },
    { name: t.nav.team,       href: "#equipe" },
    { name: t.nav.partners,   href: "#partenaires" },
    { name: t.nav.tracking ?? "Suivi colis", href: "/tracking" },
    { name: t.nav.contact,    href: "/contact" },
  ];

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
        scrolled ? "bg-limestone/95 backdrop-blur-md py-3 shadow-sm border-b border-border" : "bg-limestone/80 backdrop-blur-sm py-4 border-b border-transparent"
      }`}
    >
      <div className="container mx-auto px-4 md:px-8 flex items-center justify-between">
        <Link href="/" className="flex flex-col items-start gap-1 cursor-pointer z-50">
          <div className="flex items-center gap-2.5">
            <span className="grid place-items-center w-8 h-8 rounded-md bg-malachite"><img src="/logo.svg" alt="Somiren Logo" className="w-5 h-5" /></span>
            <span className={`text-xl md:text-2xl font-serif font-semibold tracking-tight ${mobileMenuOpen ? "text-limestone lg:text-foreground" : "text-foreground"}`}>SOMIREN <span className="text-ochre-ink">S.A.</span></span>
          </div>
          <span className="text-[10px] font-mono text-ochre-ink tracking-[0.2em] font-semibold ml-[42px] hidden sm:block uppercase">
            {t.header.tagline}
          </span>
        </Link>

        <button
          className={`lg:hidden z-50 grid place-items-center w-11 h-11 rounded-md ${mobileMenuOpen ? "text-limestone" : "text-foreground"}`}
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Menu"
          aria-expanded={mobileMenuOpen}
          aria-controls="public-navigation"
        >
          {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>

        <nav
          id="public-navigation"
          className={`fixed inset-0 h-dvh overflow-y-auto bg-malachite-deep flex flex-col items-center justify-start px-6 pt-24 pb-8 gap-7 transition-transform duration-300 lg:static lg:h-auto lg:overflow-visible lg:bg-transparent lg:flex-row lg:justify-center lg:p-0 lg:gap-6 xl:gap-7 lg:translate-x-0 lg:visible lg:pointer-events-auto ${
            mobileMenuOpen ? "visible translate-x-0" : "invisible translate-x-full pointer-events-none"
          }`}
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={(e) => handleNav(e, link.href)}
              className="text-2xl font-serif lg:font-sans lg:text-[13px] font-semibold text-limestone lg:text-foreground/80 hover:text-ochre lg:hover:text-malachite transition-colors relative group"
            >
              {link.name}
              <span className="absolute -bottom-1 left-0 h-0.5 w-full origin-left scale-x-0 bg-ochre transition-transform group-hover:scale-x-100" />
            </a>
          ))}

          {/* Mobile: lang dropdown + investor button */}
          <div className="lg:hidden flex flex-col items-center gap-4 mt-2">
            <LangDropdown compact />
            {isSignedIn ? (
              <div className="flex flex-col gap-2 w-full max-w-[200px]">
                <Button
                  onClick={() => { setMobileMenuOpen(false); setLocation(profile ? privateEntry(profile) : "/sign-in"); }}
                  className="flex gap-2 bg-ochre text-malachite-deep hover:bg-ochre/90 rounded-md w-full font-bold"
                >
                  <Lock className="w-4 h-4" />
                  {w("Espace", "Workspace")}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void handleLogout()}
                  className="w-full rounded-md bg-transparent border-limestone/40 text-limestone hover:bg-limestone/10 hover:text-limestone font-semibold"
                >
                  {w("Déconnexion", "Sign out")}
                </Button>
              </div>
            ) : (
              <Button
                onClick={() => { setMobileMenuOpen(false); setLocation("/sign-in"); }}
                className="flex gap-2 bg-ochre text-malachite-deep hover:bg-ochre/90 rounded-md px-6 font-bold"
              >
                <Lock className="w-4 h-4" />
                Connexion
              </Button>
            )}
          </div>
        </nav>

        {/* Desktop: lang dropdown + auth buttons */}
        <div className="hidden lg:flex items-center gap-3">
          <LangDropdown />
          {isSignedIn ? (
            <div className="flex items-center gap-2">
              <Button
                onClick={() => setLocation(profile ? privateEntry(profile) : "/sign-in")}
                className="flex gap-2 sm-btn-ore rounded-md px-4 font-bold"
              >
                <Lock className="w-4 h-4" />
                {w("Espace", "Workspace")}
              </Button>
              <Button
                variant="outline"
                onClick={() => void handleLogout()}
                className="rounded-md bg-transparent border-malachite/40 text-malachite hover:bg-malachite/5 hover:text-malachite font-semibold px-4"
              >
                {w("Déconnexion", "Sign out")}
              </Button>
            </div>
          ) : (
            <Button
              onClick={() => setLocation("/sign-in")}
              className="flex gap-2 sm-btn-ore rounded-md px-5 font-bold"
            >
              <Lock className="w-4 h-4" />
              Connexion
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
