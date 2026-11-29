import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Compass, Factory, HardHat, Truck, Search, ShieldCheck, BriefcaseBusiness, Leaf } from "lucide-react";
import { LanguageProvider, useLang } from "./_shared/LanguageContext";
import { PublicFoot, PublicFrame } from "./_shared/refonte/Chrome";
import "./_shared/refonte/refonte.css";

const imageBase = "/__mockup/images/somiren-v2/";
const sitePhotos = ["site-agadez.png", "site-arlit.png", "site-imouraren.png", "site-tillaberi.png", "site-agadez.png"];
const activityPhotos = ["activity-exploration.png", "activity-extraction.png", "activity-processing.png", "activity-logistics.png"];
const teamPhotos = ["team-rock-benon.jpg", "team-nuria-warm.png", "team-ibrahim.png", "team-wei-chen.png", "team-aissa.png", "team-moussa.png"];
const teamNames = ["Rock Benon", "Nuria M. Rodriguez", "Ibrahim Maman", "Wei Chen", "Aïssa K. Saley", "Moussa Garba"];
const partnerSlugs = ["caterpillar", "hyundai", "mitsubishi", "samsung", "volvo", "scania", "jcb", "siemens", "abb", "toyota", "hsbc", "barclays", "deutsche-bank", "goldman-sachs", "ge-aerospace"];
const partnerNames = ["Caterpillar", "Hyundai", "Mitsubishi", "Samsung", "Volvo", "Scania", "JCB", "Siemens", "ABB", "Toyota", "HSBC", "Barclays", "Deutsche Bank", "Goldman Sachs", "GE Aerospace"];
const activityIcons = [Compass, Factory, HardHat, Truck];
const investorIcons = [ShieldCheck, BriefcaseBusiness, Leaf];

function AccueilContent() {
  const { t, lang } = useLang();
  const [siteQuery, setSiteQuery] = useState("");
  const [partnerQuery, setPartnerQuery] = useState("");
  const sites = t.projets.sites;
  const filteredSites = useMemo(() => sites.filter(site => `${site.name} ${site.type} ${site.tag} ${site.desc}`.toLowerCase().includes(siteQuery.toLowerCase())), [sites, siteQuery]);
  const filteredPartners = useMemo(() => partnerNames.map((name, i) => ({ name, slug: partnerSlugs[i] })).filter(p => p.name.toLowerCase().includes(partnerQuery.toLowerCase())), [partnerQuery]);
  const status = [t.sites.statuses.active, t.sites.statuses.active, t.sites.statuses.development, t.sites.statuses.exploration, t.sites.statuses.exploration];
  return <div className="somiren-refonte">
    <PublicFrame />
    <main id="contenu">
      <section className="refonte-hero" aria-labelledby="home-title">
        <div className="refonte-hero-grid">
          <div className="refonte-hero-copy">
            <span className="refonte-eyebrow">{t.hero.eyebrow} · 2024</span>
            <h1 id="home-title" className="refonte-serif">{t.hero.line1}<br /><em>{t.hero.line2}</em></h1>
            <p>{t.hero.subtitle}</p>
            <div className="refonte-hero-actions">
              <a href="#apropos" className="refonte-button">{t.hero.cta1}<ArrowDownRight className="refonte-arrow" /></a>
              <a href="/contact" className="refonte-button refonte-button--light">{t.hero.cta2}<ArrowUpRight className="refonte-arrow" /></a>
            </div>
            <div className="refonte-hero-index">{lang === "fr" ? "L’énergie du sous-sol, l’avenir du Niger" : "Underground potential, Niger’s future"}</div>
          </div>
          <div className="refonte-terrain" aria-label={lang === "fr" ? "Paysage du Niger et répartition indicative des sites par localité, sans coordonnées géographiques" : "Niger landscape and indicative sites by locality, without geographic coordinates"}>
            <img src={`${imageBase}mountains-hd.jpg`} alt="" />
            <div className="refonte-map-label">{lang === "fr" ? "NIGER · REPÈRES PAR LOCALITÉ" : "NIGER · LOCALITY INDEX"}</div>
            <div className="refonte-map-note">{lang === "fr" ? "INDICATIF — SANS COORDONNÉES" : "INDICATIVE — NO COORDINATES"}</div>
            <div className="refonte-site-rail">{sites.map((site, i) => <a className="refonte-site-mark" href="#projets" key={site.name}><strong>{site.name}</strong><span>{site.type}<br />{status[i]}</span></a>)}</div>
            <span className="refonte-map-caption">AGADEZ · ARLIT · IMOURAREN · TILLABÉRI · TAHOUA</span>
          </div>
        </div>
      </section>
      <div className="refonte-ticker" id="chiffres"><div className="refonte-wrap refonte-ticker-inner">{t.stats.map(stat => <div className="refonte-stat" key={stat.label}><strong>{stat.value}</strong><span>{stat.label}</span></div>)}</div></div>

      <section className="refonte-section refonte-about" id="apropos">
        <div className="refonte-wrap refonte-about-grid">
          <div className="refonte-about-art"><img src={`${imageBase}mountains-hd.jpg`} alt={lang === "fr" ? "Relief montagneux du Niger" : "Mountain landscape in Niger"} /><div className="refonte-about-stamp"><span>{lang === "fr" ? "Fondée en" : "Founded"}</span><strong>2024</strong></div></div>
          <div className="refonte-about-copy">
            <span className="refonte-eyebrow">{t.about.eyebrow}</span>
            <h2 className="refonte-serif">{t.about.title1}<br /><em>{t.about.title2}</em></h2>
            <p className="refonte-rich">{t.about.p1}</p><p className="refonte-rich">{t.about.p2}</p><p className="refonte-rich">{t.about.p3}</p>
            <div className="refonte-principles">{[[t.about.visionTitle, t.about.visionText], [t.about.missionTitle, t.about.missionText], [t.about.valuesTitle, t.about.valuesText]].map(([label, text]) => <div className="refonte-principle" key={label}><b>{label}</b><p>{text}</p></div>)}</div>
          </div>
        </div>
      </section>

      <section className="refonte-section refonte-activities" id="activites">
        <div className="refonte-wrap">
          <div className="refonte-section-heading"><div><span className="refonte-eyebrow">{t.activities.sectionTitle}</span><h2 className="refonte-serif">{lang === "fr" ? <>Du terrain au<br />point d’export.</> : <>From the field<br />to the export route.</>}</h2></div><p>{t.activities.sectionSubtitle}</p></div>
          <div className="refonte-activity-list">{t.activities.items.map((activity, i) => { const Icon = activityIcons[i]; return <article className="refonte-activity" key={activity.title}>
            <span className="refonte-activity-no">0{i + 1}</span><div className="refonte-activity-label"><Icon size={17} aria-hidden="true" /><h3>{activity.title}</h3><b>{activity.short}</b></div><p>{activity.desc}</p><img src={`${imageBase}${activityPhotos[i]}`} loading="lazy" alt={activity.title} />
          </article>; })}</div>
        </div>
      </section>

      <section className="refonte-section refonte-projects" id="projets">
        <div className="refonte-wrap">
          <div className="refonte-project-top">
            <div className="refonte-section-heading"><div><span className="refonte-eyebrow">{lang === "fr" ? "Présence au Niger" : "Across Niger"}</span><h2 className="refonte-serif">{t.sites.sectionTitle}</h2></div><p>{t.projets.heroSubtitle}</p></div>
            <label className="refonte-filter"><Search size={15} aria-hidden="true" /><input value={siteQuery} onChange={e => setSiteQuery(e.target.value)} placeholder={lang === "fr" ? "Filtrer les localités" : "Filter localities"} aria-label={lang === "fr" ? "Rechercher un site minier" : "Search mining site"} /></label>
          </div>
          <div className="refonte-site-list">{filteredSites.map(site => { const i = sites.findIndex(item => item.name === site.name); return <article className="refonte-site-card" key={site.name}>
            <div className="refonte-site-image"><img src={`${imageBase}${sitePhotos[i]}`} alt={`${site.name} — ${site.tag}`} loading="lazy" /><span>0{i + 1} / 05</span></div>
            <div className="refonte-site-body"><div className="refonte-site-meta"><span>{status[i]}</span><span>{site.year}</span></div><h3>{site.name}</h3><p className="refonte-site-type">{site.type} · {site.tag}</p><p>{site.desc}</p></div>
          </article>; })}{filteredSites.length === 0 && <div className="refonte-no-results">{lang === "fr" ? "Aucun site ne correspond à votre recherche." : "No sites match your search."}</div>}</div>
          <p className="refonte-rich">{lang === "fr" ? "Repères présentés par localité et région mentionnée dans les descriptions. Ils ne constituent pas des coordonnées ni une carte cadastrale." : "Sites shown by locality and regions named in their descriptions. This is not a set of coordinates or a cadastral map."}</p>
          <a className="refonte-button" href="/projets">{t.sites.viewAll}<ArrowRight className="refonte-arrow" /></a>
        </div>
      </section>

      <section className="refonte-founder" aria-label={t.about.role}>
        <div className="refonte-founder-photo"><img src={`${imageBase}team-rock-benon.jpg`} alt="Rock Benon" loading="lazy" /></div>
        <div className="refonte-founder-copy"><span className="refonte-eyebrow">{t.about.role}</span><h2 className="refonte-serif">Rock Benon</h2><p>{t.about.p1}</p><a href="#equipe" className="refonte-button refonte-button--light">{lang === "fr" ? "Rencontrer l’équipe" : "Meet the team"}<ArrowRight className="refonte-arrow" /></a></div>
      </section>

      <section className="refonte-section refonte-team" id="equipe"><div className="refonte-wrap">
        <div className="refonte-section-heading"><div><span className="refonte-eyebrow">{t.team.sectionTitle}</span><h2 className="refonte-serif">{lang === "fr" ? <>Des visages,<br />un cap commun.</> : <>People behind<br />the direction.</>}</h2></div><p>{lang === "fr" ? "Les profils de l’équipe dirigeante SOMIREN S.A." : "The SOMIREN S.A. leadership team."}</p></div>
        <div className="refonte-team-grid">{t.team.members.map((member, i) => <article className="refonte-team-card" key={member.role}><div className="refonte-team-photo"><img src={`${imageBase}${teamPhotos[i]}`} alt={teamNames[i]} loading="lazy" /></div><span>0{i + 1} / 06</span><h3>{teamNames[i]}</h3><p>{member.role}</p></article>)}</div>
      </div></section>

      <section className="refonte-partners" id="partenaires"><div className="refonte-wrap">
        <div className="refonte-partner-head"><div><span className="refonte-eyebrow">{t.partners.sectionTitle}</span><h2 className="refonte-serif">{lang === "fr" ? "Un réseau de compétences." : "A network of expertise."}</h2></div><p>{t.partners.subtitle}</p></div>
        <label className="refonte-filter"><Search size={15} aria-hidden="true" /><input value={partnerQuery} onChange={e => setPartnerQuery(e.target.value)} placeholder={lang === "fr" ? "Rechercher un partenaire" : "Search partners"} aria-label={lang === "fr" ? "Rechercher un partenaire" : "Search partner"} /></label>
        <div className="refonte-partner-grid">{filteredPartners.map(partner => <div className="refonte-partner" key={partner.slug}><img src={`${imageBase}partners/${partner.slug}.svg`} alt="" loading="lazy" /><span>{partner.name}</span></div>)}</div>
        {filteredPartners.length === 0 && <div className="refonte-no-results">{lang === "fr" ? "Aucun partenaire ne correspond à votre recherche." : "No partners match your search."}</div>}
      </div></section>

      <section className="refonte-section refonte-investors" id="investisseurs"><div className="refonte-wrap refonte-investor-grid">
        <div className="refonte-investor-intro"><span className="refonte-eyebrow">{t.investors.eyebrow}</span><h2 className="refonte-serif">{t.investors.title1}<br /><em>{t.investors.title2}</em></h2><p>{t.investors.subtitle}</p></div>
        <div><div className="refonte-investor-points">{t.investors.points.map((point, i) => { const Icon = investorIcons[i]; return <article className="refonte-investor-point" key={point.title}><span><Icon size={18} /></span><div><h3>{point.title}</h3><p>{point.desc}</p></div></article>; })}</div>
          <div className="refonte-investor-stats">{t.investors.stats.map(stat => <div className="refonte-investor-stat" key={stat.label}><strong>{stat.val}</strong><span>{stat.label}</span><small>{stat.sub}</small></div>)}</div>
          <div className="refonte-dossier"><p>{t.investors.dossierText}</p><a className="refonte-button" href="/contact?subject=investisseurs">{t.investors.cta}<ArrowUpRight className="refonte-arrow" /></a></div>
        </div>
      </div></section>
    </main>
    <PublicFoot />
  </div>;
}

export function RefonteAccueil() { return <LanguageProvider><AccueilContent /></LanguageProvider>; }
