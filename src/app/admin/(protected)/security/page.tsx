import { redirect } from 'next/navigation';
import { getAdminSessionFromCookieStore } from '@/lib/auth/session';

export default async function AdminSecurityPage() {
  const session = await getAdminSessionFromCookieStore();
  if (!session) redirect('/admin/login');

  return (
    <section className="grid max-w-xl gap-4 rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm" aria-labelledby="admin-security-title">
      <h1 id="admin-security-title" className="text-2xl font-semibold">Admin security</h1>
      <p className="text-sm">Current admin email: {session.email}</p>
      <p id="admin-email-notice" className="text-sm text-slate-600">These options are disabled until email verification is configured.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled aria-describedby="admin-email-notice" className="rounded-xl border px-4 py-3 opacity-60">Change admin email</button>
        <button type="button" disabled aria-describedby="admin-email-notice" className="rounded-xl border px-4 py-3 opacity-60">Change admin password</button>
      </div>
    </section>
  );
}
