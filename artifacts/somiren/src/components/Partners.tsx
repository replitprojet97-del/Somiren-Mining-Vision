import { motion } from "framer-motion";
import { useLang } from "@/contexts/LanguageContext";

const industrialPartners = ["Caterpillar", "Hyundai", "Mitsubishi", "Samsung", "Volvo", "Scania", "JCB", "Siemens", "ABB", "Toyota", "GE Aerospace"];
const financialPartners = ["HSBC", "Barclays", "Deutsche Bank", "Goldman Sachs"];

export default function Partners() {
  const { t, lang } = useLang();
  const copy = lang === "en" ? {
    title: "Relationships that support our development.",
    industryTitle: "Industrial expertise",
    industryText: "From exploration to transport, mining brings together expertise in equipment, engineering and mobility. Our approach to industrial cooperation prioritises technical quality, operational safety and reliable logistics.",
    financeTitle: "Financial dialogue",
    financeText: "Relationships with financial institutions aim to support investment and project development. Our approach is guided by controlled growth, transparent governance and a long-term perspective.",
    network: "Explore our partner network",
    industry: "Industrial companies",
    finance: "Financial institutions",
  } : {
    title: "Des relations au service de notre développement.",
    industryTitle: "Des expertises industrielles complémentaires",
    industryText: "De l’exploration au transport, l’activité minière mobilise des savoir-faire en équipement, en ingénierie et en mobilité. Notre démarche de coopération industrielle privilégie la qualité technique, la sécurité des opérations et la fiabilité de la chaîne logistique.",
    financeTitle: "Un dialogue avec les acteurs financiers",
    financeText: "Les relations avec les institutions financières visent à accompagner l’investissement et le développement des projets. Notre approche s’inscrit dans une logique de croissance maîtrisée, de gouvernance transparente et de création de valeur à long terme.",
    network: "Découvrir notre réseau de partenaires",
    industry: "Entreprises industrielles",
    finance: "Institutions financières",
  };

  return (
    <section id="partenaires" className="py-20 md:py-28 bg-sandstone/60 border-y border-border">
      <div className="container mx-auto px-4 md:px-8 grid lg:grid-cols-12 gap-10 lg:gap-16">
        <div className="lg:col-span-4">
          <p className="sm-eyebrow mb-5">{t.partners.sectionTitle}</p>
          <motion.h2
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="sm-display text-4xl md:text-5xl text-foreground mb-6"
          >
            {copy.title}
          </motion.h2>
          <p className="text-base text-foreground/70 leading-relaxed border-l-2 border-ochre pl-4">{t.partners.subtitle}</p>
        </div>
        <div className="lg:col-span-8">
          <div className="grid md:grid-cols-2 gap-8 md:gap-10">
            {[
              { title: copy.industryTitle, text: copy.industryText },
              { title: copy.financeTitle, text: copy.financeText },
            ].map(item => (
              <article key={item.title} className="border-t-2 border-malachite pt-6">
                <h3 className="font-serif text-2xl font-semibold text-malachite mb-4">{item.title}</h3>
                <p className="text-[16px] text-foreground/75 leading-[1.8]">{item.text}</p>
              </article>
            ))}
          </div>
          <details className="group mt-10 border-y border-border py-5">
            <summary className="min-h-11 flex items-center justify-between gap-4 cursor-pointer font-semibold text-malachite focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-malachite">
              {copy.network}
              <span aria-hidden="true" className="text-2xl font-normal transition-transform group-open:rotate-45">+</span>
            </summary>
            <dl className="grid sm:grid-cols-2 gap-6 pt-5 pb-2 text-sm leading-relaxed">
              <div>
                <dt className="font-semibold text-foreground mb-2">{copy.industry}</dt>
                <dd className="text-foreground/70">{industrialPartners.join(", ")}.</dd>
              </div>
              <div>
                <dt className="font-semibold text-foreground mb-2">{copy.finance}</dt>
                <dd className="text-foreground/70">{financialPartners.join(", ")}.</dd>
              </div>
            </dl>
          </details>
        </div>
      </div>
    </section>
  );
}
