import { SignJWT, jwtVerify } from 'jose';

import { ADMIN_SESSION_TTL_SECONDS } from './constants';
import type { AdminSession } from './types';

function getAdminJwtSecret() {
  const secret = process.env.ADMIN_JWT_SECRET;
  if (process.env.NODE_ENV === 'production' && (!secret || new TextEncoder().encode(secret.trim()).length < 32 || secret === process.env.CUSTOMER_JWT_SECRET)) {
    throw new Error('A distinct ADMIN_JWT_SECRET of at least 32 bytes must be configured in production.');
  }
  return new TextEncoder().encode(secret ?? 'dev-admin-secret-change-me');
}

export async function signAdminSession(session: AdminSession) {
  return new SignJWT({ email: session.email, name: session.name, sv: session.sessionVersion ?? 0 })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(session.id)
    .setAudience('rc-admin')
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_SESSION_TTL_SECONDS}s`)
    .sign(getAdminJwtSecret());
}

export async function verifyAdminSession(token: string): Promise<AdminSession | null> {
  try {
    const { payload } = await jwtVerify(token, getAdminJwtSecret(), { algorithms: ['HS256'], audience: 'rc-admin', requiredClaims: ['exp', 'iat', 'sub', 'sv'] });
    const id = payload.sub;
    const email = payload.email;

    if (typeof id !== 'string' || typeof email !== 'string' || typeof payload.sv !== 'number' || !Number.isSafeInteger(payload.sv) || payload.sv < 0) {
      return null;
    }

    return {
      id,
      email,
      name: typeof payload.name === 'string' ? payload.name : null,
      sessionVersion: payload.sv,
    };
  } catch {
    return null;
  }
}
