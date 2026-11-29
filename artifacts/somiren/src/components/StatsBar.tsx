import { Calendar, Mountain, Users, Truck, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import { useLang } from "@/contexts/LanguageContext";

const icons = [Calendar, Mountain, Users, Truck, ShieldCheck];

export default function StatsBar() {
  const { t } = useLang();

  return (
    <div className="bg-malachite text-limestone relative z-20">
      <div className="container mx-auto px-4 md:px-8">
        <div className="grid grid-cols-2 md:grid-cols-5">
          {t.stats.map((stat, idx) => {
            const Icon = icons[idx];
            return (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.06, duration: 0.45 }}
                className={`py-8 px-4 md:px-6 flex flex-col items-start gap-3 border-limestone/15 ${idx > 0 ? "md:border-l" : ""} ${idx % 2 === 1 ? "border-l md:border-l" : ""} ${idx > 1 ? "border-t md:border-t-0" : ""} ${idx === 4 ? "col-span-2 md:col-span-1" : ""}`}
              >
                <div className="flex items-center gap-2 text-ochre">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span className="font-mono text-[11px] tracking-[0.18em]">{String(idx + 1).padStart(2, "0")}</span>
                </div>
                <div className="font-serif text-4xl md:text-[2.75rem] font-semibold leading-none text-limestone">{stat.value}</div>
                <div className="text-[12px] uppercase tracking-[0.14em] text-limestone/75 font-semibold leading-snug">{stat.label}</div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
