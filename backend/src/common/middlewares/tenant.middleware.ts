import type { Request, Response, NextFunction } from 'express';
import { tenantScopedClient, type TenantClient } from '../config/supabase';
import { ApiError } from '../utils/ApiError';
import type { AccessTokenPayload } from '../utils/jwt.utils';

/** Request shape after authenticate() (+ optional withTenant). */
export interface AppRequest extends Request {
  user?: AccessTokenPayload;
  tenantId?: string;
  db?: TenantClient;
}

/**
 * Run AFTER authenticate(). Requires a tenant-bound user (admin/recruiter) and
 * attaches `req.db` (tenant-scoped accessor) + `req.tenantId`. Candidates
 * (tenant_id = null) must not use this — they access their own data globally.
 */
export const withTenant = (req: AppRequest, res: Response, next: NextFunction) => {
  const tenantId = req.user?.tenantId;
  if (!tenantId) return next(ApiError.forbidden('No tenant context for this user'));
  req.tenantId = tenantId;
  req.db = tenantScopedClient(tenantId);
  next();
};
