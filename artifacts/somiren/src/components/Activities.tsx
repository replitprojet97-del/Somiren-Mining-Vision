import { Search, LoaderPinwheel, Factory, Truck } from "lucide-react";
import { motion } from "framer-motion";
import { useLang } from "@/contexts/LanguageContext";
import imgExploration from "@/assets/activity-exploration.png";
import imgExtraction from "@/assets/activity-extraction.png";
import imgProcessing from "@/assets/activity-processing.png";
import imgLogistics from "@/assets/activity-logistics.png";

const icons = [Search, LoaderPinwheel, Factory, Truck];
const images = [imgExploration, imgExtraction, imgProcessing, imgLogistics];

export default function Activities() {
  const { t } = useLang();
  const act = t.activities;

  return (
    <section id="activites" className="py-20 md:py-28 bg-sandstone/60 border-y border-border">
      <div className="container mx-auto px-4 md:px-8">
        <div className="grid lg:grid-cols-12 gap-6 mb-14 items-end">
          <motion.h2
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="lg:col-span-6 sm-display text-4xl md:text-5xl text-foreground"
          >
            {act.sectionTitle}
          </motion.h2>
          <p className="lg:col-span-6 text-foreground/70 text-base md:text-lg leading-relaxed lg:border-l-2 lg:border-ochre lg:pl-6">
            {act.sectionSubtitle}
          </p>
        </div>

        <ol className="grid md:grid-cols-2 gap-x-8 gap-y-10">
          {act.items.map((item, idx) => {
            const Icon = icons[idx];
            return (
              <motion.li
                key={idx}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.06, duration: 0.5 }}
                className="group grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5 items-start bg-card rounded-xl border border-border p-3 hover:shadow-md transition-shadow"
              >
                <div className="relative aspect-[4/5] overflow-hidden rounded-lg">
                  <img
                    src={images[idx]}
                    alt={item.title}
                    draggable={false}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 pointer-events-none select-none"
                  />
                </div>
                <div className="py-2 pr-2">
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-mono text-sm text-ochre-ink font-semibold">{String(idx + 1).padStart(2, "0")}</span>
                    <span className="grid place-items-center w-9 h-9 rounded-md bg-malachite text-limestone"><Icon className="w-4 h-4" aria-hidden="true" /></span>
                  </div>
                  <h3 className="font-serif text-xl md:text-2xl font-semibold text-foreground mb-1 leading-tight">{item.title}</h3>
                  <p className="text-[13px] font-semibold text-malachite mb-3">{item.short}</p>
                  <p className="text-sm text-foreground/70 leading-relaxed">{item.desc}</p>
                </div>
              </motion.li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
