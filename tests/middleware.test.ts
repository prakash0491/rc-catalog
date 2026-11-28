import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';
import { signAdminSession } from '@/lib/auth/jwt';
import { signCustomerSession } from '@/lib/auth/customer-jwt';
import { ADMIN_AUTH_COOKIE } from '@/lib/auth/constants';
import { CUSTOMER_AUTH_COOKIE } from '@/lib/auth/customer-constants';
beforeEach(() => {
  vi.stubEnv('ADMIN_JWT_SECRET', 'admin-secret-for-tests');
  vi.stubEnv('CUSTOMER_JWT_SECRET', 'customer-secret-for-tests');
});
afterEach(() => vi.unstubAllEnvs());
describe('page access control', () => {
  it.each(['/api/auth/login', '/api/wishlist', '/api/orders/example'])('disables the legacy customer API at %s', async (path) => {
    expect((await middleware(new NextRequest(`http://localhost${path}`))).status).toBe(410);
  });
  it.each(['/admin/login', '/admin/api/login', '/admin/api/logout', '/products', '/checkout'])('allows public page %s', async (path) => {
    expect((await middleware(new NextRequest(`http://localhost${path}`))).status).toBe(200);
  });
  it.each(['/admin/products', '/account/orders'])('redirects protected page %s', async (path) => {
    const response = await middleware(new NextRequest(`http://localhost${path}?test=1`));
    expect(response.status).toBe(307);
    const target = new URL(response.headers.get('location')!);
    expect(target.searchParams.get('next')).toBe(`${path}?test=1`);
  });
  it('rejects browser mutations without the same origin and permits matching origins', async () => {
    const url = 'http://localhost/api/checkout/create-order';
    expect((await middleware(new NextRequest(url, { method: 'POST' }))).status).toBe(403);
    expect((await middleware(new NextRequest(url, { method: 'POST', headers: { origin: 'http://localhost' } }))).status).toBe(200);
  });
  it('matches the requested host when Next reconstructs the local URL', async () => {
    const request = new NextRequest('http://localhost/api/checkout/create-order', { method: 'POST', headers: { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000' } });
    expect((await middleware(request)).status).toBe(200);
  });
  it('hides admin routes in production without the private entrance configured', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_ENTRY_TOKEN', undefined);
    expect((await middleware(new NextRequest('http://localhost/admin/login'))).status).toBe(404);
  });
  it('sets an entrance cookie different from the private URL token', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const testKey = 'entrance-test-only-12345678901234567890';
    vi.stubEnv('ADMIN_ENTRY_TOKEN', testKey);
    const base = 'https://example.test';
    const response = await middleware(new NextRequest(base + '/garage-access/' + testKey));
    const entry = response.cookies.get('garage_entry');
    expect(entry?.value).toMatch(/^[0-9a-f]{64}$/);
    expect(entry?.value).not.toContain(testKey);
    expect(entry).toMatchObject({ httpOnly: true, secure: true, sameSite: 'strict' });
    expect((await middleware(new NextRequest(base + '/admin/login', { headers: { cookie: 'garage_entry=' + entry?.value } }))).status).toBe(200);
  });
  it('makes /admin a sign-in entry only on the opted-in demo hostname', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_ENTRY_TOKEN', 'entrance-test-only-12345678901234567890');
    const demo = 'https://rc-catalog-preview.vercel.app';
    const outside = 'https://rc-catalog-dev.vercel.app';
    vi.stubEnv('ADMIN_DIRECT_DEMO_ENTRY', undefined);
    expect((await middleware(new NextRequest(demo + '/admin'))).status).toBe(404);
    vi.stubEnv('ADMIN_DIRECT_DEMO_ENTRY', '1');
    const entryResponse = await middleware(new NextRequest(demo + '/admin'));
    expect(entryResponse.status).toBe(307);
    expect(entryResponse.headers.get('location')).toBe(demo + '/admin/login');
    const cookie = 'garage_entry=' + entryResponse.cookies.get('garage_entry')?.value;
    expect((await middleware(new NextRequest(demo + '/admin/login', { headers: { cookie } }))).status).toBe(200);
    const protectedPage = await middleware(new NextRequest(demo + '/admin/products', { headers: { cookie } }));
    expect(protectedPage.headers.get('location')).toBe(demo + '/admin/login?next=%2Fadmin%2Fproducts');
    expect((await middleware(new NextRequest(demo + '/admin/products'))).status).toBe(404);
    expect((await middleware(new NextRequest(outside + '/admin', { headers: { cookie } }))).status).toBe(404);
    expect((await middleware(new NextRequest(demo + '/admin/api/login', { method: 'POST', headers: { cookie, origin: outside } }))).status).toBe(403);
  });
  it('allows an authenticated admin', async () => {
    const token = await signAdminSession({ id: 'admin', email: 'admin@example.com', name: 'Admin' });
    expect((await middleware(new NextRequest('http://localhost/admin/products', { headers: { cookie: `${ADMIN_AUTH_COOKIE}=${token}` } }))).status).toBe(200);
  });
  it('allows an authenticated customer', async () => {
    const token = await signCustomerSession({ id: 'customer', email: 'customer@example.com', name: 'Customer' });
    expect((await middleware(new NextRequest('http://localhost/checkout', { headers: { cookie: `${CUSTOMER_AUTH_COOKIE}=${token}` } }))).status).toBe(200);
  });
  it('does not accept a customer session as an admin session', async () => {
    const token = await signCustomerSession({ id: 'customer', email: 'customer@example.com', name: 'Customer' });
    expect((await middleware(new NextRequest('http://localhost/admin', { headers: { cookie: `${ADMIN_AUTH_COOKIE}=${token}` } }))).status).toBe(307);
  });
});
