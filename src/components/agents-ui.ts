import type { AgentId, DeliverableKind, Severity } from "@/types";

/** Visual identity of each agent. Full class strings so Tailwind can see them. */
export const AGENTS: Record<
  AgentId,
  {
    name: string;
    role: string;
    emoji: string;
    avatar: string;
    text: string;
    bubble: string;
    grad: string;
    dot: string;
    tagline: string;
  }
> = {
  mastermind: {
    name: "Mastermind",
    role: "Plans & delegates",
    emoji: "🧠",
    avatar: "bg-violet-500/15 ring-violet-500/50",
    text: "text-violet-600 dark:text-violet-300",
    bubble: "border-violet-500/30 bg-violet-500/[0.06]",
    grad: "from-violet-500 to-fuchsia-500",
    dot: "bg-violet-500",
    tagline: "Breaks the problem into steps. Never lifts a finger.",
  },
  workhorse: {
    name: "Workhorse",
    role: "Does the work",
    emoji: "🛠️",
    avatar: "bg-blue-500/15 ring-blue-500/50",
    text: "text-blue-600 dark:text-blue-300",
    bubble: "border-blue-500/30 bg-blue-500/[0.06]",
    grad: "from-blue-500 to-cyan-400",
    dot: "bg-blue-500",
    tagline: "Drafts the schedule, budget and checklist. Fixes what's sent back.",
  },
  advocate: {
    name: "Devil's Advocate",
    role: "Finds what breaks",
    emoji: "😈",
    avatar: "bg-rose-500/15 ring-rose-500/50",
    text: "text-rose-600 dark:text-rose-300",
    bubble: "border-rose-500/30 bg-rose-500/[0.06]",
    grad: "from-rose-500 to-orange-400",
    dot: "bg-rose-500",
    tagline: "Rejects weak drafts. Approves only when code and logic agree.",
  },
};

export const SEVERITY_STYLE: Record<Severity, string> = {
  high: "bg-rose-600 text-white",
  medium: "bg-amber-500 text-black",
  low: "bg-slate-500 text-white",
};

export const DELIVERABLE_LABEL: Record<DeliverableKind, string> = {
  budget: "Budget",
  schedule: "Schedule",
  checklist: "Checklist",
};
export const DELIVERABLE_EMOJI: Record<DeliverableKind, string> = {
  budget: "💰",
  schedule: "🗓️",
  checklist: "✅",
};
