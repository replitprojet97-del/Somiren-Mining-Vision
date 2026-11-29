import { useMemo, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, BriefcaseBusiness, Compass, Factory, HardHat, Leaf, Search, ShieldCheck, Truck } from "lucide-react";
import { LanguageProvider, useLang } from "./_shared/LanguageContext";
import { PublicFooter, PublicHeader } from "./_shared/v2/Chrome";
import "./_shared/v2/theme.css";

const imageBase = "/__mockup/images/somiren-v2/";
const sitePhotos = ["site-agadez.png", "site-arlit.png", "site-imouraren.png", "site-tillaberi.png", "site-agadez.png"];
const activityPhotos = ["activity-exploration.png", "activity-extraction.png", "activity-processing.png", "activity-logistics.png"];
const partnerSlugs = ["caterpillar", "hyundai", "mitsubishi", "samsung", "volvo", "scania", "jcb", "siemens", "abb", "toyota", "hsbc", "barclays", "deutsche-bank", "goldman-sachs", "ge-aerospace"];
const partnerNames = ["Caterpillar", "Hyundai", "Mitsubishi", "Samsung", "Volvo", "Scania", "JCB", "Siemens", "ABB", "Toyota", "HSBC", "Barclays", "Deutsche Bank", "Goldman Sachs", "GE Aerospace"];
const teamPhotos = ["team-rock-benon.jpg", "team-nuria-warm.png", "team-ibrahim.png", "team-wei-chen.png", "team-aissa.png", "team-moussa.png"];
const activityIcons = [Compass, Factory, HardHat, Truck];
const investorIcons = [ShieldCheck, BriefcaseBusiness, Leaf];

function AccueilContent() {
  const { t } = useLang();
  const [siteQuery, setSiteQuery] = useState("");
  const [partnerQuery, setPartnerQuery] = useState("");
  const projects = t.projets.sites;
  const filteredSites = useMemo(() => projects.filter(site => `${site.name} ${site.type} ${site.tag} ${site.desc}`.toLocaleLowerCase().includes(siteQuery.toLocaleLowerCase())), [projects, siteQuery]);
  const filteredPartners = partnerNames.map((name, index) => ({ name, slug: partnerSlugs[index] })).filter(partner => partner.name.toLowerCase().includes(partnerQuery.toLowerCase()));
  const statuses = [t.sites.statuses.active, t.sites.statuses.active, t.sites.statuses.development, t.sites.statuses.exploration, t.sites.statuses.exploration];
  const statColors = ["gold", "green", "green", "green", "gold"];

  return <div className="somiren-v2">
    <PublicHeader />
    <main>
      <section className="v2-hero">
        <div className="v2-hero-backdrop" />
        <div className="v2-wrap v2-hero-inner">
          <div className="v2-hero-copy">
            <span className="v2-hero-kicker"><span />{t.hero.eyebrow}</span>
            <h1 className="v2-display">{t.hero.line1}<br /><em>{t.hero.line2}</em></h1>
            <p>{t.hero.subtitle}</p>
            <div className="v2-hero-actions">
              <a className="v2-button" href="#apropos">{t.hero.cta1} <ArrowRight size={16} /></a>
              <a className="v2-button outline" href="/contact">{t.hero.cta2} <ArrowUpRight size={15} /></a>
            </div>
            <a className="v2-scroll-cue" href="#chiffres"><ArrowDown size={14} /> Explorer SOMIREN</a>
          </div>
          <div className="v2-hero-caption"><span>Agadez · Arlit</span><i /> {t.footer.tagline}</div>
        </div>
        <div className="v2-hero-rail"><span>SAHEL · NIGER</span><span>01 — 05</span></div>
      </section>

      <section className="v2-stat-section" id="chiffres">
        <div className="v2-wrap v2-stat-row">{t.stats.map((stat, i) => <div className="v2-stat" key={stat.label}>
          <span className={`v2-stat-mark ${statColors[i]}`} />
          <strong>{stat.value}</strong><span>{stat.label}</span>
        </div>)}</div>
      </section>

      <section className="v2-section v2-about" id="apropos">
        <div className="v2-wrap v2-about-layout">
          <div className="v2-about-art">
            <img className="v2-about-image" src={`${imageBase}mountains-hd.jpg`} alt="Relief montagneux du Niger" />
            <div className="v2-about-year"><span>Depuis</span><strong>2024</strong><small>{t.stats[0].label}</small></div>
            <div className="v2-about-caption"><span>SOMIREN S.A.</span><span>{t.footer.tagline}</span></div>
          </div>
          <div className="v2-about-copy">
            <span className="v2-eyebrow">{t.about.eyebrow}</span>
            <h2 className="v2-display">{t.about.title1}<br /><span>{t.about.title2}</span></h2>
            <p className="v2-richtext">{t.about.p1}</p>
            <p className="v2-richtext">{t.about.p2}</p>
            <p className="v2-richtext">{t.about.p3}</p>
            <div className="v2-principles">{[
              [t.about.visionTitle, t.about.visionText],
              [t.about.missionTitle, t.about.missionText],
              [t.about.valuesTitle, t.about.valuesText],
            ].map(([label, copy]) => <div key={label}><b>{label}</b><p>{copy}</p></div>)}</div>
            <a className="v2-inline-link" href="/projets">{t.about.cta} <ArrowUpRight size={15} /></a>
          </div>
        </div>
      </section>

      <section className="v2-activities v2-section" id="activites">
        <div className="v2-wrap">
          <div className="v2-section-heading">
            <span className="v2-eyebrow">{t.activities.sectionTitle}</span>
            <h2 className="v2-display">Une chaîne de valeur, <i>un cap commun.</i></h2>
            <p>{t.activities.sectionSubtitle}</p>
          </div>
          <div className="v2-activity-list">{t.activities.items.map((activity, i) => {
            const Icon = activityIcons[i];
            return <article className="v2-activity" key={activity.title}>
              <span className="v2-activity-no">0{i + 1}</span>
              <span className="v2-activity-icon"><Icon size={20} /></span>
              <div><h3>{activity.title}</h3><b>{activity.short}</b><p>{activity.desc}</p></div>
              <img className="v2-activity-photo" src={`${imageBase}${activityPhotos[i]}`} alt={activity.title} loading="lazy" />
              <ArrowUpRight className="v2-activity-arrow" size={18} />
            </article>;
          })}</div>
        </div>
      </section>

      <section className="v2-projects v2-section" id="projets">
        <div className="v2-wrap">
          <div className="v2-project-heading">
            <div className="v2-section-heading"><span className="v2-eyebrow">Présence au Niger</span><h2 className="v2-display">{t.sites.sectionTitle}</h2><p>{t.projets.heroSubtitle}</p></div>
            <label className="v2-filter"><Search size={16} aria-hidden="true" /><input value={siteQuery} onChange={e => setSiteQuery(e.target.value)} placeholder={t.projets.typeLabel + " · " + t.projets.yearLabel} aria-label="Rechercher un site minier" /></label>
          </div>
          <div className="v2-site-grid">{filteredSites.map(site => {
            const index = projects.findIndex(project => project.name === site.name);
            return <article className={`v2-site-card site-${index}`} key={site.name}>
              <div className="v2-site-image"><img src={`${imageBase}${sitePhotos[index]}`} alt={`${site.name} — ${site.tag}`} /><span className="v2-site-index">0{index + 1}</span></div>
              <div className="v2-site-body">
                <div className="v2-site-top"><span className="v2-site-status">{statuses[index]}</span><span>{site.year}</span></div>
                <h3>{site.name}</h3><p className="v2-site-type">{site.type} <i>·</i> {site.tag}</p>
                <p className="v2-site-desc">{site.desc}</p>
                <a href="/projets" className="v2-inline-link">{t.projets.typeLabel}: {site.type} <ArrowUpRight size={14} /></a>
              </div>
            </article>;
          })}</div>
          {filteredSites.length === 0 && <div className="v2-no-results">Aucun site ne correspond à votre recherche.</div>}
          <div className="v2-project-foot"><span>Agadez & Arlit <i>·</i> actifs</span><a className="v2-button" href="/projets">{t.sites.viewAll} <ArrowRight size={16} /></a></div>
        </div>
      </section>

      <section className="v2-founder">
        <div className="v2-founder-image"><img src={`${imageBase}team-rock-benon.jpg`} alt="Rock Benon, fondateur et directeur général" /></div>
        <div className="v2-founder-copy"><span className="v2-eyebrow">Fondateur & Directeur Général</span><h2 className="v2-display">Rock Benon</h2><p>{t.about.p1}</p><a href="#equipe" className="v2-inline-link">Découvrir l’équipe <ArrowUpRight size={15} /></a></div>
        <div className="v2-founder-number">SOMIREN<br /><strong>2024</strong></div>
      </section>

      <section className="v2-team v2-section" id="equipe">
        <div className="v2-wrap">
          <div className="v2-section-heading"><span className="v2-eyebrow">{t.team.sectionTitle}</span><h2 className="v2-display">Les personnes derrière<br />la vision.</h2></div>
          <div className="v2-team-grid">{t.team.members.map((member, index) => <article className="v2-team-card" key={member.role}>
            <div className="v2-team-photo"><img src={`${imageBase}${teamPhotos[index]}`} alt={["Rock Benon", "Nuria M. Rodriguez", "Ibrahim Maman", "Wei Chen", "Aïssa K. Saley", "Moussa Garba"][index]} /></div>
            <span>0{index + 1} / 06</span><h3>{["Rock Benon", "Nuria M. Rodriguez", "Ibrahim Maman", "Wei Chen", "Aïssa K. Saley", "Moussa Garba"][index]}</h3><p>{member.role}</p>
          </article>)}</div>
        </div>
      </section>

      <section className="v2-partners v2-section" id="partenaires">
        <div className="v2-wrap">
          <div className="v2-partner-heading"><div className="v2-section-heading"><span className="v2-eyebrow">{t.partners.sectionTitle}</span><h2 className="v2-display">Des expertises<br />à chaque étape.</h2><p>{t.partners.subtitle}</p></div>
            <label className="v2-filter"><Search size={16} aria-hidden="true" /><input value={partnerQuery} onChange={e => setPartnerQuery(e.target.value)} placeholder="Rechercher un partenaire" aria-label="Rechercher un partenaire" /></label>
          </div>
          <div className="v2-partner-grid">{filteredPartners.map(partner => <div className="v2-partner" key={partner.name}><img src={`${imageBase}partners/${partner.slug}.svg`} alt={partner.name} /><span>{partner.name}</span></div>)}</div>
          {filteredPartners.length === 0 && <div className="v2-no-results">Aucun partenaire ne correspond à votre recherche.</div>}
        </div>
      </section>

      <section className="v2-investors v2-section" id="investisseurs">
        <div className="v2-wrap">
          <div className="v2-investor-intro"><span className="v2-eyebrow">{t.investors.eyebrow}</span><h2 className="v2-display">{t.investors.title1}<br /><em>{t.investors.title2}</em></h2><p>{t.investors.subtitle}</p></div>
          <div className="v2-investor-content">
            <div className="v2-investor-points">{t.investors.points.map((point, i) => {
              const Icon = investorIcons[i];
              return <article key={point.title}><span><Icon size={19} /></span><div><h3>{point.title}</h3><p>{point.desc}</p></div></article>;
            })}
              <div className="v2-dossier"><p>{t.investors.dossierText}</p><a className="v2-button" href="/contact?subject=investisseurs">{t.investors.cta} <ArrowUpRight size={15} /></a></div>
            </div>
            <div className="v2-investor-stats">{t.investors.stats.map((stat, i) => <div key={stat.label}><span>0{i + 1}</span><strong>{stat.val}</strong><b>{stat.label}</b><small>{stat.sub}</small></div>)}</div>
          </div>
        </div>
      </section>
    </main>
    <PublicFooter />
  </div>;
}

export function Accueil() {
  return <LanguageProvider><AccueilContent /></LanguageProvider>;
}
