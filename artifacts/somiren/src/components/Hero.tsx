import { motion, useReducedMotion, type Variants } from "framer-motion";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";
import { useLang } from "@/contexts/LanguageContext";
import heroImg from "@/assets/hero.png";

const containerVariants: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.12, delayChildren: 0.1 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } },
};

export default function Hero() {
  const [, setLocation] = useLocation();
  const { t } = useLang();
  const reduce = useReducedMotion();
  const founded = t.stats[0];

  const scrollToAbout = () => {
    document.querySelector("#apropos")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section id="home" className="relative pt-24 lg:pt-28 bg-limestone sm-strata overflow-hidden">
      <div className="container mx-auto px-4 md:px-8 grid lg:grid-cols-12 gap-10 lg:gap-8 items-stretch pb-14 lg:pb-20">
        <motion.div
          className="lg:col-span-6 xl:col-span-6 flex flex-col justify-center py-6 lg:py-12"
          variants={containerVariants}
          initial={reduce ? false : "hidden"}
          animate="visible"
        >
          <motion.div variants={itemVariants} className="mb-7">
            <span className="sm-eyebrow">{t.hero.eyebrow}</span>
          </motion.div>

          <motion.h1 variants={itemVariants} className="sm-display text-[2.9rem] sm:text-6xl xl:text-[5.4rem] mb-7">
            <span className="block text-foreground">{t.hero.line1}</span>
            <span className="block italic text-malachite">{t.hero.line2}</span>
          </motion.h1>

          <motion.p variants={itemVariants} className="text-lg md:text-xl text-foreground/75 max-w-xl leading-relaxed mb-10">
            {t.hero.subtitle}
          </motion.p>

          <motion.div variants={itemVariants} className="flex flex-col sm:flex-row gap-3">
            <Button
              onClick={scrollToAbout}
              className="sm-btn-ore rounded-md px-7 h-14 text-[15px] font-bold gap-2"
            >
              {t.hero.cta1} <ArrowRight className="w-4 h-4" />
            </Button>
            <Button
              onClick={() => setLocation("/contact")}
              variant="outline"
              className="rounded-md px-7 h-14 text-[15px] font-bold gap-2 bg-transparent border-foreground/25 text-foreground hover:bg-ochre hover:border-ochre hover:text-malachite-deep"
            >
              {t.hero.cta2} <ArrowUpRight className="w-4 h-4" />
            </Button>
          </motion.div>
        </motion.div>

        <motion.div
          className="lg:col-span-6 relative min-h-[340px] sm:min-h-[440px] lg:min-h-[600px]"
          initial={reduce ? false : { opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        >
          <div aria-hidden="true" className="absolute -right-6 top-8 bottom-[-2rem] w-[70%] bg-malachite rounded-tl-[3rem] hidden sm:block" />
          <div className="absolute inset-0 sm:right-6 sm:bottom-6 overflow-hidden rounded-tl-[3rem] rounded-br-[3rem] shadow-xl">
            <img
              src={heroImg}
              alt="Opérations minières Somiren S.A."
              draggable={false}
              className="sm-home-hero-image w-full h-full object-cover pointer-events-none select-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-malachite-deep/55 via-transparent to-transparent" />
          </div>
          <div className="absolute left-4 sm:-left-6 bottom-6 sm:bottom-14 bg-card border border-border rounded-lg shadow-lg px-5 py-4 flex items-center gap-4">
            <div className="font-mono text-3xl font-semibold text-malachite leading-none">{founded.value}</div>
            <div className="h-9 w-px bg-border" />
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-ochre-ink font-semibold max-w-[9rem] leading-snug">{founded.label}</div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
