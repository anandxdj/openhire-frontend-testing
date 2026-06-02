import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';

const isProduction = process.env.NODE_ENV === 'production';

const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || (isProduction ? '' : 'access-secret');
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || (isProduction ? '' : 'refresh-secret');

if ((!JWT_ACCESS_SECRET || !JWT_REFRESH_SECRET) && isProduction) {
  throw new Error('JWT secrets must be set in production!');
}

const JWT_ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

// Access-token payload carried across the app.
export interface AccessTokenPayload {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'recruiter' | 'candidate';
  tenantId?: string | null;     // null for global candidates
  applicationId?: string;       // present only on candidate session tokens
}

export const generateAccessToken = (payload: AccessTokenPayload) =>
  jwt.sign(payload, JWT_ACCESS_SECRET, { expiresIn: JWT_ACCESS_EXPIRES_IN as any });

export const verifyAccessToken = (token: string) =>
  jwt.verify(token, JWT_ACCESS_SECRET) as AccessTokenPayload & jwt.JwtPayload;

export const generateRefreshToken = (payload: { id: string }) =>
  jwt.sign(payload, JWT_REFRESH_SECRET, { expiresIn: JWT_REFRESH_EXPIRES_IN as any });

export const verifyRefreshToken = (token: string) =>
  jwt.verify(token, JWT_REFRESH_SECRET) as { id: string } & jwt.JwtPayload;

// Raw token to email + sha256 hash to store (email-verify, password-reset, invites).
export const generateResetToken = () => {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
  return { rawToken, hashedToken };
};

export const hashToken = (token: string) =>
  crypto.createHash('sha256').update(token).digest('hex');
