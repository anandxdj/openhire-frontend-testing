# applications (Phase 0)

Candidate↔job link + signed expiring interview invite tokens. Spec R2, F1.

Planned files:
- `applications.route.ts` — `POST /` (apply / recruiter invites candidate), `GET /job/:jobId` (recruiter), `GET /mine` (candidate, global), `POST /:id/invite` (issue invite link), `POST /accept/:token` (candidate opens link → session JWT)
- `applications.schema.ts` — apply/invite Zod
- `applications.controller.ts`
- `applications.service.ts` — issueInvite (`hashToken` + `invite_expires_at`, `email.sendCandidateInviteEmail`), acceptInvite → validate → mint candidate **session JWT** scoped to `{ applicationId, tenantId: job.tenant_id }`
- `applications.types.ts` — `applications` row type + `TABLE='applications'`

Notes: candidates are global (`users.tenant_id = null`); the application carries the job's `tenant_id`.
