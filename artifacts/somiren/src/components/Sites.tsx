import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";
import { useLang } from "@/contexts/LanguageContext";
import siteAgadez from "@/assets/site-agadez.png";
import siteArlit from "@/assets/site-arlit.png";
import siteImouraren from "@/assets/site-imouraren.png";
import siteTillaberi from "@/assets/site-tillaberi.png";

const images = [siteAgadez, siteArlit, siteImouraren, siteTillaberi, siteAgadez];

const statusConfig = [
  { key: "active",       cls: "bg-ochre text-malachite-deep" },
  { key: "active",       cls: "bg-ochre text-malachite-deep" },
  { key: "development",  cls: "border border-ochre text-ochre bg-malachite-deep/70" },
  { key: "exploration",  cls: "border border-limestone/50 text-limestone bg-malachite-deep/70" },
  { key: "exploration",  cls: "border border-limestone/50 text-limestone bg-malachite-deep/70" },
] as const;

export default function Sites() {
  const [, setLocation] = useLocation();
  const { t } = useLang();
  const s = t.sites;

  const sites = s.tags.map((tag, i) => ({
    name: t.projets.sites[i].name,
    tag,
    img: images[i],
    status: s.statuses[statusConfig[i].key],
    statusClass: statusConfig[i].cls,
  }));

  return (
    <section id="sites" className="py-20 md:py-28 bg-malachite-deep text-limestone sm-on-dark">
      <div className="container mx-auto px-4 md:px-8">
        <div className="mb-12 flex items-end justify-between gap-6">
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="sm-display text-4xl md:text-5xl text-limestone"
          >
            {s.sectionTitle}
          </motion.h2>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12">
          {sites.map((site, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.1 }}
              onClick={() => setLocation("/projets")}
              role="link"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setLocation("/projets"); } }}
              className={`relative overflow-hidden group cursor-pointer rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-ochre ${idx === 0 ? "col-span-2 row-span-2 aspect-square md:aspect-auto" : "aspect-square"}`}
            >
              <img
                src={site.img}
                alt={site.name}
                draggable={false}
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 pointer-events-none select-none"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-malachite-deep via-malachite-deep/30 to-transparent" />
              <div className={`absolute top-3 right-3 text-[10px] font-mono font-semibold px-2 py-1 tracking-widest rounded z-10 ${site.statusClass}`}>
                {site.status}
              </div>
              <div className="absolute bottom-0 inset-x-0 p-4">
                <div className={`font-serif font-semibold text-limestone ${idx === 0 ? "text-3xl" : "text-lg"}`}>{site.name}</div>
                <div className="text-xs text-ochre mt-1 font-semibold">{site.tag}</div>
              </div>
            </motion.div>
          ))}
        </div>

        <div>
          <Button
            onClick={() => setLocation("/projets")}
            variant="outline"
            className="bg-transparent border-ochre text-ochre hover:bg-ochre hover:text-malachite-deep rounded-md px-8 h-12 font-bold"
          >
            {s.viewAll}
          </Button>
        </div>
      </div>
    </section>
  );
}
