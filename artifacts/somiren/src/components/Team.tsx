import { motion } from "framer-motion";
import { useLang } from "@/contexts/LanguageContext";

const names = ["Rock Benon", "Nuria M. Rodriguez", "Ibrahim Maman", "Wei Chen", "Aïssa K. Saley", "Moussa Garba"];

export default function Team() {
  const { t } = useLang();
  const tm = t.team;

  return (
    <section id="equipe" className="py-20 md:py-28 bg-background">
      <div className="container mx-auto px-4 md:px-8">
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="sm-display text-4xl md:text-5xl text-foreground mb-12"
        >
          {tm.sectionTitle}
        </motion.h2>

          <dl className="grid md:grid-cols-2 gap-x-12">
            {names.map((name, i) => (
              <motion.div
                key={name}
                initial={{ opacity: 0, x: 12 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                className="py-6 border-t border-border"
                data-testid={i === 0 ? "card-team-director" : `row-team-${i}`}
              >
                <dt className="font-serif text-xl md:text-2xl font-semibold text-foreground">{name}</dt>
                <dd className="mt-2 text-[15px] text-malachite font-semibold">{tm.members[i].role}</dd>
              </motion.div>
            ))}
          </dl>
      </div>
    </section>
  );
}
