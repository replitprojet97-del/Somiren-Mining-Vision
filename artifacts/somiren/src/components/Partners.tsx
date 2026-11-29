import { motion } from "framer-motion";
import { useLang } from "@/contexts/LanguageContext";

const row1 = ["Caterpillar", "Hyundai", "Mitsubishi", "Samsung", "Volvo", "Scania", "JCB", "Siemens", "ABB", "Toyota"];
const row2 = ["HSBC", "Barclays", "Deutsche Bank", "Goldman Sachs", "GE Aerospace"];

function NameList({ names }: { names: string[] }) {
  return (
    <ul className="flex flex-wrap gap-x-2 gap-y-3">
      {names.map((name, i) => (
        <li key={name} className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-[15px] font-semibold text-foreground" data-testid={`text-partner-${name.toLowerCase().replace(/\s+/g, "-")}`}>
          <span className="font-mono text-[11px] text-ochre-ink">{String(i + 1).padStart(2, "0")}</span>
          {name}
        </li>
      ))}
    </ul>
  );
}

export default function Partners() {
  const { t } = useLang();

  return (
    <section id="partenaires" className="py-20 md:py-28 bg-sandstone/60 border-y border-border">
      <div className="container mx-auto px-4 md:px-8 grid lg:grid-cols-12 gap-10">
        <div className="lg:col-span-4">
          <motion.h2
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="sm-display text-4xl md:text-5xl text-foreground mb-5"
          >
            {t.partners.sectionTitle}
          </motion.h2>
          <p className="text-base text-foreground/70 leading-relaxed border-l-2 border-ochre pl-4">{t.partners.subtitle}</p>
          <div className="mt-8 font-serif text-6xl font-semibold text-malachite leading-none">15</div>
        </div>
        <div className="lg:col-span-8 space-y-8">
          <NameList names={row1} />
          <div className="h-px bg-border" />
          <NameList names={row2} />
        </div>
      </div>
    </section>
  );
}
