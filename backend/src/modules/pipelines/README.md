# pipelines (Phase 0)

Per-job pipeline config + ordered round configs, versioned. Spec R6–R9, R40, R55.

Planned files:
- `pipelines.route.ts` — `GET /job/:jobId`, `POST /job/:jobId` (create version), `PATCH /:id` (edit → new version), round-config sub-routes
- `pipelines.schema.ts` — pipeline (agentic_enabled, overall_threshold) + round_config (type, order, ai_permission, difficulty, time_limit, weight, pass_threshold, rubric, gate_mode) Zod
- `pipelines.controller.ts`
- `pipelines.service.ts` — versioning: editing a live config inserts a new version; defaults per round type (R8: qa→ai_blocked, system_design→ai_allowed, coding→recruiter choice)
- `pipelines.types.ts` — `pipeline_configs` + `round_configs` row types + TABLE consts

Notes: in-flight sessions pin `pipeline_config_version` (R9, R56) — never see edits.
