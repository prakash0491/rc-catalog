"use client";

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Alert, Input, Textarea, Toast } from '@/components/ui';

type SettingsFormValues = {
  deliveryRates: string;
  businessName: string;
  logo: string;
  phone: string;
  email: string;
  whatsapp: string;
  instagram: string;
  facebook: string;
  youtube: string;
  address: string;
  businessHours: string;
  seoTitle: string;
  seoDescription: string;
};

export function SettingsForm({ initialValues }: { initialValues: SettingsFormValues }) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<'saved' | 'error' | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setNotice(null);

    try {
      const response = await fetch('/api/admin/settings', {
        method: 'PUT',
        body: new FormData(event.currentTarget),
      });

      if (!response.ok || (await response.json())?.success !== true) throw new Error('Settings save failed');

      setNotice('saved');
      router.refresh();
    } catch {
      setNotice('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
      <label className="block">Delivery PIN codes and charges in rupees (one per line, e.g. 560001 49)
        <Textarea name="deliveryRates" defaultValue={initialValues.deliveryRates} />
      </label>
      <div className="grid gap-5 md:grid-cols-2">
        <label className="space-y-2 md:col-span-2">
          <span className="text-sm font-medium text-slate-700">Business name</span>
          <Input name="businessName" defaultValue={initialValues.businessName} required />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-medium text-slate-700">Logo URL</span>
          <Input name="logo" defaultValue={initialValues.logo} />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-medium text-slate-700">Email</span>
          <Input name="email" type="email" defaultValue={initialValues.email} />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-medium text-slate-700">Phone</span>
          <Input name="phone" defaultValue={initialValues.phone} />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-medium text-slate-700">WhatsApp</span>
          <Input name="whatsapp" defaultValue={initialValues.whatsapp} />
        </label>
        <label className="space-y-2 md:col-span-2">
          <span className="text-sm font-medium text-slate-700">Address</span>
          <Textarea name="address" defaultValue={initialValues.address} />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-medium text-slate-700">Business hours</span>
          <Input name="businessHours" defaultValue={initialValues.businessHours} />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-medium text-slate-700">Instagram</span>
          <Input name="instagram" defaultValue={initialValues.instagram} />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-medium text-slate-700">Facebook</span>
          <Input name="facebook" defaultValue={initialValues.facebook} />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-medium text-slate-700">YouTube</span>
          <Input name="youtube" defaultValue={initialValues.youtube} />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-medium text-slate-700">SEO title</span>
          <Input name="seoTitle" defaultValue={initialValues.seoTitle} maxLength={160} />
        </label>
        <label className="space-y-2 md:col-span-2">
          <span className="text-sm font-medium text-slate-700">SEO description</span>
          <Textarea name="seoDescription" defaultValue={initialValues.seoDescription} />
        </label>
      </div>

      <button type="submit" disabled={isSubmitting} className="rounded-2xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60">
        {isSubmitting ? 'Saving...' : 'Save settings'}
      </button>
      {notice ? (
        <div className="fixed inset-x-4 bottom-4 z-50 flex max-w-sm items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xl sm:left-auto sm:right-6 sm:bottom-6">
          {notice === 'saved' ? (
            <Toast title="Settings saved." className="min-w-0 flex-1 border-0 bg-emerald-50 shadow-none">
              Your changes have been applied.
            </Toast>
          ) : (
            <Alert tone="error" role="alert" className="flex-1">Unable to save settings. Please try again.</Alert>
          )}
          <button type="button" onClick={() => setNotice(null)} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
            Dismiss
          </button>
        </div>
      ) : null}
    </form>
  );
}
