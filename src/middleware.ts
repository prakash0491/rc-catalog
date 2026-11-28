import { NextRequest, NextResponse } from 'next/server';

import { ADMIN_AUTH_COOKIE, ADMIN_LOGIN_PATH, verifyAdminSession } from '@/lib/auth/edge';
import { isSameOriginMutation } from '@/lib/security/request';
import { CUSTOMER_AUTH_COOKIE, CUSTOMER_LOGIN_PATH, verifyCustomerSession } from '@/lib/auth/customer-edge';

const PUBLIC_ADMIN_PATHS = [ADMIN_LOGIN_PATH, '/admin/recover', '/admin/api/login', '/admin/api/logout'];
const DEMO_ADMIN_HOST = 'rc-catalog-preview.vercel.app';

async function entranceCookie(token: string) {
  const bytes = new TextEncoder().encode('garage-entry-cookie:v2:' + token);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const gate = process.env.ADMIN_ENTRY_TOKEN;
  const adminPath = /^\/(?:api\/)?admin(?:\/|$)/.test(pathname);
  const entrance = pathname.startsWith('/garage-access/');
  const gateAvailable = Boolean(gate && (process.env.NODE_ENV !== 'production' || /^[A-Za-z0-9_-]{32,}$/.test(gate)));
  const hidden = () => new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  // This is an entry-page shortcut, not admin authentication. Keep it opt-in
  // and bound to the known demo hostname, never the real production site.
  const directDemoHost = process.env.ADMIN_DIRECT_DEMO_ENTRY === '1'
    && request.nextUrl.hostname === DEMO_ADMIN_HOST;
  const directDemoEntry = directDemoHost && pathname === '/admin' && request.method === 'GET';
  if ((adminPath || entrance) && process.env.NODE_ENV === 'production' && !gateAvailable) return hidden();
  if (gate && gateAvailable && (adminPath || entrance)) {
    const privateEntryValue = await entranceCookie(gate);
    const directEntryValue = directDemoHost ? await entranceCookie(gate + ':direct:' + DEMO_ADMIN_HOST) : null;
    const entryValue = request.cookies.get('garage_entry')?.value;
    const accepted = entryValue === privateEntryValue || (directEntryValue !== null && entryValue === directEntryValue);
    if (entrance || (directDemoEntry && !accepted)) {
      if (entrance && (request.method !== 'GET' || pathname !== '/garage-access/' + gate)) return hidden();
      const response = NextResponse.redirect(new URL(ADMIN_LOGIN_PATH, request.url));
      response.cookies.set('garage_entry', entrance ? privateEntryValue : directEntryValue!, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 86400 });
      response.headers.set('Cache-Control', 'no-store');
      response.headers.set('Referrer-Policy', 'no-referrer');
      return response;
    }
    if (!accepted) return hidden();
  }

  const browserWrite = adminPath || /^\/api\/(?:cart|checkout)(?:\/|$)/.test(pathname);
  if (browserWrite && !['GET', 'HEAD', 'OPTIONS'].includes(request.method) && !isSameOriginMutation(request)) {
    return NextResponse.json({ success: false, error: { message: 'Request origin not allowed.', code: 'INVALID_ORIGIN' } }, {
      status: 403, headers: { 'Cache-Control': 'no-store' },
    });
  }

  if (/^\/api\/(auth|wishlist|orders)(?:\/|$)/.test(pathname)) {
    return new NextResponse(null, { status: 410 });
  }
  if (pathname.startsWith('/api/cart')) {
    const headers = new Headers(request.headers);
    request.cookies.delete(CUSTOMER_AUTH_COOKIE);
    headers.set('cookie', request.cookies.toString());
    return NextResponse.next({ request: { headers } });
  }

  // ── Admin route protection ──
  if (pathname.startsWith('/admin')) {
    if (PUBLIC_ADMIN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
      return NextResponse.next();
    }

    const token = request.cookies.get(ADMIN_AUTH_COOKIE)?.value;
    const session = token ? await verifyAdminSession(token) : null;

    if (!session) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = ADMIN_LOGIN_PATH;
      loginUrl.search = '';
      loginUrl.searchParams.set('next', `${pathname}${request.nextUrl.search}`);

      return NextResponse.redirect(loginUrl);
    }

    return NextResponse.next();
  }

  // Legacy customer account route protection. Checkout is guest-first.
  if (pathname.startsWith('/account')) {
    const token = request.cookies.get(CUSTOMER_AUTH_COOKIE)?.value;
    const session = token ? await verifyCustomerSession(token) : null;

    if (!session) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = CUSTOMER_LOGIN_PATH;
      loginUrl.search = '';
      loginUrl.searchParams.set('next', `${pathname}${request.nextUrl.search}`);

      return NextResponse.redirect(loginUrl);
    }

    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/garage-access/:path*', '/api/admin/:path*', '/admin/:path*', '/account/:path*', '/api/auth/:path*', '/api/wishlist/:path*', '/api/orders/:path*', '/api/cart/:path*', '/api/checkout/:path*'],
};
