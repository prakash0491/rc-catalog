import { consumeRateLimit } from '@/lib/security/rate-limit';
import { configuredDeliveryFee } from '@/lib/configured-delivery';

export async function GET(request: Request) {
  const pin = new URL(request.url).searchParams.get('pin') ?? '';
  if (/^[1-9][0-9]{5}$/.test(pin)) {
    const limited = await consumeRateLimit('checkout-quote', request.headers);
    if (limited) return limited;
  }
  return Response.json({ fee: await configuredDeliveryFee(pin) }, { headers: { 'Cache-Control': 'no-store' } });
}
