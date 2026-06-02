---
date: 2026-06-02
topic: agentic-hiring-platform-backend
status: requirements / production spec (v1)
target_stack: TypeScript (Node 20+)
---

# Agentic Hiring Platform — Backend Specification (Production v1)

> Net-new TypeScript backend. Successor to the Python "OpenHire" backend
> (single AI interview + resume ATS). This product expands into a **multi-round,
> agent-driven, software-engineering interview pipeline**. The old repo's behavior is
> captured in `OPENHIRE_BACKEND_SPEC.md` and is reused only as conceptual input —
> this is a clean rebuild, not a port.

---

## 1. Summary

A backend that lets a recruiter set up a software-engineering job once, then runs every
candidate through a **configurable 3-round interview pipeline** — adaptive Q&A (resume /
experience + aptitude), live coding, and system design — where **AI agents drive each
round, score it, and recommend pass/eliminate**. Autonomy is recruiter-controlled: a
**threshold value** auto-gates candidates when agentic mode is on, and a **toggle** hands
the accept/reject decision back to the recruiter. Built on LangGraph.js + Deep Agents.

---

## 2. Problem Frame

Hiring software engineers is slow and expensive at the top of the funnel. A recruiter or
hiring manager spends hours running first-round screens, technical phone screens, take-home
reviews, and live coding sessions — most of which eliminate candidates rather than advance
them. The signal that matters (can this person actually reason about code and systems?)
arrives late, after several scheduled human hours per candidate.

Existing tooling splits the problem badly: ATS products track candidates but don't assess
them; coding-assessment products (HackerRank, CodeSignal) run isolated, static tests with no
conversation and no adaptive follow-up; AI-interview products mostly do one conversational
round and stop. None of them run a **full, adaptive, multi-round technical loop end-to-end
without a human in the chair**, and none let the recruiter dial autonomy up or down per job.

The prior OpenHire backend proved the conversational-interview piece works, but it was a
single round, had no coding or design assessment, stored interview sessions in process memory
(lost on restart, broke across workers), had no real auth, and carried three near-duplicate
interview engines. The cost of that shape is: it can screen-by-conversation, but it can't
actually decide "advance this engineer" with evidence across the dimensions that matter.

---

## 3. Product Thesis & Positioning

- **What it is:** an agentic *interview engine* for software-engineering roles. Recruiter
  configures; agents conduct, score, and recommend; recruiter reviews and (optionally) lets
  the system auto-gate.
- **What it is not:** a full ATS, a job board, a sourcing/CRM tool, or a scheduling product.
  It plugs into hiring; it does not replace the applicant database.
- **Why it wins:** depth on a narrow segment (SWE), a *full* technical loop (talk → code →
  design) rather than one isolated test, and recruiter-tunable autonomy so it fits both
  "let the AI run it" teams and "AI assists, I decide" teams.
- **Durability risk it must answer:** in 2026 every candidate has an AI assistant. The
  product treats AI use as a **per-round, recruiter-controlled variable** — block it with
  integrity signals where raw ability is the signal (Q&A), or allow it and raise difficulty
  where AI-collaboration is the real-world skill (system/DB design).

---

## 4. Actors

- A1. **Recruiter / Hiring Manager** — creates jobs, configures the pipeline (rounds, order,
  AI-permission per round, autonomy toggle, threshold), reviews scores + AI recommendations,
  makes or delegates the accept/reject decision.
- A2. **Candidate** — receives an invite link, runs each round in the browser (chat for Q&A,
  code editor for coding, canvas for system design), gets gated or advanced.
- A3. **Orchestrator Agent (system)** — the pipeline controller: sequences rounds, applies
  gating, persists state, decides advancement based on config + scores.
- A4. **Round Agents (system)** — one specialized agent per round type (Q&A agent, Coding
  agent, System-Design agent) that conducts and produces a structured score.
- A5. **Scoring/Recommendation Agent (system)** — converts round artifacts into normalized
  scores + a pass/eliminate recommendation against the rubric and threshold.
- A6. **Integrity Agent (system)** — collects and scores anti-cheat / AI-usage signals for
  AI-blocked rounds.
- A7. **Admin / Operator** — internal: observability, quota, model config, audit access.

---

## 5. Core Concepts (Domain Glossary)

- **Job** — a SWE role a recruiter is hiring for; owns a **Pipeline Config**.
- **Pipeline Config** — ordered list of **Round Configs** + autonomy settings (agentic
  on/off, threshold) for that job. Per-job, not per-candidate.
- **Round Config** — one round's settings: type (`qa` | `coding` | `system_design`),
  order, AI-permission (`ai_allowed` | `ai_blocked`), difficulty, time limit, weight,
  pass threshold, rubric.
- **Application** — a candidate applying to a job; spawns one **Interview Session**.
- **Interview Session** — a candidate's run through the pipeline; tracks current round,
  per-round status, scores, integrity signals, overall recommendation.
- **Round Run** — one execution of one round within a session; produces a **Round Artifact**.
- **Round Artifact** — durable record of a round: transcript / code + test results / diagram
  + design rationale, plus the structured score and the agent's reasoning.
- **Threshold** — the score a candidate must meet to auto-advance when agentic mode is on.
- **Recommendation** — agent's `advance` | `eliminate` (+ confidence + rationale) per round
  and overall.

---

## 6. Key Flows

- F1. **Recruiter configures a job pipeline**
  - **Trigger:** recruiter creates/edits a job.
  - **Actors:** A1.
  - **Steps:** enter job + criteria → pick rounds + order → per round set AI-permission,
    difficulty, time, weight, pass threshold, rubric → set autonomy (agentic on/off) and the
    overall advancement threshold → publish → get a shareable candidate invite link.
  - **Outcome:** job is live with a versioned, per-job pipeline config.
  - **Covered by:** R1–R8, R40–R44.

- F2. **Candidate runs the pipeline (agentic mode ON)**
  - **Trigger:** candidate opens invite link, consents, starts.
  - **Actors:** A2, A3, A4, A5, A6.
  - **Steps:** identity/consent → Round 1 (Q&A) conducted by Q&A agent → scored → if ≥
    threshold, orchestrator auto-advances, else eliminates (with candidate-facing message) →
    Round 2 (Coding) in sandboxed editor, code executed against tests, scored → gate → Round 3
    (System Design) on canvas, design rationale probed, scored → gate → overall recommendation
    computed → recruiter notified.
  - **Outcome:** session reaches `eliminated` or `completed`; all artifacts + scores persisted.
  - **Covered by:** R10–R38, R45–R52.

- F3. **Candidate runs the pipeline (agentic mode OFF / manual)**
  - **Trigger:** same as F2 but job has agentic toggle off (or partial).
  - **Actors:** A2, A4, A5, A1.
  - **Steps:** agents conduct + score every round and produce recommendations, but **no
    auto-gating** — the candidate either runs all rounds straight through (no mid-pipeline
    elimination) or pauses at recruiter-gated rounds; recruiter reviews and clicks
    accept/reject (full manual or only at chosen gates).
  - **Outcome:** recruiter holds the advancement decision; AI provides scores + recommendations.
  - **Covered by:** R40–R44, R53–R56.

- F4. **Recruiter reviews and decides**
  - **Trigger:** session reaches a gate or completes.
  - **Actors:** A1.
  - **Steps:** open dashboard → see per-round scores, rubric breakdown, AI recommendation +
    rationale, integrity score, and the raw artifact (transcript / code+tests / diagram) →
    override or confirm → optionally leave notes → decision recorded.
  - **Outcome:** candidate marked advanced/rejected; audit trail updated.
  - **Covered by:** R45–R56, R70–R74.

- F5. **Resume after disconnect**
  - **Trigger:** candidate loses connection mid-round.
  - **Actors:** A2, A3.
  - **Steps:** reconnect with session token → orchestrator restores checkpointed state →
    round continues from last committed step (no score loss, no restart).
  - **Outcome:** session integrity preserved across network drops and server restarts.
  - **Covered by:** R57–R60.

---

## 7. Feature Requirements

> R-IDs are stable. Grouped by capability. "Agent" = a LangGraph.js/Deep-Agents component
> (see §10). Behavioral-conditional requirements ("When/If X, Y") have Acceptance Examples in §8.

**Accounts, Auth & Tenancy**
- R1. The system supports two primary roles — recruiter and candidate — with separate auth.
- R2. Recruiters authenticate with real credentials (email+password and/or OAuth/SSO); no
  trust-by-query-param. Candidates access a session via a signed, expiring invite token.
- R3. The system is multi-tenant: a recruiter's jobs, candidates, sessions, and artifacts are
  isolated from other tenants; every data access is tenant-scoped.
- R4. All recruiter actions that change config or decisions are recorded in an audit log
  (who, what, when, before/after).

**Job & Pipeline Configuration**
- R5. A recruiter can create a job with: title, description, required skills, seniority,
  and free-form criteria/rubric notes.
- R6. A job owns a pipeline config: an ordered set of rounds chosen from `qa`, `coding`,
  `system_design` (v1 library), with the order recruiter-defined.
- R7. Per round, the recruiter sets: AI-permission (`ai_allowed`/`ai_blocked`), difficulty
  level, time limit, weight (contribution to overall score), pass threshold, and a rubric.
- R8. Defaults are pre-filled per round type: Q&A → `ai_blocked`; system_design → `ai_allowed`;
  coding → recruiter choice (default `ai_blocked`). Recruiter can override any default.
- R9. Pipeline config is **per-job** (every candidate for that job faces identical rounds,
  AI-permissions, and thresholds) and is **versioned** (editing a live job creates a new
  version; in-flight sessions keep the version they started on).

**Round Engine / Orchestrator**
- R10. A config-driven orchestrator executes a session's rounds in configured order; round
  types are independent, pluggable modules behind one orchestrator interface.
- R11. The orchestrator persists session state after each significant step using a durable
  checkpointer so sessions survive restarts and worker changes.
- R12. The orchestrator computes advancement after each round from: round score, round pass
  threshold, autonomy toggle, and (for human gates) recruiter decision.
- R13. When agentic mode is ON, the orchestrator auto-advances candidates whose round score
  ≥ threshold and auto-eliminates those below (emitting a candidate-facing message).
- R14. When agentic mode is OFF, the orchestrator never auto-eliminates; it either runs all
  rounds and reports, or pauses at recruiter-designated gates for a human decision.
- R15. The orchestrator supports a partial mode: some rounds auto-gated, others recruiter-gated,
  per round config.
- R16. Adding a new round type later must not require changing the orchestrator core (only
  registering a new round module) — proven by R10's module interface.

**Round 1 — Adaptive Q&A (resume/experience + aptitude)** *(the MVP wedge)*
- R17. The Q&A agent generates an opening question from the candidate's resume + the job, then
  asks **adaptive follow-ups that branch off each answer** (depth on strong answers, clarification
  on weak ones).
- R18. The Q&A round includes an aptitude component (auto-graded MCQ: logical / quantitative /
  verbal or role-relevant) folded into the same round; weight is configurable.
- R19. The Q&A agent tracks per-answer quality and engagement and decides when it has enough
  signal to stop (within the time limit), rather than asking a fixed count.
- R20. The Q&A round defaults to `ai_blocked`; integrity signals (R32–R36) are active.
- R21. The Q&A agent produces a structured score against the round rubric with cited evidence
  from the transcript.

**Round 2 — Live Coding**
- R22. The candidate solves coding problems in an in-browser editor; the round agent selects
  problems matching the configured difficulty and the job's skills.
- R23. Candidate code is **executed in an isolated, sandboxed runner** against test cases
  (visible + hidden); results (pass/fail per test, runtime, errors) are captured.
- R24. The coding agent evaluates correctness, complexity/efficiency, code quality, and
  problem-solving approach — not just test pass rate — and produces a structured score with
  evidence (which tests passed, what the approach was).
- R25. When the round is `ai_allowed`, the editor exposes AI-assist tooling (e.g. inline
  suggestions/chat) **and** the orchestrator raises problem difficulty to compensate.
- R26. When the round is `ai_blocked`, AI-assist is disabled and integrity signals are active;
  paste events and large insertions are flagged.
- R27. The coding round enforces the configured time limit and autosaves code so a disconnect
  does not lose work (ties to R57–R60).

**Round 3 — System / Database Design**
- R28. The candidate builds a diagram (architecture / ERD / data flow) on an interactive
  canvas; the structure is captured as a machine-readable model (nodes, edges, labels), not
  just an image.
- R29. The design agent probes design decisions through follow-up questions ("why this DB?",
  "how does this scale?") and captures the candidate's rationale.
- R30. The design agent scores against the rubric on dimensions like correctness, scalability,
  trade-off awareness, and data modeling, with evidence from the diagram + rationale.
- R31. The design round defaults to `ai_allowed` with raised difficulty; when `ai_allowed`,
  AI-collaboration tooling is available and the problem is harder.

**Integrity / Anti-Cheat**
- R32. For `ai_blocked` rounds, the integrity agent collects signals: tab/focus loss, paste
  detection, response-timing anomalies, and AI-generated-answer likelihood.
- R33. Integrity signals are aggregated into a per-round and per-session **integrity score**
  surfaced to the recruiter; they inform but do not silently auto-reject (recruiter sees them).
- R34. For `ai_allowed` rounds, AI use is expected and not penalized; integrity focuses only on
  identity/session anomalies, not AI usage.
- R35. The candidate is shown, before starting, which rounds allow AI and which monitor for it
  (consent + transparency).
- R36. Integrity capture is implemented with privacy-respecting signals by default (no webcam /
  no screen recording in v1 — see Scope Boundaries).

**Scoring, Recommendation & Gating**
- R37. Every round produces a normalized 0–100 score plus a rubric breakdown and agent rationale.
- R38. The scoring/recommendation agent produces a per-round recommendation (`advance` /
  `eliminate`) with confidence; the orchestrator combines weighted round scores into an overall
  score and overall recommendation.
- R39. Because pipeline config is per-job, candidate scores within a job are directly comparable
  and the dashboard can rank them.
- R40. The autonomy toggle (agentic on/off) is a per-job setting; the threshold is per-job
  (with optional per-round pass thresholds).
- R41. Recruiters can override any agent recommendation; overrides are recorded with the
  original recommendation preserved (R4).

**Recruiter Dashboard / Review API**
- R42. The backend exposes APIs for a recruiter dashboard to list jobs, list candidates per job,
  and rank candidates by overall score.
- R43. For each candidate the dashboard can retrieve: per-round scores + rubric breakdown, AI
  recommendation + rationale, integrity score, and the raw artifact (transcript / code+test
  results / diagram + rationale).
- R44. The dashboard can act on a candidate: confirm/override the recommendation, advance,
  reject, and add notes (drives F4).

**Candidate Experience APIs**
- R45. The backend exposes APIs/realtime channels for the candidate client to: start a session,
  receive the current question/problem/canvas task, submit answers/code/diagrams, and receive
  results/advancement messages.
- R46. Real-time interaction (questions, follow-ups, timers, progress) is delivered over a
  streaming channel (WebSocket/SSE) with reconnect support.
- R47. The candidate sees progress (current round, time remaining) and, on elimination, a clear
  message; detailed scores are recruiter-facing by default.

**Data, Artifacts & Audit**
- R48. All round artifacts are persisted durably with their scores and the agent reasoning that
  produced them (explainability + audit).
- R49. Sessions, scores, recommendations, overrides, and decisions are queryable for reporting.
- R50. PII (resume, transcript, code) is stored tenant-scoped and access-controlled.

**Reliability / Resume**
- R57. Session state is checkpointed so a server restart or worker change does not lose progress.
- R58. A candidate who disconnects can reconnect and resume the current round from the last
  committed step (no restart, no score loss).
- R59. Long-running agent/model calls have timeouts, retries, and graceful fallback so one slow
  model call does not fail the whole round.
- R60. No interview state is held only in process memory (explicit reversal of the old backend's
  in-memory session defect).

**Notifications**
- R51. The recruiter is notified when a candidate completes the pipeline or reaches a human gate.
- R52. The candidate receives invite, start-confirmation, and result/advancement notifications.

**Manual / Hybrid Decisioning**
- R53. The recruiter can flip a job from agentic to manual without losing prior sessions' data.
- R54. In manual mode, recommendations are still generated and shown; only auto-gating is off.
- R55. The recruiter can set, per round, whether that round auto-gates or pauses for a human.
- R56. Threshold changes apply to new sessions; in-flight sessions keep their started config
  version (R9).

**Admin / Observability**
- R70. Model usage, latency, error rates, and per-round timing are observable per tenant.
- R71. Model/provider and prompt/rubric templates are configurable without code changes.
- R72. Rate limiting and quotas protect against abuse and runaway model spend.
- R73. Structured logging + tracing across the agent pipeline (LangSmith-compatible).
- R74. Secrets are loaded from a secret manager; the app fails fast if required config is missing
  (explicit reversal of the old backend's silent placeholder fallback).

---

## 8. Acceptance Examples

- AE1. **Covers R13.** Given agentic mode ON and a Q&A pass threshold of 60, when a candidate
  scores 55 in Q&A, then the orchestrator eliminates them, emits a candidate-facing message,
  and does not start Round 2.
- AE2. **Covers R13, R39.** Given two candidates for the same job, when both complete all rounds,
  then their overall scores are computed from the same weighted rubric and they appear ranked
  against each other on the dashboard.
- AE3. **Covers R14, R54.** Given agentic mode OFF, when a candidate scores below threshold in a
  round, then they are not auto-eliminated; the score + an `eliminate` recommendation are shown
  to the recruiter, who makes the decision.
- AE4. **Covers R25.** Given the coding round is `ai_allowed`, when the candidate starts it, then
  AI-assist tooling is available and the problem difficulty is one level higher than the same
  round configured `ai_blocked`.
- AE5. **Covers R23, R24.** Given a coding submission, when the candidate submits, then the code
  runs against visible + hidden tests in a sandbox and the score reflects correctness, efficiency,
  and approach — not only the visible-test pass rate.
- AE6. **Covers R26, R32, R33.** Given the coding round is `ai_blocked`, when the candidate pastes
  a large block and switches tabs repeatedly, then those events raise the integrity score shown to
  the recruiter, without auto-rejecting the candidate.
- AE7. **Covers R17.** Given a strong, specific Q&A answer, when the candidate answers, then the
  next question goes deeper on that topic; given a vague answer, the agent asks a clarifying
  follow-up before scoring.
- AE8. **Covers R57, R58.** Given a candidate is mid-coding-round, when the server restarts and the
  candidate reconnects, then the editor restores their code and remaining time and the round
  continues without score loss.
- AE9. **Covers R9, R56.** Given a recruiter edits a live job's threshold, when an in-flight session
  continues, then it keeps the threshold version it started on while new sessions use the new value.
- AE10. **Covers R31.** Given the system-design round is `ai_allowed`, when the candidate builds a
  diagram with AI assistance, then AI use is not penalized and the agent scores the (harder) design
  on trade-off awareness and scalability.

---

## 9. Success Criteria

- A recruiter can configure a full SWE pipeline and get a ranked, evidence-backed shortlist
  **without sitting in any interview**, in agentic mode.
- Each advance/eliminate decision is explainable: a human can open the artifact + rubric + agent
  rationale and understand why.
- The adaptive Q&A round (the wedge) produces follow-ups that a senior engineer would judge as
  "reasonable next questions" for a given answer — good enough that a recruiter trusts the score.
- Coding scores correlate with real ability because code actually runs against hidden tests, not
  just AI judgment of unexecuted code.
- Sessions survive restarts and disconnects with zero progress loss (the old backend's failure
  mode is gone).
- A downstream implementer can build from this doc without inventing product behavior, scope, or
  the autonomy/gating rules.

---

## 10. Agent Architecture (Technical Design)

> This brainstorm is explicitly technical (the user asked which prebuilt agents to use), so the
> agent stack is specified here. Library versions verified 2026-06-02. Exact wiring (file layout,
> function signatures, schemas) is deferred to planning.

**Stack decision: LangGraph.js + Deep Agents (TypeScript), not a from-scratch agent framework.**

| Layer | Component | Package (min ver) | Why |
|---|---|---|---|
| Pipeline orchestrator | `StateGraph` (explicit nodes/edges/conditional edges) | `@langchain/langgraph@^1.3` | Rounds are a config-driven deterministic sequence with gating — explicit graph gives full control + auditability. Not LLM-routed, so supervisor/swarm aren't needed for the core. |
| Q&A + scoring agents | `createAgent` | `langchain@^1.4` | v1 prebuilt agent (replaces deprecated `createReactAgent`); tools, structured output, middleware, HITL. |
| Coding + design agents | `createDeepAgent` | `deepagents@^1.10` (official LangChain JS) | Built-in planning (`write_todos`), virtual filesystem, sub-agents, JS interpreter — fits the richer coding/design rounds. |
| Human-in-the-loop gating | `interrupt()` + `Command` | `@langchain/langgraph` | Pause at recruiter gates; resume with decision. |
| Durable session state | `PostgresSaver` (Mem saver in dev) | `@langchain/langgraph-checkpoint-postgres@^1.0` | Checkpoint per step → satisfies R11, R57–R60. |
| Structured scoring | `withStructuredOutput` / `responseFormat` + Zod | `langchain` / `@langchain/core` | Typed rubric scores. |
| LLM provider | `ChatAnthropic` (primary) | `@langchain/anthropic@^1.4` | Strong reasoning for interview + design scoring. |
| LLM provider (alt) | unified `@langchain/google` (`ChatGoogle`) | verify GA | `@langchain/google-genai` is **deprecated**; use unified Google package. Gemini for cost-sensitive paths (e.g. aptitude grading). |
| Optional LLM routing | `createSupervisor` | `@langchain/langgraph-supervisor@^1.0` | Only if a future round needs LLM-chosen sub-agents. |
| Observability | LangSmith tracing | env-config | R73. |

**Round-module interface (R10/R16):** each round type is a module exposing a uniform contract —
`init(roundConfig, sessionContext)`, a conducted graph/agent, and `score() -> {score, rubric,
evidence, recommendation}`. The orchestrator only knows this contract, so new round types register
without touching the core.

**Per-round agent design:**
- **Q&A agent** — `createAgent` + tools: `fetch_resume_context`, `record_answer_quality`,
  `next_question` (adaptive), `submit_score`. AI-blocked → integrity hooks active.
- **Coding agent** — `createDeepAgent` (planning + FS for scratch) + a **code-execution tool**
  backed by an **external secure sandbox** (E2B / Judge0 / Docker runner) — *not* the deepagents
  in-memory JS interpreter, which is unsafe for untrusted multi-language candidate code.
- **System-design agent** — `createDeepAgent` to reason over the diagram model + probe rationale +
  score.
- **Scoring/recommendation agent** — `createAgent` with `responseFormat` (Zod rubric) producing
  normalized score + recommendation + confidence.
- **Integrity agent** — collects client signals + an AI-likelihood check; aggregates to a score.

**Critical build-it-ourselves piece:** the **secure code-execution sandbox**. LangGraph/Deep
Agents do **not** provide safe execution of untrusted candidate code. Options: E2B (managed),
Judge0 (self-host/managed), or a hardened Docker-per-run runner. This is the highest-risk
infra component and gates the coding round's credibility.

---

## 11. Data Model (entities)

(Backed by Postgres; exact schema is a planning artifact.)

- `tenants` — org/account boundary.
- `users` — recruiters + admins (auth, role, tenant_id).
- `candidates` — candidate identity (may be lightweight, tied to invite).
- `jobs` — title, description, skills, seniority, criteria, tenant_id, status.
- `pipeline_configs` — job_id, version, autonomy (agentic on/off), overall threshold.
- `round_configs` — pipeline_config_id, type, order, ai_permission, difficulty, time_limit,
  weight, pass_threshold, rubric (jsonb).
- `applications` — job_id, candidate_id, status.
- `interview_sessions` — application_id, pipeline_config_version, current_round, status,
  overall_score, overall_recommendation, checkpoint_ref.
- `round_runs` — session_id, round_config_id, status, score, rubric_breakdown (jsonb),
  recommendation, integrity_score.
- `round_artifacts` — round_run_id, type, payload (transcript / code+tests / diagram-model+
  rationale, jsonb), agent_reasoning.
- `decisions` — session_id/round_run_id, actor (agent/recruiter), action, original_recommendation,
  final_decision, notes, timestamp (audit).
- `audit_log` — actor, action, target, before/after, timestamp.

---

## 12. Tech Stack & Dependencies

- **Runtime:** Node.js 20+ (LangGraph v1 requirement), TypeScript.
- **API framework:** an HTTP + WebSocket-capable framework (Fastify / NestJS / Express +
  ws — decide in planning).
- **Agents:** `langchain@^1.4`, `@langchain/core@^1.1`, `@langchain/langgraph@^1.3`,
  `deepagents@^1.10`, `@langchain/anthropic@^1.4`, Google provider (`@langchain/google` GA or
  `@langchain/google-genai@^2.1` interim), `@langchain/langgraph-checkpoint-postgres@^1.0`,
  `zod@^3.25`.
- **DB:** Postgres (primary + LangGraph checkpointer). ORM/query layer TBD (Prisma/Drizzle).
- **Code sandbox:** E2B / Judge0 / Docker runner (decision in planning).
- **Auth:** real auth (Supabase Auth / Auth.js / Clerk / custom JWT — decide in planning).
- **Object storage:** for large artifacts (resumes, exports) if needed.
- **Observability:** LangSmith + structured logs + metrics.
- **Secrets:** secret manager; fail-fast config validation.

---

## 13. Non-Functional / Production Requirements

- **Security:** tenant isolation enforced at the data layer; signed expiring candidate tokens;
  least-privilege secrets; untrusted candidate code only ever runs in the isolated sandbox,
  never in the app process.
- **Privacy/compliance:** explicit candidate consent before recording; PII access-controlled;
  data-retention policy; AI-hiring fairness considerations noted (bias review of rubrics) —
  full compliance program is post-v1 but the data model must support audit + deletion.
- **Scalability:** stateless app tier; all session state in Postgres/checkpointer so the app
  scales horizontally (fixes the old 3-worker in-memory bug); sandbox runners scale independently.
- **Reliability:** per-round timeouts, retries, graceful degradation; resume-after-restart.
- **Cost control:** model quotas/rate limits per tenant; cheaper model for aptitude grading;
  caching where safe.
- **Performance:** streaming responses for conversational rounds; sandbox execution bounded by
  CPU/mem/time limits.

---

## 14. Scope Boundaries

### Deferred for later (will build, not v1)
- Additional round types: behavioral/culture-fit, take-home/async assignment, pair-programming.
- Full pipeline-builder UI with custom/arbitrary rounds and branching (v1 ships the 3 fixed
  rounds behind a config-driven engine that *can* grow into this — R10/R16).
- Hard proctoring (webcam, screen recording, lockdown browser).
- Recruiter live co-pilot (human in the chair with AI assist) during the interview.
- Per-candidate config overrides (v1 is per-job for comparability).
- Candidate-facing detailed score reports / feedback coaching.
- Non-English interviews, voice/video rounds.

### Outside this product's identity (rejecting on purpose)
- Full ATS: applicant database, sourcing, CRM, pipeline-stage tracking beyond interviews.
- Job board / candidate marketplace / sourcing.
- Interview *scheduling* and calendar coordination.
- General-purpose (non-SWE) hiring assessments — the product is deliberately SWE-deep.

---

## 15. Key Decisions

- **Target = software engineering only.** Deepest, tightest product; coding + design are
  first-class, not optional. Rationale: depth beats breadth for trust + signal quality.
- **3-round pipeline, Q&A is the wedge.** Build adaptive Q&A first, then coding, then design.
- **Config-driven orchestrator now, pipeline-builder later.** Ship 3 fixed rounds behind a
  pluggable engine; no rewrite to add rounds.
- **Autonomy is recruiter-controlled** via agentic toggle + threshold; recruiter always sees
  every score and can override (full or partial manual). Rationale: fits both "let AI run it"
  and "AI assists, I decide" buyers.
- **Integrity is a per-round toggle, not blanket surveillance.** AI-allowed → AI tooling +
  raised difficulty; AI-blocked → integrity signals. Q&A defaults blocked; design defaults
  allowed; coding recruiter-choice.
- **Config is per-job, not per-candidate** *(call-out 1 resolved)* — keeps candidate rankings
  comparable within a job.
- **Recruiter dashboard/review API is in v1** *(call-out 2 resolved)* — scores are worthless
  without a surface to see + act on them.
- **Coding round executes real code in a secure external sandbox** *(call-out 3 resolved)* —
  production credibility requires real execution against hidden tests, not AI reading code. (MVP
  fallback if sandbox slips: AI-only code eval, clearly flagged as lower-confidence.)
- **Agent stack = LangGraph.js `StateGraph` + `createAgent` + `deepagents`**, Anthropic primary
  model, Postgres checkpointer. Don't build an agent framework; build interview logic on top.
- **Clean rebuild, not a port** of the Python OpenHire backend; reuse concepts (adaptive
  interview, resume scoring, industry rubrics) but drop dead code, in-memory sessions, and the
  no-auth model.

---

## 16. Dependencies / Assumptions

- Assumes availability of a capable LLM (Anthropic Claude; Gemini for cheap paths) with adequate
  rate limits and budget for multi-round, multi-agent sessions.
- Assumes `@langchain/google` (`ChatGoogle`) GA status will be verified before committing to
  Gemini; otherwise interim `@langchain/google-genai`.
- Assumes a secure code-execution sandbox (E2B/Judge0/Docker) is procured/built — gating
  dependency for the coding round.
- Assumes a frontend (separate) renders chat, code editor, and diagram canvas, and emits the
  client-side integrity signals; this spec covers the **backend + agent** contracts only.
- Assumes resume text/structured data is available per candidate (upload + parse, reused from the
  old PDF/DOCX extraction concept).
- Assumes Postgres is the system of record.

---

## 17. Build Roadmap (incremental — "one by one")

> Wedge-first, each phase independently demoable.

- **Phase 0 — Foundation:** TS project, config + secret loading (fail-fast), Postgres, auth,
  tenancy, job + pipeline-config CRUD, candidate invite tokens.
- **Phase 1 — Wedge: Adaptive Q&A round** (R17–R21) end-to-end: orchestrator skeleton (single
  round) + Q&A agent + scoring + checkpointed sessions + minimal recruiter review API. This is
  the prove-the-loop milestone.
- **Phase 2 — Gating & autonomy:** threshold, agentic toggle, manual/partial modes, recommendation
  engine, recruiter dashboard APIs + override/audit (R12–R15, R37–R44, R53–R56).
- **Phase 3 — Coding round:** sandbox integration, code execution vs tests, coding agent +
  AI-allowed/blocked + integrity (R22–R27, R32–R36).
- **Phase 4 — System-design round:** diagram-model capture, design agent, rationale probing,
  AI-allowed difficulty scaling (R28–R31).
- **Phase 5 — Hardening:** reliability/resume, observability, quotas, notifications, scale-out
  (R51–R52, R57–R60, R70–R74) — much folded in earlier but finalized here.

---

## 18. Outstanding Questions

### Resolve Before Planning
- [Affects R23][User decision] Which code sandbox: managed E2B, Judge0 (self-host vs managed),
  or a custom Docker runner? Cost/security/latency trade-off.
- [Affects R2][User decision] Auth approach for recruiters: managed (Clerk/Auth.js/Supabase Auth)
  vs custom JWT.

### Deferred to Planning
- [Affects R45/R46][Technical] HTTP+WS framework choice (Fastify/NestJS/Express+ws) and streaming
  protocol (WebSocket vs SSE) for conversational rounds.
- [Affects R28][Technical][Needs research] Diagram-canvas data format the frontend emits and how
  the design agent consumes it (e.g. JSON graph schema, mermaid, tldraw export).
- [Affects R10][Technical] Exact round-module interface + how `deepagents` graphs nest under the
  `StateGraph` orchestrator.
- [Affects R32][Needs research] AI-generated-answer detection approach + reliability for the
  integrity agent.
- [Affects R71][Technical] Rubric/prompt template storage + versioning format.

---

*End of specification. Production v1 scope. Build wedge-first per §17; resolve §18 "Resolve Before
Planning" items before `/ce-plan`.*
