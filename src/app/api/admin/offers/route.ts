import { NextRequest, NextResponse } from 'next/server';
import { badRequestBodyResponse, readBoundedForm } from '@/lib/security/body';
import { z } from 'zod';

import { buildApiError, buildApiSuccess, formatZodErrorMessage } from '@/lib/api-utils';
import { ADMIN_AUTH_COOKIE, getAdminSessionFromToken } from '@/lib/auth/server';
import { createOffer, parseOfferForm } from '@/lib/offers';

async function requireAdminSession(request: NextRequest) {
  const token = request.cookies.get(ADMIN_AUTH_COOKIE)?.value;

  if (!token) {
    return null;
  }

  return getAdminSessionFromToken(token);
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireAdminSession(request);

    if (!session) {
      return NextResponse.json(buildApiError('Unauthorized.', 'UNAUTHORIZED'), { status: 401 });
    }

    const offer = await createOffer(parseOfferForm(await readBoundedForm(request, 256 * 1024)));
    return NextResponse.json(buildApiSuccess(offer), { status: 201 });
  } catch (error) {
    const bodyError = badRequestBodyResponse(error);
    if (bodyError) return bodyError;
    if (error instanceof z.ZodError) {
      return NextResponse.json(buildApiError(formatZodErrorMessage(error), 'INVALID_INPUT'), { status: 400 });
    }

    return NextResponse.json(buildApiError('Unable to create offer.', 'INTERNAL_SERVER_ERROR'), { status: 500 });
  }
}
