# auth (Phase 0)

Custom JWT auth (own it — not Supabase Auth). Spec R1–R2, F2, F8.

Planned files:
- `auth.route.ts` — `/register /login /refresh-token /logout /verify-email/:token /resend-verification /forgot-password /reset-password/:token /me`
- `auth.schema.ts` — register/login/forgot/reset Zod schemas
- `auth.controller.ts` — thin; sets refresh cookie; returns `{ user, accessToken }`
- `auth.service.ts` — register (no tenant → create tenant + role=admin; invite token → join tenant as recruiter), login, refresh, verify, reset; bcrypt; uses `jwt.utils`
- `auth.middleware.ts` — `authenticate(optional?)` + `authorize(...roles)`; sets `req.user` (`AccessTokenPayload`)
- `auth.types.ts` — `users` row type + `TABLE='users'`

Notes:
- Candidate session tokens (per-application, short-lived) are minted by `applications`/`candidate` modules using `jwt.utils`.
- `authenticate()` populates `req.user`; chain `withTenant` (common middleware) for recruiter/admin tenant routes.
