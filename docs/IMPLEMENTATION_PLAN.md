---
date: 2026-06-02
topic: agentic-hiring-platform-backend
status: implementation plan (foundation locked, pre-scaffold)
target_stack: Bun + Express 5 + Supabase Postgres (JS client) + custom JWT + Redis + Socket.io + LangGraph.js
sources:
  - AGENTIC_HIRING_PLATFORM_SPEC.md   # WHAT to build (product spec, R-IDs)
  - OPENHIRE_BACKEND_SPEC.md          # conceptual input (old Python backend)
  - BACKEND_BLUEPRINT.md              # HOW to build (modular structure + conventions)
---

# Agentic Hiring Platform — Backend Implementation Plan

> Builds the `AGENTIC_HIRING_PLATFORM_SPEC.md` product on the `BACKEND_BLUEPRINT.md`
> **module structure**, but on a **Supabase Postgres + custom-JWT** foundation (NOT the
> blueprint's Mongo/Mongoose) because the live frontend already runs on Supabase Postgres.
> Decisions below were resolved by a grilling session + codebase evidence on 2026-06-02.

---

## 0. Foundation Decisions (locked)

| # | Decision | Choice | Why |
|---|---|---|---|
| F1 | Database | **Supabase Postgres** | The live frontend already queries Supabase Postgres directly (`src/lib/database.ts`) over an existing schema (`users, jobs, applications, user_resume, interviews, interview_artifacts`). New agentic tables extend it; no frontend data rewrite |
| F2 | Auth | **Custom JWT** (access + refresh, bcrypt) — blueprint `jwt.utils` pattern | User owns auth, not Supabase Auth. Consequence: frontend `AuthContext`/`middleware.ts` migrate off `supabase.auth` to the new backend (tracked in §9) |
| F3 | Data access | **Supabase JS client everywhere** (no ORM), server-side **service-role key** | Matches the frontend's existing `supabase.from()` style; fastest start. Service-role bypasses RLS → authz enforced in our code |
| F4 | Checkpointer | **`PostgresSaver`** (`@langchain/langgraph-checkpoint-postgres`) via raw PG connection string | Durable resumable session state (R11, R57–R60); spec's original pick; Postgres now available |
| F5 | File storage | **Supabase Storage SDK** (resumes, images) only — not data/auth | Buckets already exist (`create_pictures_bucket.sql`); reuse |
| F6 | Tenancy | **Full multi-tenant now**: `tenants` table, `tenant_id` on every tenant-scoped table, `tenantScopedClient(tenantId)` wrapper auto-injecting the filter | Spec R3. Service-role bypasses RLS so the wrapper is the isolation guarantee — a forgotten filter must not leak across orgs |
| F7 | Candidate identity | **Global accounts** (`tenant_id = null`); tenancy carried by jobs/applications/sessions | Matches existing global candidate dashboard + real life (one person, many companies) |
| F8 | Org onboarding | **Self-serve**: first recruiter to register creates a tenant + becomes its `admin`; invites teammates by email into the same tenant | Standard B2B SaaS; fully self-serve |
| F9 | Runtime | **Bun** | Matches blueprint scripts/Dockerfile. Minor risk: `pg` driver (PostgresSaver) on Bun — works in practice; Node fallback if needed |
| F10 | Location | **`backend/`** | Backend app at `backend/` (monorepo root has `frontend/` + `backend/`); specs + plan in repo-root `docs/` |

**LLM (spec §10) — still open, blocks Phase 1 only:** Anthropic-primary (`ChatAnthropic`) for interview/scoring + Gemini (`ChatGoogleGenerativeAI`) for cheap aptitude grading (recommended), or Gemini-only to match the frontend's existing `@langchain/google-genai`. Sets `ANTHROPIC_API_KEY` need.

**Still open, block only their phase:** code sandbox E2B/Judge0/Docker (Phase 3); diagram format the canvas emits (Phase 4).

---

## 1. Stack

| Concern | Choice | Source |
|---|---|---|
| Runtime | Bun | blueprint / F9 |
| HTTP | Express 5 | blueprint |
| Realtime | Socket.io + Redis pub/sub bridge | blueprint |
| DB | Supabase Postgres via `@supabase/supabase-js` (service-role) | F1, F3 |
| Cache / buffers / rate-limit | Redis | blueprint |
| Validation | Zod | blueprint |
| Auth | custom JWT + bcrypt; candidate invite tokens | F2 |
| File storage | Supabase Storage SDK | F5 |
| Orchestrator | `@langchain/langgraph` `StateGraph` | spec §10 |
| Round agents | `langchain` `createAgent`; `deepagents` `createDeepAgent` | spec §10 |
| Durable checkpoints | `@langchain/langgraph-checkpoint-postgres` `PostgresSaver` | F4 |
| LLM primary | `@langchain/anthropic` (pending confirm) | spec §10 |
| LLM cheap | `@langchain/google-genai` | blueprint |
| Structured scoring | `withStructuredOutput` + Zod | spec §10 |
| DB types | `supabase gen types typescript` → `common/types/database.types.ts` | F3 |
| Observability | LangSmith env tracing + structured logs | R70–R73 |

**package.json deps:** `express`, `cors`, `cookie-parser`, `@supabase/supabase-js`, `redis`, `socket.io`, `zod`, `jsonwebtoken`, `bcryptjs`, `resend`, `pg`, `@langchain/core`, `@langchain/langgraph`, `langchain`, `@langchain/langgraph-checkpoint-postgres`, `@langchain/anthropic`, `@langchain/google-genai`, `deepagents`. (Dropped vs blueprint: `mongoose`. Added: `@supabase/supabase-js`, `pg`, postgres checkpointer, anthropic.)

---

## 2. Folder Structure (`backend/`)

Blueprint skeleton, Postgres/Supabase/multi-tenant adaptations marked NEW/CHANGED.

```
backend/
├─ package.json  tsconfig.json  Dockerfile  .dockerignore  .gitignore
├─ .env.example  index.ts  README.md
├─ db/
│  └─ migrations/                 # NEW: versioned SQL (new agentic tables + tenant_id backfill)
└─ src/
   ├─ app.ts                      # bootstrap: Supabase ping → Redis → checkpointer → socket → workers → listen
   ├─ common/
   │  ├─ config/
   │  │  ├─ supabase.ts           # CHANGED: service-role client + tenantScopedClient(tenantId)
   │  │  ├─ checkpointer.ts       # NEW: PostgresSaver singleton (raw PG conn string)
   │  │  ├─ redis.ts              # blueprint
   │  │  ├─ email.ts              # blueprint (Resend, mock fallback)
   │  │  ├─ storage.ts            # NEW: Supabase Storage helpers
   │  │  └─ llm.ts                # NEW: ChatAnthropic + ChatGoogle factories, key-gated
   │  ├─ middlewares/
   │  │  ├─ errorHandler.ts       # blueprint
   │  │  ├─ validate.middleware.ts# blueprint
   │  │  └─ tenant.middleware.ts  # NEW: set req.tenantId from JWT; provide scoped client
   │  ├─ realtime/{events,socket}.ts   # blueprint, channels extended for interviews
   │  ├─ utils/{ApiError,ApiResponse,jwt.utils}.ts   # blueprint (jwt = custom JWT)
   │  └─ types/database.types.ts  # NEW: supabase-generated row types
   └─ modules/
      ├─ auth/        # custom JWT; register creates tenant+admin OR joins via invite (F8); roles admin|recruiter|candidate
      ├─ tenants/     # org + member invites (F6, F8)
      ├─ jobs/        # job CRUD (R5)
      ├─ pipelines/   # pipeline_configs + round_configs, versioned (R6–R9)
      ├─ applications/# candidate↔job + signed invite tokens (R2)
      ├─ sessions/    # interview_sessions: orchestrator state owner (R11,R57–R60)
      ├─ rounds/      # round_runs + round_artifacts (R48)
      ├─ orchestrator/# StateGraph pipeline controller (R10–R16) — service only
      ├─ agents/{qa,coding,design,scoring,integrity}/   # round agents (spec §10)
      ├─ candidate/   # candidate-facing APIs + realtime (R45–R47)
      ├─ dashboard/   # recruiter review/ranking APIs (R42–R44)
      ├─ decisions/   # decisions + audit_log (R4, R41)
      └─ notifications/  # invite/result/gate notices (R51–R52)
```

Each module keeps the blueprint template `<x>.{route,controller,service,schema}.ts`. **`model.ts` → `types.ts`**: row TS types + `TABLE` const (no ORM model); queries live in `service.ts` via the scoped Supabase client. `orchestrator` + `agents` are service-only (driven by `sessions`).

---

## 3. Data Model — Postgres tables (spec §11)

Every tenant-scoped table has `tenant_id uuid` (FK → tenants, indexed). `users.tenant_id` is null for candidates (F7). Timestamps on all. New tables added via `db/migrations/*.sql`; existing frontend tables (`jobs`, `applications`, …) get `tenant_id` added + backfilled to a default tenant.

| Table | Key columns | Spec |
|---|---|---|
| `tenants` | id, name, status | R3 |
| `users` | id, tenant_id(nullable), email, name, password_hash, role `admin\|recruiter\|candidate`, refresh_token_hash, verify/reset tokens | R1, F2 |
| `tenant_invites` | tenant_id, email, token_hash, role, expires_at, accepted_at | F8 |
| `jobs` | +tenant_id, recruiter_id, title, description, required_skills[], seniority, criteria, status | R5 |
| `pipeline_configs` | tenant_id, job_id, version, agentic_enabled, overall_threshold, status | R6, R9, R40 |
| `round_configs` | tenant_id, pipeline_config_id, type `qa\|coding\|system_design`, order, ai_permission, difficulty, time_limit, weight, pass_threshold, rubric jsonb, gate_mode `auto\|human` | R7, R8, R55 |
| `applications` | +tenant_id, job_id, candidate_id, status, invite_token_hash, invite_expires_at | R2 |
| `interview_sessions` | tenant_id, application_id, pipeline_config_version, current_round_order, status, overall_score, overall_recommendation, checkpoint_thread_id | R9, R11, R56, R57 |
| `round_runs` | tenant_id, session_id, round_config_id, status, score, rubric_breakdown jsonb, recommendation, confidence, integrity_score | R37, R38 |
| `round_artifacts` | tenant_id, round_run_id, type, payload jsonb (transcript / code+tests / diagram+rationale), agent_reasoning | R48 |
| `decisions` | tenant_id, session_id/round_run_id, actor, action, original_recommendation, final_decision, notes | R4, R41 |
| `audit_log` | tenant_id, actor, action, target, before jsonb, after jsonb | R4 |

LangGraph `PostgresSaver` manages its own checkpoint tables keyed by `interview_sessions.checkpoint_thread_id`. No interview state in process memory (R60).

---

## 4. Tenancy enforcement (F6 — security-critical)

Service-role key bypasses RLS, so isolation is **code-enforced**:
- `tenant.middleware` reads `tenant_id` + `role` from the verified JWT → `req.tenantId`.
- `tenantScopedClient(tenantId)` wraps `supabase.from(table)` and auto-applies `.eq('tenant_id', tenantId)` on select/update/delete and injects `tenant_id` on insert, for all tenant-scoped tables.
- Services use the scoped client, never the raw client, for tenant data. Raw client reserved for auth/global (`users` lookup by email, candidate global reads).
- Candidate reads (global) filter by `candidate_id = req.user.id` instead of tenant.
- Cross-tenant access in a single request is impossible by construction.

---

## 5. Auth & onboarding (F2, F7, F8)

- **Recruiter register:** no tenant given → create tenant, set caller `role=admin`, `tenant_id=new`. Invite-token given → join that tenant as `recruiter`. Access JWT `{ id, role, tenant_id }`.
- **Tenant invites:** admin issues email invite (`tenant_invites`, hashed token); invitee registers/accepts → joins tenant.
- **Candidate:** global account, `tenant_id=null`, JWT `{ id, role:'candidate' }`. Per-interview, `applications.service` issues a signed invite link (`hashToken` + expiry); candidate opens it → short-lived **session JWT** scoped to that `application_id` + the job's `tenant_id`.
- Tokens: blueprint `jwt.utils` (access 15m + refresh 7d hashed at rest; sha256 reset/verify/invite tokens).
- **Audit (R4):** every config/decision change writes `audit_log` (before/after).

---

## 6. Orchestrator + Agents (spec §10)

`StateGraph` compiled with `PostgresSaver`:
```
START → loadRound → conductRound → scoreRound → gate → (advance ↺ | eliminate | complete) → END
```
Uniform round contract (R10/R16): `init(roundConfig, sessionContext)` → conducted graph/agent → `score() → {score, rubric, evidence, recommendation}`. Gate applies autonomy (R12–R15): agentic ON → auto-advance ≥ threshold else auto-eliminate; OFF → `interrupt()` at human gates; partial → per-round `gate_mode`.

Round agents (each implements the contract): **qa** `createAgent` (Phase 1) · **scoring** `createAgent`+`withStructuredOutput` (Phase 2) · **coding** `createDeepAgent`+sandbox (Phase 3) · **design** `createDeepAgent` (Phase 4) · **integrity** (Phase 3). Models via `common/config/llm.ts`, key-gated with mock fallback so the app boots on empty `.env` (blueprint graceful-degradation).

---

## 7. Realtime (R45–R46)

Blueprint Socket.io + Redis bridge. Candidate `session:join` → room `session_<id>`. Server emits `new_question`, `progress_update`, `time_warning`, `round_result`, `advancement`, `eliminated` (names in `realtime/events.ts`). Reconnect (R58/F5): on join, restore from `PostgresSaver` checkpoint, replay current round — no restart/score loss. Timers server-side, persisted in checkpoint.

---

## 8. Build order (wedge-first, spec §17)

- **Phase 0 — Foundation:** scaffold `backend/`; `config.ts` fail-fast (R74); migrations for `tenants` + `tenant_id` backfill + agentic tables; modules `auth` (custom JWT + onboarding F8), `tenants`, `jobs`, `pipelines`, `applications` (invite tokens); `/health` + `/ready` (Supabase+Redis+checkpointer). **Demo:** recruiter registers → tenant created → configures 3-round pipeline → publishes → candidate invite link.
- **Phase 1 — Wedge: adaptive Q&A end-to-end (R17–R21):** orchestrator skeleton + `PostgresSaver`; `agents/qa` (adaptive + aptitude MCQ); minimal `agents/scoring`; `sessions`; candidate realtime + reconnect; minimal dashboard read. **Demo:** candidate runs Q&A, adaptive branches, scored, survives mid-round restart.
- **Phase 2 — Gating & autonomy (R12–R15, R37–R44, R53–R56):** recommendation engine, threshold gate, manual/partial modes, dashboard list/rank/act, override + audit.
- **Phase 3 — Coding (R22–R27, R32–R36):** confirm sandbox; `agents/coding` + execution vs tests; `agents/integrity`.
- **Phase 4 — System design (R28–R31):** diagram capture, `agents/design`, AI-allowed scaling.
- **Phase 5 — Hardening (R51–R52, R59, R70–R74):** timeouts/retries/fallback, notifications, per-tenant quotas/rate limits, LangSmith, scale-out (already stateless: state in Postgres/checkpointer).

---

## 9. Frontend impact (consequence of F2)

Custom JWT replaces Supabase Auth. Required frontend changes (separate work, after backend auth lands):
- `src/contexts/AuthContext.tsx` + `src/hooks/use-auth.tsx`: swap `supabase.auth.*` for backend `/api/auth/*` (login/register/refresh/me), store access token, send `Authorization: Bearer`.
- `middleware.ts`: replace `supabase.auth.getUser()` session check with backend JWT verify (or `/api/auth/me`).
- `src/lib/database.ts` direct `supabase.from()` reads → call backend APIs (incremental; can coexist during migration since both hit the same Postgres).
- Supabase JS kept on the frontend only for Storage (file upload) if desired.

Existing schema/data is preserved (same Postgres); this is an auth-surface swap, not a data migration.

---

## 10. Env vars (`backend/.env.example`)

```
PORT, NODE_ENV, FRONTEND_URL
SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY        # server-only data/storage
SUPABASE_DB_URL                                # raw postgres conn string for PostgresSaver
REDIS_URL
JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, JWT_ACCESS_EXPIRES_IN, JWT_REFRESH_EXPIRES_IN
INVITE_TOKEN_EXPIRES_IN                         # candidate + tenant invites
RESEND_API_KEY, RESEND_FROM_NAME, RESEND_FROM_EMAIL
ANTHROPIC_API_KEY                               # primary LLM (pending confirm)
GEMINI_API_KEY                                  # cheap paths / aptitude
LANGCHAIN_TRACING_V2, LANGCHAIN_API_KEY, LANGCHAIN_PROJECT   # optional
# Phase 3: SANDBOX_PROVIDER, E2B_API_KEY / JUDGE0_URL ...
```
Fail-fast required (Phase 0): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`, `REDIS_URL`, `JWT_*`. LLM/email keys gated → mock fallback in dev.

---

## 11. Carry-forward from old backend (concept only)

9-dim ATS resume scoring → Q&A `fetch_resume_context`. Aptitude generator (logical/quant/verbal) → Q&A aptitude sub-step (R18); old `aptitude*0.30 + technical*0.70` → configurable round weights. Industry competency + quality/penalty → scoring rubric. **Drop:** in-memory sessions, no-auth, dup engines, terminal-only flow, silent placeholder config.

---

*Foundation locked + scaffolded (`backend/`). Monorepo split done (`frontend/` + `backend/` + `docs/`). Next: Phase 0 auth+tenants vertical slice.*
