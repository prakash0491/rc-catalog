import 'server-only';

import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

type Scope = 'admin-login' | 'admin-recovery' | 'checkout-quote' | 'checkout-create' | 'checkout-verify' | 'cart-write';
const limits: Record<Scope, { count: number; seconds: number }> = {
  'admin-login': { count: 8, seconds: 300 },
  'admin-recovery': { count: 8, seconds: 300 },
  'checkout-quote': { count: 60, seconds: 60 },
  'checkout-create': { count: 15, seconds: 60 },
  'checkout-verify': { count: 30, seconds: 60 },
  'cart-write': { count: 90, seconds: 60 },
};

function rateIdentity(headers: Pick<Headers, 'get'>) {
  // Vercel supplies this header at its edge. Never accept generic forwarding
  // headers from an unconfigured host. A shared bucket is the safe fallback.
  const candidate = process.env.VERCEL === '1' ? headers.get('x-vercel-forwarded-for')?.trim() : undefined;
  if (!candidate || candidate.includes('%') || !isIP(candidate)) return 'shared';
  if (isIP(candidate) === 4) return candidate;
  // Group IPv6 clients by /64 so rotating addresses within one network does not bypass the limit.
  const normalized = new URL('http://[' + candidate + ']/').hostname.slice(1, -1);
  const [left, right = ''] = normalized.split('::');
  const prefix = left ? left.split(':') : [];
  const suffix = right ? right.split(':') : [];
  const segments = normalized.includes('::') ? [...prefix, ...Array<string>(8 - prefix.length - suffix.length).fill('0'), ...suffix] : prefix;
  if (segments.slice(0, 5).every(segment => segment === '0') && segments[5] === 'ffff') {
    return segments.slice(6).flatMap(segment => [parseInt(segment, 16) >> 8, parseInt(segment, 16) & 255]).join('.');
  }
  return segments.slice(0, 4).join(':') + '::/64';
}

export async function consumeRateLimit(scope: Scope, headers: Pick<Headers, 'get'>): Promise<NextResponse | null> {
  if (process.env.NODE_ENV !== 'production') return null;
  const { count, seconds } = limits[scope];
  const secret = process.env.RATE_LIMIT_SECRET;
  const responseHeaders = { 'Cache-Control': 'no-store', 'Retry-After': String(seconds) };
  if (!secret || Buffer.byteLength(secret.trim()) < 32) {
    return NextResponse.json({ success: false, error: { message: 'Temporarily unavailable.', code: 'RATE_LIMIT_UNAVAILABLE' } }, { status: 503, headers: responseHeaders });
  }
  const key = scope + ':' + createHmac('sha256', secret).update(rateIdentity(headers)).digest('hex');

  try {
    const rows = await prisma.$queryRaw<Array<{ count: number }>>`
      INSERT INTO "SecurityRateLimit" ("key", "count", "expiresAt")
      VALUES (${key}, 1, now() + (${seconds}::integer * interval '1 second'))
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "SecurityRateLimit"."expiresAt" <= now() THEN 1
          ELSE "SecurityRateLimit"."count" + 1 END,
        "expiresAt" = CASE WHEN "SecurityRateLimit"."expiresAt" <= now() THEN EXCLUDED."expiresAt"
          ELSE "SecurityRateLimit"."expiresAt" END
      WHERE "SecurityRateLimit"."expiresAt" <= now() OR "SecurityRateLimit"."count" < ${count}
      RETURNING "count"
    `;
    if (rows.length === 1) return null;
    return NextResponse.json({ success: false, error: { message: 'Too many requests. Try again shortly.', code: 'RATE_LIMITED' } }, { status: 429, headers: responseHeaders });
  } catch {
    return NextResponse.json({ success: false, error: { message: 'Temporarily unavailable.', code: 'RATE_LIMIT_UNAVAILABLE' } }, { status: 503, headers: responseHeaders });
  }
}
