// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
import AdminRecoveryPage from '@/app/admin/(auth)/recover/page';
import AdminSecurityPage from '@/app/admin/(protected)/security/page';

const session = vi.hoisted(() => vi.fn());
vi.mock('@/lib/auth/session', () => ({ getAdminSessionFromCookieStore: session }));
vi.mock('next/navigation', () => ({ redirect: (path: string) => { throw new Error(path); } }));
afterEach(cleanup);

it('shows recovery as unavailable without a working code-send form', () => {
  const { container } = render(<AdminRecoveryPage />);
  expect(screen.getByRole('button', { name: 'Send email code' })).toBeDisabled();
  expect(container.querySelector('form')).toBeNull();
});

it('requires an admin session and disables both account-management actions', async () => {
  session.mockResolvedValueOnce(null);
  await expect(AdminSecurityPage()).rejects.toThrow('/admin/login');
  session.mockResolvedValueOnce({ email: 'admin@example.test' });
  const { container } = render(await AdminSecurityPage());
  expect(screen.getByRole('button', { name: 'Change admin email' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Change admin password' })).toBeDisabled();
  expect(container.querySelector('form')).toBeNull();
});
