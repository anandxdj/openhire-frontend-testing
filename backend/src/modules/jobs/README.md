# jobs (Phase 0)

Job CRUD, tenant-scoped. Spec R5.

Planned files:
- `jobs.route.ts` — `POST / GET / GET /:id PATCH /:id DELETE /:id` (all `authenticate()` + `withTenant`; public read of a single job for candidate invite landing TBD)
- `jobs.schema.ts` — create/update Zod (title, description, required_skills[], seniority, criteria, status)
- `jobs.controller.ts` — ownership: recruiter owns job within tenant
- `jobs.service.ts` — uses `req.db` (tenant-scoped) for all queries
- `jobs.types.ts` — `jobs` row type + `TABLE='jobs'`

Notes: extends the existing `jobs` table; migration adds `tenant_id` + new columns.
