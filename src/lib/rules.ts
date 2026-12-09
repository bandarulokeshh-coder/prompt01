import type { EventType } from "../types";

/**
 * Per-event-type rules used by validation, deterministic checks, prompts and UI.
 * All money is INR. `window` is the venue booking window: the whole schedule
 * (setup + event + teardown) must fit inside it.
 */
export interface EventRule {
  label: string;
  emoji: string;
  blurb: string;
  /** Hard floor: below this per guest the plan is unrealistic */
  minPerGuest: number;
  /** Above this the plan is probably over-engineered / hallucinated */
  maxPerGuest: number;
  window: { start: string; end: string };
  /** Hints the Mastermind must tailor steps to */
  focus: string[];
}

export const EVENT_RULES: Record<EventType, EventRule> = {
  college_fest: {
    label: "College Fest",
    emoji: "🎪",
    blurb: "Stages, sponsors, crowds",
    minPerGuest: 40,
    maxPerGuest: 1500,
    window: { start: "08:00", end: "20:00" },
    focus: ["permissions (college admin, police/noise NOC)", "sound system", "security & crowd control", "sponsors"],
  },
  workshop: {
    label: "Workshop",
    emoji: "🛠️",
    blurb: "Speakers, kits, certificates",
    minPerGuest: 150,
    maxPerGuest: 4000,
    window: { start: "08:30", end: "18:00" },
    focus: ["speaker logistics", "equipment (projector, mics, wifi)", "materials & kits", "certificates"],
  },
  birthday: {
    label: "Birthday",
    emoji: "🎂",
    blurb: "Cake, decor, fun",
    minPerGuest: 200,
    maxPerGuest: 5000,
    window: { start: "16:00", end: "22:30" },
    focus: ["cake", "decor", "food & drinks", "entertainment"],
  },
  wedding: {
    label: "Wedding",
    emoji: "💍",
    blurb: "Rituals, feasts, families",
    minPerGuest: 800,
    maxPerGuest: 25000,
    window: { start: "09:00", end: "23:30" },
    focus: ["venue & mandap", "catering", "photography", "guest accommodation & transport"],
  },
  corporate: {
    label: "Corporate",
    emoji: "💼",
    blurb: "Offsites, launches, mixers",
    minPerGuest: 500,
    maxPerGuest: 15000,
    window: { start: "08:00", end: "19:00" },
    focus: ["venue & AV", "catering", "agenda & speakers", "branding & swag"],
  },
};

export const EVENT_TYPE_LIST = Object.keys(EVENT_RULES) as EventType[];

/** Smallest sensible budget, rounded up to the nearest 500 INR. */
export function minimumBudget(eventType: EventType, guests: number): number {
  const raw = EVENT_RULES[eventType].minPerGuest * guests;
  return Math.ceil(raw / 500) * 500;
}
