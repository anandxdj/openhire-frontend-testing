# OpenHire — Agentic Hiring Platform

Monorepo. Agentic, multi-round software-engineering interview platform.

## Layout
```
.
├─ frontend/            # Next.js app (Supabase Postgres, custom-JWT client)
│  └─ src/{app, components/{ui,layout}, features/<domain>, lib, types}
├─ backend/             # Bun + Express modular API (agents, orchestrator)
│  └─ src/{common, modules/<domain>}  ·  db/migrations  ·  db/legacy
├─ docs/                # specs, blueprint, implementation plan
├─ websocket-server/    # legacy realtime service (to be folded into backend)
├─ scratch/             # dev scripts / throwaway
└─ docker-compose.yml   # redis + backend
```

## Run

### Backend (`backend/`)
```bash
cd backend
bun install
cp .env.example .env            # Supabase + JWT secrets
bun run dev                     # → http://localhost:5000/health
```

### Frontend (`frontend/`)
```bash
cd frontend
pnpm install
pnpm dev                        # → http://localhost:3000
```

### Local services
```bash
docker compose up -d            # redis (+ backend container)
```

## Docs
- `docs/AGENTIC_HIRING_PLATFORM_SPEC.md` — product spec (R-IDs)
- `docs/IMPLEMENTATION_PLAN.md` — backend architecture + build order
- `docs/BACKEND_BLUEPRINT.md` — module structure reference
- `docs/OPENHIRE_BACKEND_SPEC.md` — legacy Python backend (concept input)
