import { InquiryStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { badRequestBodyResponse, readBoundedJson } from '@/lib/security/body';
import { z } from 'zod';

import { buildApiError, buildApiSuccess } from '@/lib/api-utils';
import { ADMIN_AUTH_COOKIE, getAdminSessionFromToken } from '@/lib/auth/server';
import { updateInquiryStatus } from '@/lib/admin-inquiries';

const statusSchema = z.object({
  status: z.nativeEnum(InquiryStatus),
});

async function requireAdminSession(request: NextRequest) {
  const token = request.cookies.get(ADMIN_AUTH_COOKIE)?.value;

  if (!token) {
    return null;
  }

  return getAdminSessionFromToken(token);
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAdminSession(request);

    if (!session) {
      return NextResponse.json(buildApiError('Unauthorized.', 'UNAUTHORIZED'), { status: 401 });
    }

    const { id } = await context.params;
    const input = statusSchema.parse(await readBoundedJson(request, 32 * 1024));
    const inquiry = await updateInquiryStatus(id, input.status);

    return NextResponse.json(buildApiSuccess(inquiry));
  } catch (error) {
    const bodyError = badRequestBodyResponse(error);
    if (bodyError) return bodyError;
    if (error instanceof z.ZodError) {
      return NextResponse.json(buildApiError('Invalid inquiry status.', 'INVALID_INPUT'), { status: 400 });
    }

    return NextResponse.json(buildApiError('Unable to update inquiry.', 'INTERNAL_SERVER_ERROR'), { status: 500 });
  }
}
