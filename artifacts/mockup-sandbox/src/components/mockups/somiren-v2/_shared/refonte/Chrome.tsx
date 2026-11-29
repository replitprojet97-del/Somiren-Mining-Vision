import { useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
import { useLang } from "../LanguageContext";
import type { Lang } from "../public-content";

const imageBase = "/__mockup/images/somiren-v2/";
const links = [
  ["about", "#apropos"], ["activities", "#activites"], ["projects", "#projets"],
  ["team", "#equipe"], ["partners", "#partenaires"], ["investors", "#investisseurs"],
  ["tracking", "/tracking"], ["contact", "/contact"],
] as const;

export function LanguageSwitch() {
  const { lang, setLang } = useLang();
  return <div className="refonte-language" aria-label={lang === "fr" ? "Langue" : "Language"}>
    {(["fr", "en"] as Lang[]).map(code => <button type="button" key={code} aria-pressed={lang === code} onClick={() => setLang(code)}>{code.toUpperCase()}</button>)}
  </div>;
}

export function RefonteBrand({ tagline = true }: { tagline?: boolean }) {
  const { t } = useLang();
  return <a className="refonte-brand" href="/" aria-label="SOMIREN S.A. — Accueil">
    <img src={`${imageBase}logo.svg`} alt="" />
    <span><strong>SOMIREN S.A.</strong>{tagline && <small>{t.header.tagline}</small>}</span>
  </a>;
}

export function PublicFrame() {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  return <>
    <a className="refonte-skip" href="#contenu">{t.nav.home === "Accueil" ? "Aller au contenu" : "Skip to content"}</a>
    <header className="refonte-header">
      <div className="refonte-wrap refonte-header-inner">
        <RefonteBrand />
        <nav className={`refonte-nav${open ? " is-open" : ""}`} aria-label={t.nav.home}>
          {links.map(([key, href]) => <a key={key} href={href} onClick={() => setOpen(false)}>{key === "investors" ? t.header.investors : t.nav[key]}</a>)}
        </nav>
        <div className="refonte-top-actions">
          <LanguageSwitch />
          <a href="/sign-in">{lang === "fr" ? "Espace collaborateur" : "Collaborator space"} <ArrowRight className="refonte-arrow" /></a>
          <button className="refonte-mobile-toggle" type="button" aria-label={open ? "Fermer le menu" : "Ouvrir le menu"} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={18} /> : <Menu size={18} />}</button>
        </div>
      </div>
    </header>
  </>;
}

export function PublicFoot() {
  const { t } = useLang();
  const footLinks = [
    [t.nav.about, "#apropos"], [t.nav.activities, "#activites"], [t.nav.projects, "/projets"],
    [t.nav.team, "#equipe"], [t.nav.partners, "#partenaires"], [t.header.investors, "#investisseurs"],
    [t.nav.tracking, "/tracking"], [t.nav.contact, "/contact"],
  ];
  return <footer className="refonte-footer">
    <div className="refonte-wrap">
      <div className="refonte-footer-grid">
        <div><RefonteBrand /><p>{t.footer.desc}</p></div>
        <div><h3>{t.footer.quickLinksTitle}</h3><div className="refonte-footer-links">{footLinks.map(([label, href]) => <a href={href} key={label}>{label}</a>)}</div></div>
        <div><h3>{t.footer.contactTitle}</h3><address>{t.footer.address}</address><p><a href="tel:+22720734567">+227 20 73 45 67</a><br /><a href="mailto:contact@somiren.com">contact@somiren.com</a></p><a href="/contact">{t.footer.ctaContact} →</a></div>
      </div>
      <div className="refonte-footer-bottom"><span>{t.footer.copyright}</span><span>{t.footer.legal} · {t.footer.privacy}</span><a href="/sign-in">Espace collaborateur</a></div>
    </div>
  </footer>;
}
