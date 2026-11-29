import { motion } from "framer-motion";
import { ShieldCheck, TrendingUp, Leaf } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";
import { useLang } from "@/contexts/LanguageContext";

const icons = [ShieldCheck, TrendingUp, Leaf];

export default function Investors() {
  const [, setLocation] = useLocation();
  const { t } = useLang();
  const inv = t.investors;

  return (
    <section id="investisseurs" className="py-20 md:py-28 bg-background relative overflow-hidden">
      <div className="container mx-auto px-4 md:px-8 relative z-10">
        <div className="bg-card border border-border border-t-4 border-t-ochre p-8 md:p-12 lg:p-16 relative overflow-hidden rounded-xl shadow-md">
          <span className="sm-eyebrow mb-5">{inv.eyebrow}</span>

          <h2 className="sm-display text-4xl md:text-5xl mt-5 mb-6">
            <span className="text-foreground">{inv.title1} </span>
            <span className="italic text-malachite">{inv.title2}</span>
          </h2>

          <p className="text-foreground/70 text-base md:text-lg leading-relaxed mb-12 max-w-3xl">{inv.subtitle}</p>

          <div className="grid lg:grid-cols-2 gap-12 lg:gap-24 items-start">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <div className="space-y-6 mb-10">
                {inv.points.map((pt, i) => {
                  const Icon = icons[i];
                  return (
                    <div key={i} className="flex gap-4">
                      <div className="shrink-0 mt-1"><span className="grid place-items-center w-9 h-9 rounded-md bg-malachite text-limestone"><Icon className="w-4 h-4" /></span></div>
                      <div>
                        <div className="text-foreground font-bold mb-1">{pt.title}</div>
                        <p className="text-foreground/70 text-sm leading-relaxed">{pt.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-border pt-8 mb-8">
                <p className="text-foreground/70 text-sm leading-relaxed">{inv.dossierText}</p>
              </div>

              <Button
                onClick={() => setLocation("/contact?subject=investisseurs")}
                className="sm-btn-ore rounded-md px-8 h-12 font-bold"
              >
                {inv.cta}
              </Button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="grid grid-cols-2 gap-4 md:gap-6"
            >
              {inv.stats.map((stat, i) => (
                <div key={i} className="bg-limestone border border-border rounded-lg p-6 flex flex-col items-start gap-1 hover:border-malachite/40 transition-colors">
                  <div className="w-6 h-1 bg-ochre mb-3" />
                  <div className="text-xl md:text-2xl font-serif font-semibold text-malachite">{stat.val}</div>
                  <div className="text-xs text-ochre-ink uppercase tracking-wider font-semibold leading-tight">{stat.label}</div>
                  <div className="text-xs text-muted-foreground mt-1">{stat.sub}</div>
                </div>
              ))}
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
