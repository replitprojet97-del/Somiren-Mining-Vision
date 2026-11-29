import { motion } from "framer-motion";
import { useLang } from "@/contexts/LanguageContext";
import imgRock from "@/assets/team-rock-benon.jpg";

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

        <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <motion.figure
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="lg:col-span-4 max-w-sm w-full"
            data-testid="card-team-director"
          >
            <div className="aspect-[3/4] overflow-hidden rounded-tl-2xl rounded-br-[2.5rem] bg-sandstone">
              <img src={imgRock} alt={names[0]} draggable={false} className="w-full h-full object-cover pointer-events-none select-none" />
            </div>
            <figcaption className="mt-5 border-l-4 border-ochre pl-4">
              <div className="font-serif text-2xl font-semibold text-foreground">{names[0]}</div>
              <div className="text-sm font-semibold text-ochre-ink mt-1">{tm.members[0].role}</div>
            </figcaption>
          </motion.figure>

          <ol className="lg:col-span-8 border-t border-border">
            {names.slice(1).map((name, i) => (
              <motion.li
                key={name}
                initial={{ opacity: 0, x: 12 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                className="grid grid-cols-[3rem_minmax(0,1fr)] md:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,1.2fr)] gap-x-4 gap-y-1 items-baseline py-6 border-b border-border"
                data-testid={`row-team-${i + 1}`}
              >
                <span className="font-mono text-sm text-ochre-ink font-semibold">{String(i + 2).padStart(2, "0")}</span>
                <span className="font-serif text-xl md:text-2xl font-semibold text-foreground">{name}</span>
                <span className="col-start-2 md:col-start-3 text-[15px] text-malachite font-semibold">{tm.members[i + 1].role}</span>
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
