import { getAdminSessionFromCookieStore } from '@/lib/auth/server';
import { prisma } from '@/lib/prisma';
import { badRequestBodyResponse, readBoundedForm } from '@/lib/security/body';
import { isSameOriginMutation } from '@/lib/security/request';

export async function POST(request: Request) {
  if (!await getAdminSessionFromCookieStore()) return new Response(null, { status: 401 });
  if (!isSameOriginMutation(request)) return new Response(null, { status: 403 });
  let form: FormData;
  try { form = await readBoundedForm(request, 8192); }
  catch (error) { return badRequestBodyResponse(error) ?? new Response(null, { status: 400 }); }
  const id = String(form.get('id') ?? '');
  const porterBooking = String(form.get('booking') ?? '').trim();
  if (!id || id.length > 128 || !porterBooking || porterBooking.length > 160) return new Response('Invalid booking reference.', { status: 400 });
  const result = await prisma.order.updateMany({
    where: { id, status: 'PAID', payments: { some: { status: 'PAID' } } },
    data: { porterBooking, status: 'SHIPPED' },
  });
  if (!result.count) return new Response('Order is no longer eligible for dispatch.', { status: 409 });
  return Response.redirect(new URL('/admin/orders', request.url), 303);
}
