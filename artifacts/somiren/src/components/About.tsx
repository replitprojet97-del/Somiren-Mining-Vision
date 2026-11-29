import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import { useLang } from "@/contexts/LanguageContext";
import executiveImg from "@/assets/team-rock-benon.jpg";

export default function About() {
  const { t } = useLang();
  const a = t.about;

  const pillars = [
    { title: a.visionTitle, text: a.visionText },
    { title: a.missionTitle, text: a.missionText },
    { title: a.valuesTitle, text: a.valuesText },
  ];

  return (
    <section id="apropos" className="py-20 md:py-28 bg-background">
      <div className="container mx-auto px-4 md:px-8">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="lg:col-span-5 relative max-w-md mx-auto lg:mx-0 w-full"
          >
            <div aria-hidden="true" className="absolute -left-3 -top-3 w-2/3 h-2/3 border-l-4 border-t-4 border-ochre rounded-tl-2xl" />
            <div className="relative aspect-[3/4] overflow-hidden rounded-tl-2xl rounded-br-[2.5rem] bg-sandstone">
              <img
                src={executiveImg}
                alt="Mr Rock Benon — Fondateur & Directeur Général de Somiren S.A."
                draggable={false}
                className="w-full h-full object-cover pointer-events-none select-none"
              />
            </div>
            <div className="mt-5 flex items-baseline justify-between gap-4 border-b border-border pb-4">
              <div className="font-serif text-2xl font-semibold text-foreground">Mr Rock Benon</div>
              <div className="text-sm font-semibold text-ochre-ink text-right">{a.role}</div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="lg:col-span-7"
          >
            <span className="sm-eyebrow mb-5">{a.eyebrow}</span>
            <h2 className="sm-display text-4xl md:text-[3.4rem] mt-5 mb-8">
              <span className="text-foreground">{a.title1}</span>{" "}
              <span className="italic text-malachite">{a.title2}</span>
            </h2>
            <div className="text-foreground/75 text-[17px] leading-[1.75] space-y-4 mb-10 max-w-2xl">
              <p>{a.p1}</p>
              <p>{a.p2}</p>
              <p>{a.p3}</p>
            </div>

            <dl className="grid sm:grid-cols-3 border-y border-border divide-y sm:divide-y-0 sm:divide-x divide-border mb-10">
              {pillars.map((item, i) => (
                <div key={i} className="py-5 sm:px-5 first:sm:pl-0">
                  <dt className="font-mono text-[11px] tracking-[0.2em] uppercase text-ochre-ink font-semibold mb-2">{String(i + 1).padStart(2, "0")} · {item.title}</dt>
                  <dd className={`text-[15px] leading-relaxed ${i === 2 ? "text-malachite font-semibold" : "text-foreground/75"}`}>{item.text}</dd>
                </div>
              ))}
            </dl>

            <Button
              onClick={() => document.querySelector("#activites")?.scrollIntoView({ behavior: "smooth" })}
              className="sm-btn-ore rounded-md px-6 h-12 font-bold gap-2"
            >
              {a.cta} <ArrowRight className="w-4 h-4" />
            </Button>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
