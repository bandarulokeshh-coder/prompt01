/**
 * Unit-style tests for the deterministic checks.
 * Run with:  npx tsx --test src/lib/checks.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHECK_COUNT, runChecks, toMinutes } from "./checks";
import { validateInput } from "./validate";
import type { BudgetContent, ChecklistContent, EventInput, ScheduleContent } from "../types";

const NOW = new Date("2026-01-01T00:00:00");
const input: EventInput = { eventType: "college_fest", date: "2026-02-01", budget: 20000, guests: 300 };

const budget: BudgetContent = {
  total: 20000,
  items: [
    { category: "Sound", amount: 5000, reason: "" },
    { category: "Food", amount: 13500, reason: "" },
    { category: "Contingency", amount: 1500, reason: "" },
  ],
};
const schedule: ScheduleContent = {
  slots: [
    { start: "08:00", end: "09:00", activity: "Setup", owner: "A" },
    { start: "09:00", end: "13:00", activity: "Events", owner: "B" },
    { start: "13:00", end: "14:00", activity: "Lunch break", owner: "C" },
    { start: "14:00", end: "15:00", activity: "Teardown and cleanup", owner: "D" },
  ],
};
const checklist: ChecklistContent = {
  items: [
    "Get permissions from admin",
    "Arrange power backup generator",
    "Set up first aid kit",
    "Pay vendor advance payment",
    "Reconfirm vendors",
    "Post-event cleanup",
  ].map((task) => ({ task, owner: "Lead", deadline: "T-7 days", priority: "high" })),
};

test("14 checks run and a clean draft passes", () => {
  const r = runChecks(input, { budget, schedule, checklist }, NOW);
  assert.equal(CHECK_COUNT, 14);
  assert.equal(r.total, 14);
  assert.deepEqual(r.failures, []);
  assert.equal(r.passed, true);
});

test("budget sum mismatch is caught", () => {
  const bad = { ...budget, items: [...budget.items, { category: "Extra", amount: 1500, reason: "" }] };
  const r = runChecks(input, { budget: bad, schedule, checklist }, NOW);
  assert.ok(r.failures.some((f) => f.id === "budget_sum"));
});

test("missing contingency is caught", () => {
  const bad = { total: 20000, items: [{ category: "All", amount: 20000, reason: "" }] };
  const r = runChecks(input, { budget: bad, schedule, checklist }, NOW);
  assert.ok(r.failures.some((f) => f.id === "budget_contingency"));
});

test("zero amount is caught", () => {
  const bad = { total: 20000, items: [...budget.items, { category: "Free", amount: 0, reason: "" }] };
  const r = runChecks(input, { budget: bad, schedule, checklist }, NOW);
  assert.ok(r.failures.some((f) => f.id === "budget_positive"));
});

test("per-guest sanity range", () => {
  const r = runChecks({ ...input, guests: 3000 }, { budget, schedule, checklist }, NOW);
  assert.ok(r.failures.some((f) => f.id === "budget_per_guest"));
});

test("schedule overlap, backwards slot and window overrun are caught", () => {
  const bad: ScheduleContent = {
    slots: [
      ...schedule.slots.slice(0, 2),
      { start: "12:00", end: "13:00", activity: "Overlapping talk", owner: "X" },
      { start: "15:00", end: "14:00", activity: "Backwards", owner: "X" },
      { start: "19:00", end: "21:00", activity: "Cleanup late", owner: "X" },
    ],
  };
  const r = runChecks(input, { budget, schedule: bad, checklist }, NOW);
  const ids = r.failures.map((f) => f.id);
  assert.ok(ids.includes("schedule_valid_times"));
  const r2 = runChecks(
    input,
    { budget, schedule: { slots: [...schedule.slots, { start: "14:30", end: "15:30", activity: "Overlap", owner: "X" }] }, checklist },
    NOW,
  );
  assert.ok(r2.failures.some((f) => f.id === "schedule_no_overlap"));
  const r3 = runChecks(
    input,
    { budget, schedule: { slots: [...schedule.slots, { start: "19:00", end: "21:00", activity: "Cleanup late", owner: "X" }] }, checklist },
    NOW,
  );
  assert.ok(r3.failures.some((f) => f.id === "schedule_in_window"));
});

test("checklist gaps are caught", () => {
  const bad: ChecklistContent = {
    items: [{ task: "Buy banners", owner: "", deadline: "soon", priority: "urgent" }],
  };
  const ids = runChecks(input, { budget, schedule, checklist: bad }, NOW).failures.map((f) => f.id);
  assert.ok(ids.includes("checklist_complete"));
  assert.ok(ids.includes("checklist_deadlines"));
  assert.ok(ids.includes("checklist_coverage"));
});

test("past date is caught", () => {
  const r = runChecks({ ...input, date: "2025-01-01" }, { budget, schedule, checklist }, NOW);
  assert.ok(r.failures.some((f) => f.id === "date_not_past"));
});

test("toMinutes", () => {
  assert.equal(toMinutes("09:30"), 570);
  assert.ok(Number.isNaN(toMinutes("25:00")));
});

test("validateInput suggests a minimum budget", () => {
  const v = validateInput({ ...input, budget: 5000 }, NOW);
  assert.equal(v.ok, false);
  if (!v.ok) {
    assert.equal(v.error.code, "budget_too_low");
    assert.match(v.error.suggestion ?? "", /12,000/);
  }
  assert.equal(validateInput(input, NOW).ok, true);
  const p = validateInput({ ...input, date: "2020-01-01" }, NOW);
  assert.ok(!p.ok && p.error.code === "past_date");
});
