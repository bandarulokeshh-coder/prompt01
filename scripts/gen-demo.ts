/**
 * Generates src/lib/demo-run.json — a believable recorded run for
 * College Fest · 300 guests · INR 20,000.
 *
 * The check results inside the recording are computed by the REAL deterministic
 * checks (src/lib/checks.ts), so the demo is honest: round 1 genuinely fails.
 *
 * Run: npx tsx scripts/gen-demo.ts
 */
import { writeFileSync } from "node:fs";
import { runChecks } from "../src/lib/checks";
import { EVENT_RULES } from "../src/lib/rules";
import type {
  AdvocateReview,
  AgentEvent,
  BudgetContent,
  ChecklistContent,
  DemoRun,
  Deliverables,
  EventInput,
  FinalPlan,
  History,
  Issue,
  MastermindPlan,
  ScheduleContent,
  WorkhorseResult,
} from "../src/types";

const input: EventInput = { eventType: "college_fest", date: "2099-01-01", budget: 20000, guests: 300 };
const NOW = new Date("2026-01-01T00:00:00");

const plan: MastermindPlan = {
  event_summary:
    "A one-day college fest for 300 students on a tight ₹20,000 budget (about ₹67 per head). The big challenge is paying for sound, security and safety without overspending on food.",
  key_risks: [
    "Only ₹67 per guest: food and decor can quietly eat the whole budget",
    "Noise curfew and permissions for the sound system",
    "300-person crowd flow at the gate and the main stage",
    "Power cut or rain during the outdoor stage events",
  ],
  steps: [
    { id: "S1", task: "Split the budget across must-haves first (sound, security, safety), then nice-to-haves", deliverable: "budget", constraints: ["Total must equal ₹20,000 exactly", "Keep a 5–10% contingency", "Food capped at light refreshments for 300"] },
    { id: "S2", task: "Price sponsor-dependent items conservatively so a missing sponsor doesn't break the plan", deliverable: "budget", constraints: ["Assume ₹0 sponsor income", "Prizes and certificates scale with participants"] },
    { id: "S3", task: "Build the day timeline from setup to teardown inside the venue window", deliverable: "schedule", constraints: ["Venue window 08:00–20:00", "No overlapping slots", "Lunch break for 300 people ≥ 45 min"] },
    { id: "S4", task: "Place sponsor showcase and inauguration where attendance is highest", deliverable: "schedule", constraints: ["Sponsor slot must not clash with competitions", "Sound-heavy events end before the noise curfew"] },
    { id: "S5", task: "List permissions, vendor confirmations and payments with lead times", deliverable: "checklist", constraints: ["College admin + police/noise permission", "Advance payments tracked with owners"] },
    { id: "S6", task: "Cover safety: first aid, power backup, security and crowd control", deliverable: "checklist", constraints: ["Every item has owner, deadline and priority", "Include rain plan"] },
  ],
};

/* ───────────────────────── Round 1 (flawed first draft) ───────────────────────── */
const budget1: BudgetContent = {
  total: 20000,
  items: [
    { category: "Sound system & mics", amount: 4500, reason: "PA system, 2 wireless mics and a technician for 10 hours" },
    { category: "Stage, tent & decor", amount: 3800, reason: "Basic stage, 2 tents for registration and sponsor desks, banners" },
    { category: "Food & refreshments", amount: 5500, reason: "Water and snacks for 300 guests, about ₹18 each" },
    { category: "Security & crowd control", amount: 2000, reason: "2 hired guards plus volunteer vests" },
    { category: "Printing & signage", amount: 1700, reason: "Passes, posters, directional signs" },
    { category: "Prizes & certificates", amount: 2200, reason: "Winner prizes for 6 events and participation certificates" },
    { category: "Permissions & fees", amount: 1000, reason: "Police and noise permissions, college facility fee" },
    { category: "Marketing & misc", amount: 800, reason: "Social media promotion and small purchases" },
  ],
};
const schedule1: ScheduleContent = {
  slots: [
    { start: "08:00", end: "09:30", activity: "Venue setup & sound check", owner: "Logistics lead" },
    { start: "09:30", end: "10:00", activity: "Registration & gate opens", owner: "Registration lead" },
    { start: "10:00", end: "10:45", activity: "Inauguration & welcome", owner: "Faculty coordinator" },
    { start: "10:45", end: "12:30", activity: "Tech quiz & coding rounds", owner: "Events team" },
    { start: "12:00", end: "13:00", activity: "Sponsor showcase", owner: "Sponsorship lead" },
    { start: "13:00", end: "14:00", activity: "Lunch break", owner: "Catering lead" },
    { start: "14:00", end: "16:00", activity: "Cultural performances", owner: "Cultural head" },
    { start: "16:00", end: "17:00", activity: "Finals", owner: "Events team" },
    { start: "17:00", end: "17:30", activity: "Prize distribution", owner: "Faculty coordinator" },
    { start: "17:30", end: "18:30", activity: "Valedictory & closing", owner: "Organising lead" },
    { start: "18:30", end: "20:30", activity: "Teardown & cleanup", owner: "Logistics lead" },
  ],
};
const checklistCommon: ChecklistContent["items"] = [
  { task: "Get written permission from the college administration", owner: "Faculty coordinator", deadline: "T-21 days", priority: "high" },
  { task: "Apply for police and noise permission for the sound system", owner: "Organising lead", deadline: "T-14 days", priority: "high" },
  { task: "Book sound and stage vendor and pay the advance", owner: "Logistics lead", deadline: "T-14 days", priority: "high" },
  { task: "Open registrations and share QR entry passes", owner: "Registration lead", deadline: "T-10 days", priority: "medium" },
  { task: "Sign up sponsors and agree on banner placement", owner: "Sponsorship lead", deadline: "T-10 days", priority: "medium" },
  { task: "Recruit and brief 30 volunteers", owner: "Volunteer lead", deadline: "T-5 days", priority: "high" },
  { task: "Print passes, signage and certificates", owner: "Design lead", deadline: "T-5 days", priority: "medium" },
  { task: "Reconfirm sound, tent and refreshment vendors in writing", owner: "Logistics lead", deadline: "T-3 days", priority: "high" },
  { task: "Run a full sound and mic check", owner: "Technical lead", deadline: "T-1 days", priority: "high" },
  { task: "Brief security guards on gate flow and crowd control", owner: "Security lead", deadline: "T-1 days", priority: "high" },
  { task: "Settle final vendor payments", owner: "Treasurer", deadline: "T-0 days", priority: "high" },
  { task: "Clean up venue and dispose of waste", owner: "Logistics lead", deadline: "T-0 days", priority: "medium" },
];
const checklist1: ChecklistContent = {
  items: [
    ...checklistCommon,
    { task: "Collect sponsor banners", owner: "", deadline: "T-4 days", priority: "medium" },
  ],
};

/* ───────────────────────── Round 2 (fixed) ───────────────────────── */
const budget2: BudgetContent = {
  total: 20000,
  items: [
    { category: "Sound system & mics", amount: 4000, reason: "PA system, 2 mics, technician; negotiated down by dropping the second speaker stack" },
    { category: "Stage, tent & decor", amount: 3200, reason: "Basic stage and 2 tents; banners reused from last year" },
    { category: "Food & refreshments", amount: 4300, reason: "Water plus light snacks for 300 guests, about ₹14 each" },
    { category: "Security & crowd control", amount: 2000, reason: "2 hired guards plus volunteer vests" },
    { category: "Printing & signage", amount: 1500, reason: "Passes, posters, directional signs" },
    { category: "Prizes & certificates", amount: 1800, reason: "Prizes for 6 events and e-certificates" },
    { category: "Permissions & fees", amount: 400, reason: "Police/noise permission and college facility fee" },
    { category: "Generator backup (fuel + rental)", amount: 800, reason: "Power backup for stage and sound" },
    { category: "First aid & safety kit", amount: 500, reason: "First aid kit, ORS, fire extinguisher check" },
    { category: "Contingency (7.5%)", amount: 1500, reason: "Buffer for no-shows, price changes and rain cover" },
  ],
};
const schedule2: ScheduleContent = {
  slots: [
    { start: "08:00", end: "09:30", activity: "Venue setup & sound check", owner: "Logistics lead" },
    { start: "09:30", end: "10:00", activity: "Registration & gate opens", owner: "Registration lead" },
    { start: "10:00", end: "10:45", activity: "Inauguration & welcome", owner: "Faculty coordinator" },
    { start: "10:45", end: "12:30", activity: "Tech quiz & coding rounds", owner: "Events team" },
    { start: "12:30", end: "13:00", activity: "Sponsor showcase", owner: "Sponsorship lead" },
    { start: "13:00", end: "14:00", activity: "Lunch break", owner: "Catering lead" },
    { start: "14:00", end: "16:00", activity: "Cultural performances", owner: "Cultural head" },
    { start: "16:00", end: "17:00", activity: "Finals", owner: "Events team" },
    { start: "17:00", end: "17:30", activity: "Prize distribution", owner: "Faculty coordinator" },
    { start: "17:30", end: "18:15", activity: "Valedictory & closing", owner: "Organising lead" },
    { start: "18:15", end: "19:45", activity: "Teardown & cleanup", owner: "Logistics lead" },
  ],
};
const checklist2: ChecklistContent = {
  items: [
    ...checklistCommon,
    { task: "Collect sponsor banners", owner: "Sponsorship lead", deadline: "T-4 days", priority: "medium" },
    { task: "Arrange a diesel generator as power backup for stage and sound", owner: "Technical lead", deadline: "T-5 days", priority: "high" },
    { task: "Set up a first aid desk with kit and an on-call doctor's number", owner: "Medical volunteer lead", deadline: "T-3 days", priority: "high" },
    { task: "Decide the rain plan and announce the indoor fallback hall", owner: "Organising lead", deadline: "T-1 days", priority: "medium" },
  ],
};

const wr = <K extends "budget" | "schedule" | "checklist">(
  kind: K,
  content: WorkhorseResult<K>["content"],
  assumptions: string[],
  revision_notes: string,
): WorkhorseResult<K> => ({ deliverable: kind, content, assumptions, revision_notes });

const w1 = {
  budget: wr("budget", budget1, ["No sponsor income assumed", "Venue is provided free by the college", "Volunteers are unpaid"], "First draft."),
  schedule: wr("schedule", schedule1, ["Single-day event", "Venue available 08:00–20:00", "Lunch served on campus"], "First draft."),
  checklist: wr("checklist", checklist1, ["Organising committee of ~30 volunteers", "College admin approval takes ~3 weeks"], "First draft."),
};
const w2 = {
  budget: wr(
    "budget",
    budget2,
    ["No sponsor income assumed", "Venue is provided free by the college", "Volunteers are unpaid"],
    "Trimmed sound, stage, food, printing and prizes by ₹1,500 + ₹1,500 contingency so the lines add up to exactly ₹20,000; added generator and first aid lines.",
  ),
  schedule: wr(
    "schedule",
    schedule2,
    ["Single-day event", "Venue available 08:00–20:00", "Lunch served on campus"],
    "Moved Sponsor showcase to 12:30–13:00 (no clash with quiz rounds); shortened valedictory and teardown so everything ends by 19:45.",
  ),
  checklist: wr(
    "checklist",
    checklist2,
    ["Organising committee of ~30 volunteers", "College admin approval takes ~3 weeks"],
    "Assigned the sponsor-banner task; added power backup, first aid desk and rain plan items.",
  ),
};

const c1 = runChecks(input, { budget: budget1, schedule: schedule1, checklist: checklist1 }, NOW);
const c2 = runChecks(input, { budget: budget2, schedule: schedule2, checklist: checklist2 }, NOW);
const expectFail = ["budget_sum", "budget_contingency", "schedule_no_overlap", "schedule_in_window", "checklist_complete", "checklist_coverage"];
if (JSON.stringify(c1.failures.map((f) => f.id).sort()) !== JSON.stringify([...expectFail].sort()))
  throw new Error("Round 1 failures unexpected: " + c1.failures.map((f) => f.id).join(","));
if (!c2.passed) throw new Error("Round 2 should pass: " + JSON.stringify(c2.failures));

const issues1: Issue[] = [
  { severity: "high", deliverable: "budget", where: "Budget › total", problem: "Line items add up to ₹21,500 but the total is ₹20,000: over by ₹1,500.", fix: "Cut ₹1,500 across sound, stage, food and prizes so the lines sum to exactly ₹20,000.", check_id: "budget_sum", source: "advocate" },
  { severity: "high", deliverable: "budget", where: "Budget › contingency", problem: "There is no contingency line. One no-show vendor or a rain-day tent upgrade would blow the budget.", fix: "Add a 7.5% contingency (₹1,500) and shrink the other lines to fund it.", check_id: "budget_contingency", source: "advocate" },
  { severity: "high", deliverable: "schedule", where: "Schedule › 12:00 Sponsor showcase", problem: "Sponsor showcase (12:00–13:00) overlaps the Tech quiz & coding rounds (10:45–12:30). Sponsors would be talking to an empty room.", fix: "Move the showcase to 12:30–13:00, right before lunch when the crowd is largest.", check_id: "schedule_no_overlap", source: "advocate" },
  { severity: "high", deliverable: "schedule", where: "Schedule › Teardown & cleanup", problem: "Teardown runs to 20:30 but the venue window closes at 20:00 — you'd be fined or locked out.", fix: "Shorten valedictory and teardown so everything finishes by 19:45.", check_id: "schedule_in_window", source: "advocate" },
  { severity: "high", deliverable: "checklist", where: "Checklist › safety coverage", problem: "No item covers power backup or first aid. For 300 people outdoors, one power cut or fainting case becomes a crisis.", fix: "Add a generator/power backup item and a first aid desk item with owners and deadlines.", check_id: "checklist_coverage", source: "advocate" },
  { severity: "medium", deliverable: "checklist", where: "Checklist › Collect sponsor banners", problem: "This task has no owner, so nobody will do it.", fix: "Assign the Sponsorship lead.", check_id: "checklist_complete", source: "advocate" },
];
const review1: AdvocateReview = {
  approved: false,
  score: 4,
  verdict: "Six cracks in the foundation. Nobody is walking into this fest until they're fixed.",
  issues: issues1,
  risks: ["Outdoor stage is exposed to rain", "Single entry gate may bottleneck 300 people at 09:30"],
};
const review2: AdvocateReview = {
  approved: true,
  score: 9,
  verdict: "I came to break it and, annoyingly, it holds up. Approved.",
  issues: [],
  risks: [
    "Food is only ~₹14 per head: keep it to water and light snacks and enforce the cap",
    "Noise permission is the single point of failure: confirm it in writing by T-7 days",
    "If sponsors pull out, prizes (₹1,800) are the first line to trim, not safety",
  ],
};

const history: History = {
  budget: [
    { version: 1, round: 1, result: w1.budget },
    { version: 2, round: 2, result: w2.budget },
  ],
  schedule: [
    { version: 1, round: 1, result: w1.schedule },
    { version: 2, round: 2, result: w2.schedule },
  ],
  checklist: [
    { version: 1, round: 1, result: w1.checklist },
    { version: 2, round: 2, result: w2.checklist },
  ],
};
const deliverables: Deliverables = w2;

const finalPlan: FinalPlan = {
  input,
  mode: "demo",
  plan,
  window: EVENT_RULES.college_fest.window,
  deliverables,
  history,
  reviews: [
    { round: 1, checks: c1, review: review1 },
    { round: 2, checks: c2, review: review2 },
  ],
  stats: { score: 9, rounds: 2, issuesFixed: issues1.length, checksPassed: c2.passedCount, checksTotal: c2.total, approved: true },
  remainingRisks: review2.risks,
};

const events: { delay: number; event: AgentEvent }[] = [];
const push = (delay: number, event: AgentEvent) => events.push({ delay, event });

push(2600, { type: "mastermind_plan", plan });
(["budget", "schedule", "checklist"] as const).forEach((k, i) =>
  push(i === 0 ? 500 : 180, { type: "workhorse_start", round: 1, deliverable: k, mode: "draft", issueCount: 0 }),
);
push(4200, { type: "workhorse_done", round: 1, deliverable: "schedule", mode: "draft", version: 1, result: w1.schedule });
push(1300, { type: "workhorse_done", round: 1, deliverable: "budget", mode: "draft", version: 1, result: w1.budget });
push(1500, { type: "workhorse_done", round: 1, deliverable: "checklist", mode: "draft", version: 1, result: w1.checklist });
push(800, { type: "checks_result", round: 1, result: c1 });
push(4600, { type: "advocate_review", round: 1, review: review1 });
push(1100, { type: "revision_start", round: 2, issues: issues1 });
(["budget", "schedule", "checklist"] as const).forEach((k, i) =>
  push(i === 0 ? 300 : 150, {
    type: "workhorse_start",
    round: 2,
    deliverable: k,
    mode: "fix",
    issueCount: issues1.filter((x) => x.deliverable === k).length,
  }),
);
push(3800, { type: "workhorse_done", round: 2, deliverable: "schedule", mode: "fix", version: 2, result: w2.schedule });
push(1200, { type: "workhorse_done", round: 2, deliverable: "checklist", mode: "fix", version: 2, result: w2.checklist });
push(1400, { type: "workhorse_done", round: 2, deliverable: "budget", mode: "fix", version: 2, result: w2.budget });
push(800, { type: "checks_result", round: 2, result: c2 });
push(4000, { type: "advocate_review", round: 2, review: review2 });
push(900, { type: "final_plan", plan: finalPlan });

const run: DemoRun = { recordedFor: input, events };
writeFileSync("src/lib/demo-run.json", JSON.stringify(run, null, 1));
console.log(
  `demo-run.json written: ${events.length} events, ~${Math.round(events.reduce((s, e) => s + e.delay, 0) / 1000)}s. Round 1 failed ${c1.failures.length}/14 checks, round 2 passed ${c2.passedCount}/14.`,
);
