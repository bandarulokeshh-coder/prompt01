import type { ErrorCode, EventInput, EventType } from "../types";
import { EVENT_RULES, EVENT_TYPE_LIST, minimumBudget } from "./rules";
import { inr, isPastDate } from "./checks";

export interface ValidationError {
  code: ErrorCode;
  field: "eventType" | "date" | "budget" | "guests";
  message: string;
  suggestion?: string;
}

export const LIMITS = { minGuests: 5, maxGuests: 5000, minBudget: 1000, maxBudget: 100_000_000 };

/**
 * Validates and normalises raw input. Inputs are DATA: the event type is an
 * enum and everything else is numeric/ISO date, so no free text ever reaches
 * a prompt (a first layer of prompt-injection defence).
 */
export function validateInput(
  raw: unknown,
  now: Date = new Date(),
): { ok: true; input: EventInput } | { ok: false; error: ValidationError } {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const eventType = r.eventType;
  if (typeof eventType !== "string" || !EVENT_TYPE_LIST.includes(eventType as EventType)) {
    return { ok: false, error: { code: "invalid_input", field: "eventType", message: "Pick an event type." } };
  }
  const date = typeof r.date === "string" ? r.date.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    return { ok: false, error: { code: "invalid_input", field: "date", message: "Choose a valid event date." } };
  }
  if (isPastDate(date, now)) {
    return {
      ok: false,
      error: {
        code: "past_date",
        field: "date",
        message: "That date is in the past.",
        suggestion: "Pick today or a future date so deadlines like “T-7 days” make sense.",
      },
    };
  }
  const guests = Math.round(Number(r.guests));
  if (!Number.isFinite(guests) || guests < LIMITS.minGuests || guests > LIMITS.maxGuests) {
    return {
      ok: false,
      error: {
        code: "invalid_input",
        field: "guests",
        message: `Guests must be between ${LIMITS.minGuests} and ${LIMITS.maxGuests.toLocaleString("en-IN")}.`,
      },
    };
  }
  const budget = Math.round(Number(r.budget));
  if (!Number.isFinite(budget) || budget < LIMITS.minBudget || budget > LIMITS.maxBudget) {
    return {
      ok: false,
      error: {
        code: "invalid_input",
        field: "budget",
        message: `Budget must be between ${inr(LIMITS.minBudget)} and ${inr(LIMITS.maxBudget)}.`,
      },
    };
  }
  const min = minimumBudget(eventType as EventType, guests);
  if (budget < min) {
    const rule = EVENT_RULES[eventType as EventType];
    return {
      ok: false,
      error: {
        code: "budget_too_low",
        field: "budget",
        message: `${inr(budget)} for ${guests.toLocaleString("en-IN")} guests is only ${inr(budget / guests)} per head — too thin for a ${rule.label.toLowerCase()}.`,
        suggestion: `We suggest at least ${inr(min)} (≈ ${inr(rule.minPerGuest)} per guest), or fewer guests.`,
      },
    };
  }
  return { ok: true, input: { eventType: eventType as EventType, date, guests, budget } };
}
