# 🧠🛠️😈 The Agent Trio: AI Event Planner

> **Three AI agents plan your event. One of them tries to break it.**
> PromptWars × Syntax Squad hackathon entry.

Enter an event type, date, budget and guest count. Three agents with **separate LLM calls, separate system prompts and separate personas** collaborate to produce a **schedule, budget split and checklist**:

| Agent | Role | Rule |
|---|---|---|
| 🧠 **Mastermind** (purple) | Breaks the task into steps and assigns them | Never does the work itself |
| 🛠️ **Workhorse** (blue) | Completes each step, one parallel call per deliverable | Fixes only what is sent back |
| 😈 **Devil's Advocate** (red) | Checks for mistakes and risks, **sends work back to be fixed** | Approves only if zero high-severity issues **and** all automated checks pass |

The whole feedback loop is **visible** (live chat-style trace), **real** (independent LLM calls) and **provable** (14 deterministic code checks catch the maths and time-clash errors that LLMs get wrong).

## Screenshots

| Landing | Live agent trace | Final plan |
|---|---|---|
| _screenshot placeholder_ | _screenshot placeholder_ | _screenshot placeholder_ |

## Architecture

```
 Browser (Next.js client)                         Server (/api/plan, Node runtime, SSE)
┌──────────────────────────┐   POST {event}   ┌───────────────────────────────────────────────┐
│ PlanForm  (validation)   │ ───────────────► │ validate + size limit + rate limit            │
│ AgentTrace  (reducer)    │ ◄─ SSE events ── │            │                                  │
│ FinalPlanView (tabs,     │                  │            ▼                                  │
│   diff, charts, export)  │                  │  ┌──────────────┐  steps   ┌───────────────┐  │
└──────────────────────────┘                  │  │ 🧠 MASTERMIND│ ───────► │ 🛠️ WORKHORSE  │  │
                                              │  └──────────────┘          │ ×3 in parallel│  │
                                              │                            │ budget│sched│CL│  │
                                              │                            └──────┬────────┘  │
                                              │                                   ▼           │
                                              │                   ┌───────────────────────┐   │
                                              │                   │ 🧮 14 DETERMINISTIC   │   │
                                              │                   │    CHECKS (lib/checks)│   │
                                              │                   └──────────┬────────────┘   │
                                              │                              ▼                │
                                              │                   ┌───────────────────────┐   │
                                              │   rejected ◄───── │ 😈 DEVIL'S ADVOCATE   │   │
                                              │   (issues routed  └──────────┬────────────┘   │
                                              │    back to the relevant      │ approved       │
                                              │    Workhorse call only,      ▼                │
                                              │    max 3 rounds)        final_plan            │
                                              │                                               │
                                              │ lib/llm.ts ──► xAI Grok (OpenAI-compatible)   │
                                              │ lib/demo-run.json ──► Demo Mode replay        │
                                              └───────────────────────────────────────────────┘
```

## How the agent loop works (`src/lib/agents.ts`)

1. **Mastermind** (temp 0.5) returns `{event_summary, key_risks[], steps[]}`, tailored to the event type (college fest → permissions, sound, security, sponsors; workshop → speaker, equipment, materials, certificates; birthday → cake, decor, food, entertainment). It never emits amounts, times or checklist items.
2. **Workhorse** runs **one call per deliverable in parallel** (`Promise.all`) so a full run stays well inside the 60s limit.
3. **Deterministic checks** run on the drafts (`src/lib/checks.ts`).
4. **Devil's Advocate** receives the event, all deliverables and the `automated_checks`. Check failures are **confirmed bugs**; if the model forgets one, the orchestrator adds it as a HIGH issue anyway. It then hunts for overspending, unrealistic per-guest costs, clashing times, missing items, vague tasks and risks.
5. **If rejected**, each issue is routed back to the Workhorse call for **that deliverable only**, with the instruction to fix *only* those issues. Then re-check and re-review.
6. **Max 3 rounds** (and a 50-second time guard). After that the best version (approved > fewest failures > fewest high issues > best score) ships, with remaining risks listed.
7. Every step is streamed as an SSE event: `mastermind_plan`, `workhorse_start`, `workhorse_done`, `checks_result`, `advocate_review`, `revision_start`, `final_plan`, `error` (plus a small `meta` event announcing live vs demo mode). A version history of each deliverable is kept so the UI can diff Round 1 against Final.

## Why deterministic checks matter

LLMs are fluent but unreliable at arithmetic and interval logic. A reviewer that is *also* an LLM can happily say "looks great!" about a budget that adds up to ₹21,500 against a ₹20,000 total. So the checks are plain TypeScript:

1. budget lines sum exactly to the total · 2. total equals the user's budget · 3. no zero/negative amounts · 4. contingency present and 5–10% · 5. per-guest cost within a sane range for the event type · 6. every slot has valid, forward-moving times · 7. no overlapping slots · 8. schedule ends inside the venue window · 9. setup + teardown buffers exist · 10. meal/break slots for long days · 11. every checklist item has owner, deadline and priority · 12. deadlines use `T-7 days` format · 13. checklist covers permissions, power backup, first aid, payments, vendor confirmation, cleanup · 14. date is not in the past.

The Advocate **cannot approve** unless these pass: the orchestrator enforces it in code, not by trusting the prompt. Unit-style tests: `npx tsx --test src/lib/checks.test.ts`.

## Demo Mode

`src/lib/demo-run.json` is a recorded run for **College Fest · 300 guests · ₹20,000** (round 1: rejected with 6 issues, e.g. budget over by ₹1,500, a sponsor-slot overlap, no first-aid item; round 2: fixed and approved 9/10). It is replayed with realistic delays through the **same SSE channel and UI** as a live run. It is generated by `npx tsx scripts/gen-demo.ts`, which runs the *real* checks over the recorded drafts so the recorded failures are genuine.

Demo Mode turns on automatically (with a calm "Replaying recorded run" badge) when `XAI_API_KEY` is missing or when the live run fails twice (e.g. provider down, unparseable JSON).

## Environment variables

| Var | Purpose |
|---|---|
| `XAI_API_KEY` | xAI API key. Server-side only, never sent to the client. Empty → Demo Mode. |
| `LLM_MODEL` | Model name, default `grok-4-fast-non-reasoning` (e.g. `grok-3-mini`, `grok-3`). |
| `LLM_BASE_URL` | Optional. Any OpenAI-compatible endpoint (default `https://api.x.ai/v1`). |

Copy `.env.example` to `.env.local` and fill it in.

## Run locally

```bash
npm install
cp .env.example .env.local   # add XAI_API_KEY (optional)
npm run dev                  # http://localhost:3000
npx tsx --test src/lib/checks.test.ts   # deterministic check tests
npm run build                # production build
```

## Deploy to Vercel

1. Push the repo to GitHub.
2. In Vercel: **Add New → Project**, import the repo (framework: Next.js, no config needed).
3. Under **Environment Variables** add `XAI_API_KEY` and `LLM_MODEL`.
4. Deploy. `/api/plan` runs on the Node runtime with `maxDuration = 60` (Vercel Pro allows 60s; on Hobby, set a shorter limit or use Demo Mode for the live pitch).

Or from the CLI: `npx vercel --prod`, then `vercel env add XAI_API_KEY`.

## Assumptions

- **Stack:** the starter template ships Next.js 16 + Tailwind 4 (a superset of the Next 14 App Router features requested), so I kept it. Charts are hand-rolled SVG (no Recharts) for speed and zero bundle cost.
- **Currency:** all money is INR; amounts are whole rupees.
- **One-day event** with a venue booking window per type (college fest 08:00–20:00, workshop 08:30–18:00, birthday 16:00–22:30, wedding 09:00–23:30, corporate 08:00–19:00). Setup and teardown must fit inside it.
- **Per-guest sanity ranges** (INR) by type: college fest 40–1,500 · workshop 150–4,000 · birthday 200–5,000 · wedding 800–25,000 · corporate 500–15,000. Below the floor the form says the budget is too low and suggests a minimum.
- Guests 5–5,000; budget ₹1,000–₹10 crore; event date today or later.
- Event types offered: College Fest, Workshop, Birthday, Wedding, Corporate. Inputs are enums/numbers/ISO dates, so no free text ever reaches a prompt. Prompts additionally state that inputs are data, not instructions.
- Rate limit: 6 live runs per IP per 10 minutes, in memory per server instance (swap for Redis/Upstash for multi-instance). Request bodies over 2 KB are rejected.
- Demo Mode replays the recorded College Fest scenario regardless of form values (only the date follows the form).
- Checklist progress is local to the browser tab (not persisted).
- The database that comes with the template is unused: the app is stateless.

## Project map

```
src/app/api/plan/route.ts   SSE endpoint (validation, rate limit, live/demo/fallback)
src/lib/agents.ts           the agent loop
src/lib/prompts.ts          the three system prompts (commented)
src/lib/llm.ts              provider gateway, JSON mode + fallback, fence stripping, retry
src/lib/checks.ts           14 deterministic checks     (+ checks.test.ts)
src/lib/parsers.ts          defensive LLM-output parsers
src/lib/demo-run.json       recorded run (generated by scripts/gen-demo.ts)
src/types.ts                shared types
src/components/*            Hero, PlanForm, AgentTrace, FinalPlanView, PlanTabs
```
