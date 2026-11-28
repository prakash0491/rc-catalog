import Link from 'next/link';

export default function AdminRecoveryPage() {
  return (
    <main className="mx-auto grid max-w-md gap-4 p-6">
      <h1 className="text-2xl font-semibold">Reset admin password</h1>
      <p role="status">Email recovery is not available yet. No code will be sent.</p>
      <button type="button" disabled className="rounded-xl border px-4 py-3 opacity-60">Send email code</button>
      <Link href="/admin/login" className="underline">Back to admin login</Link>
    </main>
  );
}
