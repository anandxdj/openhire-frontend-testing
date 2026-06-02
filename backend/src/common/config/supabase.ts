import { createClient, type SupabaseClient } from '@supabase/supabase-js';
// import type { Database } from '../types/database.types'; // enable after `bun run gen:types`

const url = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  // Fail fast (spec R74): no silent placeholder fallback.
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
}

/**
 * Raw server-side client. Uses the SERVICE-ROLE key → bypasses RLS.
 * Use ONLY for auth/global tables (`users` by email, candidate global reads).
 * For tenant data, use `tenantScopedClient(tenantId)`.
 */
export const supabase: SupabaseClient = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** Tables that MUST be filtered by tenant_id on every access. */
export const TENANT_TABLES = new Set<string>([
  'jobs',
  'pipeline_configs',
  'round_configs',
  'applications',
  'interview_sessions',
  'round_runs',
  'round_artifacts',
  'decisions',
  'audit_log',
  'tenant_invites',
]);

/**
 * Tenant-safe data accessor. Because the service-role key bypasses RLS, isolation
 * is enforced here: every helper auto-applies `tenant_id`. Services should use
 * `req.db.*` and never reach for the raw client when touching tenant tables.
 */
export const tenantScopedClient = (tenantId: string) => ({
  tenantId,
  raw: supabase,

  select(table: string, columns = '*') {
    return supabase.from(table).select(columns).eq('tenant_id', tenantId);
  },

  insert(table: string, rows: Record<string, unknown> | Record<string, unknown>[]) {
    const scoped = Array.isArray(rows)
      ? rows.map((r) => ({ ...r, tenant_id: tenantId }))
      : { ...rows, tenant_id: tenantId };
    return supabase.from(table).insert(scoped as any);
  },

  update(table: string, values: Record<string, unknown>) {
    return supabase.from(table).update(values).eq('tenant_id', tenantId);
  },

  delete(table: string) {
    return supabase.from(table).delete().eq('tenant_id', tenantId);
  },
});

export type TenantClient = ReturnType<typeof tenantScopedClient>;

/** Boot-time connectivity check. Tolerant of not-yet-created tables during early scaffold. */
export const pingSupabase = async () => {
  const { error } = await supabase.from('tenants').select('id', { head: true, count: 'exact' });
  if (error && !/relation .* does not exist|could not find the table/i.test(error.message)) {
    throw error;
  }
  console.log('[Supabase] Reachable 🟢');
};
