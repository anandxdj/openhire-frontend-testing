# Modules

Domain-first. Each module = `src/modules/<domain>/` with the template:

```
<x>.route.ts        Router: path → authenticate()/withTenant/validate(schema) → controller
<x>.schema.ts       Zod request schemas + inferred types
<x>.controller.ts   thin: req/res, try/catch → next(error), ownership checks, ApiResponse
<x>.service.ts      business rules + DB access (req.db / supabase); throws ApiError
<x>.types.ts        row TS types + TABLE const (no ORM — Supabase JS client)
```

Register routers in `src/app.ts`: `app.use('/api/<x>', xRouter)`.

## Module map (build order = spec §17 phases)

| Phase | Module | Purpose | Spec |
|---|---|---|---|
| 0 | `auth` | custom JWT; register creates tenant+admin OR joins via invite; roles admin\|recruiter\|candidate; candidate session tokens | R1–R2, F2, F8 |
| 0 | `tenants` | org + recruiter-invite flows | R3, F6, F8 |
| 0 | `jobs` | job CRUD | R5 |
| 0 | `pipelines` | pipeline_configs + round_configs, versioned | R6–R9 |
| 0 | `applications` | candidate↔job + signed invite tokens | R2 |
| 1 | `sessions` | interview_sessions; owns orchestrator state | R11, R57–R60 |
| 1 | `orchestrator` | StateGraph pipeline controller (service-only) | R10–R16 |
| 1 | `agents/qa` | adaptive Q&A round (wedge) | R17–R21 |
| 1 | `agents/scoring` | normalized score + recommendation | R37–R38 |
| 1 | `candidate` | candidate-facing APIs + realtime | R45–R47 |
| 2 | `dashboard` | recruiter review/ranking/act | R42–R44 |
| 2 | `decisions` | decisions + audit_log | R4, R41 |
| 3 | `rounds` | round_runs + round_artifacts | R48 |
| 3 | `agents/coding` | live coding round + sandbox | R22–R27 |
| 3 | `agents/integrity` | anti-cheat signals | R32–R36 |
| 4 | `agents/design` | system/DB design round | R28–R31 |
| 5 | `notifications` | invite/result/gate notices | R51–R52 |

`orchestrator` + `agents/*` are service-only (no routes) — driven by `sessions`.
