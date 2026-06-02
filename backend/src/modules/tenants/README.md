# tenants (Phase 0)

Org boundary + recruiter onboarding. Spec R3, F6, F8.

Planned files:
- `tenants.route.ts` — `GET /me` (my org), `POST /invites` (admin invites recruiter), `GET /members`, `POST /invites/accept`
- `tenants.schema.ts` — invite/accept Zod schemas
- `tenants.controller.ts`
- `tenants.service.ts` — createTenant (called from auth.register), inviteMember (email + hashed token → `tenant_invites`), acceptInvite, listMembers
- `tenants.types.ts` — `tenants` + `tenant_invites` row types + TABLE consts

Notes:
- First recruiter to register creates the tenant and becomes `admin`.
- Invites use `jwt.utils.generateResetToken` (raw emailed, hash stored) + `email.sendTenantInviteEmail`.
