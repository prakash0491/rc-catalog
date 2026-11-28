// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
import { SettingsForm } from '@/app/admin/(protected)/settings/_components/settings-form';

const initialValues = {
  deliveryRates: '', businessName: 'VISH GARAGE', logo: '', phone: '', email: '', whatsapp: '',
  instagram: '', facebook: '', youtube: '', address: '', businessHours: '', seoTitle: '', seoDescription: '',
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('shows a dismissible success popup only after the API confirms the save', async () => {
  let resolve!: (response: Response) => void;
  const save = vi.fn(() => new Promise<Response>(done => { resolve = done; }));
  vi.stubGlobal('fetch', save);
  render(<SettingsForm initialValues={initialValues} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'WhatsApp' }), { target: { value: '+919876543210' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));
  expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  await act(async () => resolve(Response.json({ success: true })));
  expect(screen.getByRole('status')).toHaveTextContent('Settings saved.');
  expect(router.refresh).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

it.each([
  () => Response.json({ success: false }, { status: 400 }),
  () => new Response('<html>Sign in</html>', { status: 200 }),
])('shows an error instead of confirming an unsuccessful save', async (response) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response()));
  render(<SettingsForm initialValues={initialValues} />);
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to save settings');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(router.refresh).not.toHaveBeenCalled();
});
