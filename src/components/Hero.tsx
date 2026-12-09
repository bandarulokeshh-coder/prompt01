"use client";

import { motion } from "framer-motion";
import { AGENTS } from "./agents-ui";
import type { AgentId } from "@/types";

const ORDER: AgentId[] = ["mastermind", "workhorse", "advocate"];

export function Hero({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div className="flex items-center gap-3">
        <div className="flex -space-x-2">
          {ORDER.map((id) => (
            <span
              key={id}
              className={`grid h-9 w-9 place-items-center rounded-full text-lg ring-2 ${AGENTS[id].avatar} bg-surface`}
              aria-hidden
            >
              {AGENTS[id].emoji}
            </span>
          ))}
        </div>
        <span className="text-lg font-extrabold tracking-tight">
          The Agent <span className="gradient-text">Trio</span>
        </span>
      </div>
    );
  }
  return (
    <section className="text-center" aria-labelledby="hero-title">
      <motion.p
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-muted"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden /> PromptWars × Syntax Squad · AI Event Planner
      </motion.p>
      <motion.h1
        id="hero-title"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl"
      >
        Three AI agents plan your event.
        <br />
        <span className="gradient-text">One of them tries to break it.</span>
      </motion.h1>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.15 }}
        className="mx-auto mt-4 max-w-2xl text-base text-muted sm:text-lg"
      >
        Get a schedule, budget split and checklist that were drafted, audited by real code, rejected, fixed and only then
        approved, with every step visible.
      </motion.p>

      <div className="mx-auto mt-8 grid max-w-3xl gap-3 sm:grid-cols-3">
        {ORDER.map((id, i) => {
          const a = AGENTS[id];
          return (
            <motion.div
              key={id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + i * 0.08 }}
              className={`card border p-4 text-left ${a.bubble}`}
            >
              <motion.div
                animate={{ y: [0, -5, 0] }}
                transition={{ duration: 3 + i * 0.4, repeat: Infinity, ease: "easeInOut" }}
                className={`mb-3 grid h-12 w-12 place-items-center rounded-2xl text-2xl ring-2 ${a.avatar}`}
                aria-hidden
              >
                {a.emoji}
              </motion.div>
              <p className={`font-bold ${a.text}`}>{a.name}</p>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{a.role}</p>
              <p className="mt-2 text-sm text-muted">{a.tagline}</p>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
