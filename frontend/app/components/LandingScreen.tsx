"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { Mic, Users, Film } from "lucide-react";

export function LandingScreen() {
  return (
    <div className="relative w-full h-full bg-background overflow-hidden">
      <div
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 400 400' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
        }}
      />

      <motion.div
        className="absolute top-20 left-1/2 -translate-x-1/2 w-96 h-96 md:w-[600px] md:h-[600px] bg-accent/5 rounded-full blur-[120px]"
        animate={{
          scale: [1, 1.15, 1],
          opacity: [0.08, 0.12, 0.08],
        }}
        transition={{
          duration: 5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />

      <div className="relative z-10 flex flex-col items-center justify-center h-full px-8 md:px-12 lg:px-16">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="text-center mb-10 md:mb-14"
        >
          <h1
            className="text-5xl md:text-7xl lg:text-8xl tracking-[0.3em] mb-4 md:mb-6 text-foreground font-[family-name:var(--font-playfair)]"
            style={{ fontWeight: 300 }}
          >
            CINEVIBE
          </h1>
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: "100%" }}
            transition={{ duration: 1, delay: 0.5 }}
            className="h-[1px] bg-gradient-to-r from-transparent via-accent to-transparent mb-6 md:mb-8"
          />
          <p
            className="text-muted-foreground text-sm md:text-base lg:text-lg tracking-[0.25em] font-light"
            style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
          >
            The Voice of Cinema
          </p>
        </motion.div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 1 }}
          className="text-xl md:text-3xl lg:text-4xl text-foreground mb-8 md:mb-12 tracking-wide font-light italic font-[family-name:var(--font-playfair)]"
        >
          Talk Film.{" "}
          <span className="text-accent not-italic font-medium">Live.</span>
        </motion.p>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 1.2 }}
          className="text-muted-foreground text-sm md:text-base mb-12 md:mb-16"
        >
          <span className="text-accent font-medium">1,250+</span>{" "}
          cinephiles discussing cinema right now
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 1.4 }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-6 max-w-2xl w-full mb-12 md:mb-16"
        >
          {[
            {
              icon: Mic,
              title: "Voice Rooms",
              desc: "Join live audio discussions about your favorite films",
            },
            {
              icon: Film,
              title: "Film Topics",
              desc: "Dive into genres, directors, and cinematic techniques",
            },
            {
              icon: Users,
              title: "Community",
              desc: "Connect with passionate cinephiles from around the world",
            },
          ].map((item, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.5 + i * 0.15 }}
              className="flex flex-col items-center text-center p-4 md:p-5 rounded-xl border border-border bg-card/50"
            >
              <div className="flex aspect-square size-10 items-center justify-center rounded-lg bg-accent/10 text-accent mb-3">
                <item.icon className="size-5" />
              </div>
              <h3 className="text-sm md:text-base text-foreground font-medium mb-1 font-[family-name:var(--font-playfair)]">
                {item.title}
              </h3>
              <p className="text-[11px] md:text-xs text-muted-foreground">
                {item.desc}
              </p>
            </motion.div>
          ))}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 1.8 }}
        >
          <Link
            href="/login"
            className="relative group px-10 md:px-16 lg:px-20 py-3 md:py-5 bg-transparent border border-accent text-accent rounded-sm overflow-hidden transition-all hover:text-accent-foreground hover:bg-accent inline-block cursor-pointer"
          >
            <span className="relative z-10 tracking-widest text-sm md:text-base font-medium">
              Enter the Lobby
            </span>
          </Link>
        </motion.div>
      </div>
    </div>
  );
}
