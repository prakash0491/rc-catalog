import 'server-only';

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { prisma } from '@/lib/prisma';
import { isSafeWebLink } from '@/lib/safe-url';
import { ADMIN_AUTH_COOKIE, ADMIN_HOME_PATH, ADMIN_SESSION_TTL_SECONDS } from './constants';
import { signAdminSession, verifyAdminSession } from './jwt';
import type { AdminSession } from './types';

function getCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  };
}

export function getSafeAdminRedirectPath(nextPath?: string | null) {
  if (!nextPath?.startsWith('/') || !isSafeWebLink(nextPath)) return ADMIN_HOME_PATH;
  const { pathname, search } = new URL(nextPath, 'https://local.invalid');
  return pathname === '/admin' || pathname.startsWith('/admin/') ? pathname + search : ADMIN_HOME_PATH;
}

export function getAdminTokenFromCookieStore(cookieStore: { get: (name: string) => { value: string } | undefined }) {
  return cookieStore.get(ADMIN_AUTH_COOKIE)?.value ?? null;
}

export async function getAdminSessionFromCookieStore(cookieStore?: Awaited<ReturnType<typeof cookies>>) {
  const resolvedCookieStore = cookieStore ?? await cookies();
  const token = getAdminTokenFromCookieStore(resolvedCookieStore);

  if (!token) {
    return null;
  }

  return getAdminSessionFromToken(token);
}

export async function getAdminSessionFromToken(token?: string | null) {
  if (!token) {
    return null;
  }

  const session = await verifyAdminSession(token);
  if (!session) return null;
  const account = await prisma.admin.findUnique({ where: { id: session.id }, select: { sessionVersion: true } });
  return account && account.sessionVersion === session.sessionVersion ? session : null;
}

export function setAdminSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(ADMIN_AUTH_COOKIE, token, getCookieOptions());
  return response;
}

export function clearAdminSessionCookie(response: NextResponse) {
  response.cookies.set(ADMIN_AUTH_COOKIE, '', {
    ...getCookieOptions(),
    maxAge: 0,
  });
  return response;
}

export async function createAdminSessionCookie(response: NextResponse, session: AdminSession) {
  const token = await signAdminSession(session);
  return setAdminSessionCookie(response, token);
}
