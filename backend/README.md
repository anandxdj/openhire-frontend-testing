# Agentic Hiring Platform — Backend

Net-new TypeScript backend for the agentic SWE-interview pipeline.
Spec: `../docs/AGENTIC_HIRING_PLATFORM_SPEC.md` · Plan: `../docs/IMPLEMENTATION_PLAN.md`.

## Stack
Bun · Express 5 · Supabase Postgres (JS client, service-role) · custom JWT · Redis ·
Socket.io · LangGraph.js (`PostgresSaver`) · Zod. Multi-tenant.

## Setup
```bash
bun install
cp .env.example .env        # fill Supabase + JWT secrets
# start Redis (docker run -p 6379:6379 redis:7-alpine)
bun run dev
```

## Verify
```bash
bun run typecheck
curl http://localhost:5000/health
curl http://localhost:5000/ready
```

## Layout
- `src/common/` — reusable plumbing (config, middlewares, utils, realtime). DB/auth-agnostic except `config/supabase.ts`.
- `src/modules/<domain>/` — one folder per domain: `<x>.{route,controller,service,schema}.ts` + `<x>.types.ts`. See `src/modules/README.md`.
- `db/migrations/` — versioned SQL (Supabase Postgres). See `db/migrations/README.md`.

## Conventions
- Response envelope: success `{success:true,message,data}` (`ApiResponse`); error `{success:false,message}` (`errorHandler`).
- Services throw `ApiError.x(...)`; controllers `try/catch → next(error)`.
- `validate(zodSchema)` at the route edge; controllers trust the body.
- Tenant data: use `req.db` (`tenantScopedClient`) — never the raw client. Auto-scopes `tenant_id`.
