import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ findUnique: vi.fn(), queryRaw: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { admin: { findUnique: db.findUnique }, $queryRaw: db.queryRaw } }));
import { getAdminSessionFromToken, getSafeAdminRedirectPath } from '@/lib/auth/session';
import { signAdminSession } from '@/lib/auth/jwt';
import { readBoundedJson, RequestBodyTooLarge } from '@/lib/security/body';
import { consumeRateLimit } from '@/lib/security/rate-limit';
import { validateImageFile } from '@/lib/cloudinary';
import { isSameOriginMutation } from '@/lib/security/request';
import nextConfig from '../next.config';

beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.unstubAllEnvs());

describe('security boundaries', () => {
  it('preserves native same-origin form submissions without exposing the private entrance URL', async () => {
    const rules = await nextConfig.headers!();
    const policy = (source: string) => rules.find(rule => rule.source === source)?.headers.find(header => header.key === 'Referrer-Policy')?.value;
    expect(policy('/admin/:path*')).toBe('same-origin');
    expect(policy('/cart')).toBe('same-origin');
    expect(policy('/checkout')).toBe('same-origin');
    expect(policy('/garage-access/:path*')).toBe('no-referrer');
    expect(policy('/confirmation/:path*')).toBe('no-referrer');

    const request = (origin: string, site: string) => new Request('https://dev.example.test/admin/api/login', {
      method: 'POST', headers: { origin, 'sec-fetch-site': site },
    });
    expect(isSameOriginMutation(request('https://dev.example.test', 'same-origin'))).toBe(true);
    expect(isSameOriginMutation(request('null', 'same-origin'))).toBe(false);
    expect(isSameOriginMutation(request('https://other.example.test', 'same-site'))).toBe(false);
  });
  it('accepts only the current version for an existing administrator', async () => {
    const admin = { id: 'admin', email: 'admin@example.test', name: null, sessionVersion: 1 };
    const token = await signAdminSession(admin);
    db.findUnique.mockResolvedValueOnce({ sessionVersion: 1 }).mockResolvedValueOnce({ sessionVersion: 2 }).mockResolvedValueOnce(null);
    expect(await getAdminSessionFromToken(token)).toEqual(admin);
    expect(await getAdminSessionFromToken(token)).toBeNull();
    expect(await getAdminSessionFromToken(token)).toBeNull();
  });
  it('accepts ordinary admin destinations and normalizes out-of-scope paths', () => {
    expect(getSafeAdminRedirectPath('/admin/products?page=2')).toBe('/admin/products?page=2');
    expect(getSafeAdminRedirectPath('/products')).toBe('/admin');
  });
  it('enforces the actual JSON body size, not only the declared length', async () => {
    const req = (body: string) => new Request('https://example.test', { method: 'POST', body });
    await expect(readBoundedJson(req('{"ok":true}'), 20)).resolves.toEqual({ ok: true });
    await expect(readBoundedJson(req('{"ok":true}'), 6)).rejects.toBeInstanceOf(RequestBodyTooLarge);
  });
  it('allows matching image signatures and rejects mislabeled files', async () => {
    await expect(validateImageFile(new File([new Uint8Array([137,80,78,71,13,10,26,10])], 'image.png', { type: 'image/png' }))).resolves.toBeUndefined();
    await expect(validateImageFile(new File(['not an image'], 'image.png', { type: 'image/png' }))).rejects.toThrow('does not match');
  });
  it('returns a rate-limit response and fails closed on a database error', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RATE_LIMIT_SECRET', 'a-test-only-random-looking-string-0000');
    db.queryRaw.mockResolvedValueOnce([{ count: 1 }]).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('offline'));
    const headers = new Headers();
    expect(await consumeRateLimit('admin-login', headers)).toBeNull();
    expect((await consumeRateLimit('admin-login', headers))?.status).toBe(429);
    expect((await consumeRateLimit('admin-login', headers))?.status).toBe(503);
  });
});
