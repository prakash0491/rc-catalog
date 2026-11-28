import 'server-only';
import { prisma } from '@/lib/prisma';
import { deliveryFeePaise } from './delivery';

export async function configuredDeliveryFee(pin: string) {
  if (!/^[1-9][0-9]{5}$/.test(pin)) return null;
  const settings = await prisma.businessSettings.findFirst({ orderBy: { createdAt: 'asc' }, select: { deliveryRates: true } });
  if (settings?.deliveryRates == null) return deliveryFeePaise(pin);
  const row = settings.deliveryRates.split(/\r?\n/).map(line => line.trim().split(/\s+/)).find(([code]) => code === pin);
  if (!row || row.length !== 2 || !/^\d{1,5}(?:\.\d{1,2})?$/.test(row[1])) return null;
  return Math.round(Number(row[1]) * 100);
}
