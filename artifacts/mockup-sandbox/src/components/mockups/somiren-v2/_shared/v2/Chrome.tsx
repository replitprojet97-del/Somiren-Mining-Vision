import { useState } from "react";
import { ArrowUpRight, ChevronDown, Menu, X } from "lucide-react";
import { useLang } from "../LanguageContext";
import type { Lang } from "../public-content";

const imageBase = "/__mockup/images/somiren-v2/";
const items = [
  ["about", "#apropos"],
  ["activities", "#activites"],
  ["projects", "/projets"],
  ["team", "#equipe"],
  ["partners", "#partenaires"],
  ["investors", "#investisseurs"],
  ["tracking", "/tracking"],
  ["contact", "/contact"],
] as const;

export function Brand({ tagline = true }: { tagline?: boolean }) {
  const { t } = useLang();
  return <a className="v2-brand" href="/" aria-label="SOMIREN S.A. — Accueil">
    <img src={`${imageBase}logo.svg`} alt="" />
    <span><strong>SOMIREN S.A.</strong>{tagline && <small>{t.header.tagline}</small>}</span>
  </a>;
}

export function LanguageMenu() {
  const { lang, setLang } = useLang();
  const [open, setOpen] = useState(false);
  return <div className="v2-language">
    <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}>
      {lang.toUpperCase()} <ChevronDown size={13} aria-hidden="true" />
    </button>
    {open && <div className="v2-language-menu" role="listbox" aria-label="Language">
      {(["fr", "en"] as Lang[]).map(code => <button key={code} role="option" aria-selected={lang === code} onClick={() => { setLang(code); setOpen(false); }}>
        {code === "fr" ? "Français" : "English"}
      </button>)}
    </div>}
  </div>;
}

export function PublicHeader() {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  return <header className="v2-nav">
    <div className="v2-wrap v2-nav-inner">
      <Brand />
      <nav className="v2-navlinks" aria-label={t.nav.home}>
        {items.map(([key, href]) => <a key={key} href={href}>{key === "investors" ? t.header.investors : t.nav[key]}</a>)}
      </nav>
      <details className="v2-nav-more">
        <summary>{lang === "en" ? "Explore" : "Explorer"} <ChevronDown size={13} aria-hidden="true" /></summary>
        <div className="v2-nav-more-menu">
          {items.slice(4).map(([key, href]) => <a key={key} href={href}>{key === "investors" ? t.header.investors : t.nav[key]}</a>)}
        </div>
      </details>
      <div className="v2-actions">
        <LanguageMenu />
        <a className="v2-button" href="/sign-in">Espace collaborateur <ArrowUpRight size={15} /></a>
        <button className="v2-menu-toggle" type="button" aria-label={open ? "Fermer le menu" : "Ouvrir le menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
    </div>
    {open && <nav className="v2-mobile-menu" aria-label={t.nav.home}>
      {items.map(([key, href]) => <a key={key} href={href} onClick={() => setOpen(false)}>{key === "investors" ? t.header.investors : t.nav[key]}</a>)}
      <a className="v2-button" href="/sign-in" onClick={() => setOpen(false)}>Espace collaborateur <ArrowUpRight size={15} /></a>
    </nav>}
  </header>;
}

export function PublicFooter() {
  const { t } = useLang();
  const links = [
    [t.nav.about, "#apropos"], [t.nav.activities, "#activites"], [t.nav.projects, "/projets"],
    [t.nav.team, "#equipe"], [t.nav.partners, "#partenaires"], [t.header.investors, "#investisseurs"], [t.nav.tracking, "/tracking"],
    [t.nav.contact, "/contact"], ["Espace collaborateur", "/sign-in"],
  ];
  return <footer className="v2-footer">
    <div className="v2-wrap">
      <div className="v2-footer-grid">
        <div><Brand /><p>{t.footer.desc}</p></div>
        <div><h3>{t.footer.quickLinksTitle}</h3><div className="v2-footer-links">{links.map(([label, href]) => <a key={label} href={href}>{label}</a>)}</div></div>
        <div><h3>{t.footer.contactTitle}</h3><address>{t.footer.address}</address><div className="v2-contact-links"><a href="tel:+22720734567">+227 20 73 45 67</a><a href="mailto:contact@somiren.com">contact@somiren.com</a></div><a className="v2-button outline" href="/contact">{t.footer.ctaContact}</a></div>
      </div>
      <div className="v2-footer-bottom"><span>{t.footer.copyright}</span><span>{t.footer.legal} · {t.footer.privacy}</span></div>
    </div>
  </footer>;
}
