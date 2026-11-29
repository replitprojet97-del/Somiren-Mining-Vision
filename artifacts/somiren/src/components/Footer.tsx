import { MapPin, Phone, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";
import { useLang } from "@/contexts/LanguageContext";

export default function Footer() {
  const [, setLocation] = useLocation();
  const { t } = useLang();
  const f = t.footer;
  const n = t.nav;

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, target: string) => {
    e.preventDefault();
    if (target === "/") {
      window.location.pathname === "/" ? window.scrollTo({ top: 0, behavior: "smooth" }) : setLocation("/");
      return;
    }
    if (target.startsWith("/")) { setLocation(target); return; }
    if (window.location.pathname !== "/") {
      sessionStorage.setItem("somiren:scrollTarget", target);
      setLocation("/");
    } else {
      document.querySelector(target)?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const quickLinks = [
    { label: n.home,       target: "/" },
    { label: n.about,      target: "#apropos" },
    { label: n.activities, target: "#activites" },
    { label: n.projects,   target: "/projets" },
    { label: n.team,       target: "#equipe" },
    { label: n.partners,   target: "#partenaires" },
    { label: n.contact,    target: "/contact" },
  ];

  return (
    <footer id="footer" className="bg-malachite-deep text-limestone pt-20 pb-8">
      <div className="container mx-auto px-4 md:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 mb-16">

          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-6">
              <span className="grid place-items-center w-10 h-10 rounded-md bg-malachite"><img src="/logo.svg" alt="Somiren Logo" className="w-6 h-6" /></span>
              <span className="text-2xl font-serif font-semibold text-limestone">SOMIREN S.A.</span>
            </div>
            <div className="text-xs font-mono text-ochre tracking-widest font-semibold uppercase mb-4">{f.tagline}</div>
            <p className="text-sm text-limestone/75 leading-relaxed">{f.desc}</p>
          </div>

          <div>
            <h4 className="font-mono text-xs uppercase text-ochre font-semibold tracking-[0.2em] mb-6">{f.quickLinksTitle}</h4>
            <ul className="space-y-3">
              {quickLinks.map(link => (
                <li key={link.label}>
                  <a href={link.target} onClick={(e) => handleNav(e, link.target)} className="text-limestone/75 hover:text-ochre transition-colors text-sm">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-mono text-xs uppercase text-ochre font-semibold tracking-[0.2em] mb-6">{f.contactTitle}</h4>
            <ul className="space-y-4 mb-6">
              <li className="flex items-start gap-3 text-limestone/75 text-sm">
                <MapPin className="w-5 h-5 text-ochre shrink-0" />
                <span style={{ whiteSpace: "pre-line" }}>{f.address}</span>
              </li>
              <li className="flex items-center gap-3 text-limestone/75 text-sm">
                <Phone className="w-5 h-5 text-ochre shrink-0" />
                <a href="tel:+22720734567" className="hover:text-ochre transition-colors">+227 20 73 45 67</a>
              </li>
              <li className="flex items-center gap-3 text-limestone/75 text-sm">
                <Mail className="w-5 h-5 text-ochre shrink-0" />
                <a href="mailto:contact@somiren.com" className="hover:text-ochre transition-colors">contact@somiren.com</a>
              </li>
            </ul>
            <Button onClick={() => setLocation("/contact")} className="w-full bg-ochre text-malachite-deep hover:bg-ochre/90 rounded-md font-bold h-11">
              {f.ctaContact}
            </Button>
          </div>
        </div>

        <div className="pt-8 border-t border-limestone/15 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="text-sm text-limestone/60">{f.copyright}</div>
          <div className="flex gap-4 text-sm text-limestone/60">
            <a href="#" className="hover:text-limestone transition-colors">{f.legal}</a>
            <span>|</span>
            <a href="#" className="hover:text-limestone transition-colors">{f.privacy}</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
