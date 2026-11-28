import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { consumeRateLimit } from '@/lib/security/rate-limit';
import { readBoundedForm, RequestBodyTooLarge } from '@/lib/security/body';

import { ADMIN_LOGIN_PATH, authenticateAdmin, createAdminSessionCookie, getSafeAdminRedirectPath } from '@/lib/auth/server';

const loginSchema = z.object({
  email: z.string().trim().max(255).email(),
  password: z.string().min(1).max(72),
  next: z.string().max(1024).optional(),
});

export async function POST(request: NextRequest) {
  const limited = await consumeRateLimit('admin-login', request.headers);
  if (limited) return limited;
  let formData: FormData;
  try { formData = await readBoundedForm(request, 8192); }
  catch (error) {
    if (error instanceof RequestBodyTooLarge) return new Response(null, { status: 413 });
    formData = new FormData();
  }
  const parsed = loginSchema.safeParse({
    email: String(formData.get('email') ?? ''),
    password: String(formData.get('password') ?? ''),
    next: String(formData.get('next') ?? ''),
  });

  if (!parsed.success) {
    return NextResponse.redirect(new URL(`${ADMIN_LOGIN_PATH}?error=invalid`, request.url), 303);
  }

  const adminSession = await authenticateAdmin(parsed.data.email, parsed.data.password);

  if (!adminSession) {
    return NextResponse.redirect(new URL(`${ADMIN_LOGIN_PATH}?error=invalid`, request.url), 303);
  }

  const redirectPath = getSafeAdminRedirectPath(parsed.data.next);
  const response = NextResponse.redirect(new URL(redirectPath, request.url), 303);

  return createAdminSessionCookie(response, adminSession);
}
