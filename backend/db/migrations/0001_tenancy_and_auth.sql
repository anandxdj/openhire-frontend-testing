-- 0001_tenancy_and_auth.sql  (Phase 0)
-- Additive only. Review against live frontend data before applying.
-- Adds: tenants, tenant_invites; custom-auth columns on users; tenant_id on
-- existing tables; a default tenant + backfill so existing rows stay valid.

begin;

-- 1. Tenants (org boundary) ---------------------------------------------------
create table if not exists tenants (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  status      text not null default 'active',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 2. Recruiter invites into a tenant (spec F8) --------------------------------
create table if not exists tenant_invites (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  email       text not null,
  role        text not null default 'recruiter',
  token_hash  text not null,
  expires_at  timestamptz not null,
  accepted_at timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists tenant_invites_tenant_idx on tenant_invites(tenant_id);
create index if not exists tenant_invites_token_idx  on tenant_invites(token_hash);

-- 3. Custom-auth columns on users (was Supabase Auth) -------------------------
-- Candidates: tenant_id stays NULL (global accounts, spec F7).
alter table users add column if not exists tenant_id           uuid references tenants(id);
alter table users add column if not exists password_hash       text;
alter table users add column if not exists refresh_token_hash  text;
alter table users add column if not exists verification_token  text;
alter table users add column if not exists is_verified         boolean not null default false;
alter table users add column if not exists reset_password_token text;
alter table users add column if not exists reset_password_expires timestamptz;
alter table users add column if not exists last_login          timestamptz;
-- role already exists ('recruiter'|'candidate'); allow 'admin' too (enforced in app).

create index if not exists users_tenant_idx on users(tenant_id);

-- 4. tenant_id on existing tenant-scoped tables -------------------------------
alter table jobs         add column if not exists tenant_id uuid references tenants(id);
alter table applications add column if not exists tenant_id uuid references tenants(id);
create index if not exists jobs_tenant_idx         on jobs(tenant_id);
create index if not exists applications_tenant_idx on applications(tenant_id);

-- 5. Default tenant + backfill ------------------------------------------------
insert into tenants (id, name)
values ('00000000-0000-0000-0000-000000000001', 'Default Org')
on conflict (id) do nothing;

update users        set tenant_id = '00000000-0000-0000-0000-000000000001'
  where tenant_id is null and role <> 'candidate';
update jobs         set tenant_id = '00000000-0000-0000-0000-000000000001' where tenant_id is null;
update applications set tenant_id = '00000000-0000-0000-0000-000000000001' where tenant_id is null;

commit;
