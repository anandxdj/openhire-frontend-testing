# Migrations

Versioned SQL against the Supabase Postgres (we use the Supabase JS client at runtime,
but schema is owned here). Apply via Supabase SQL editor or CLI:

```bash
# CLI (preferred)
supabase db push                      # if using supabase/ linked project
# or run a file directly:
psql "$SUPABASE_DB_URL" -f db/migrations/0001_tenancy_and_auth.sql
```

After applying, regenerate row types: `bun run gen:types`.

## Order
| File | Phase | Adds |
|---|---|---|
| `0001_tenancy_and_auth.sql` | 0 | `tenants`, `tenant_invites`; custom-auth columns on `users`; `tenant_id` on existing tables; default tenant backfill |
| `0002_jobs_pipelines.sql` | 0 | `pipeline_configs`, `round_configs` (+ extend `jobs`) — *TODO* |
| `0003_applications_sessions.sql` | 1 | extend `applications`; `interview_sessions` — *TODO* |
| `0004_rounds_artifacts.sql` | 1/3 | `round_runs`, `round_artifacts` — *TODO* |
| `0005_decisions_audit.sql` | 2 | `decisions`, `audit_log` — *TODO* |

> ⚠️ The existing frontend reads `users/jobs/applications/...` directly. Review each
> migration against live data before applying; `0001` is additive (no drops).
> LangGraph `PostgresSaver` creates its own checkpoint tables via `cp.setup()` at boot.
