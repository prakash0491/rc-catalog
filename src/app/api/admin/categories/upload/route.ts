import { NextRequest, NextResponse } from 'next/server';

import { buildApiError, buildApiSuccess } from '@/lib/api-utils';
import { ADMIN_AUTH_COOKIE, getAdminSessionFromToken } from '@/lib/auth/server';
import { readBoundedForm, RequestBodyTooLarge } from '@/lib/security/body';
import { MAX_UPLOAD_REQUEST_BYTES } from '@/lib/security/request';
import { InvalidImageUpload, uploadCategoryImage } from '@/lib/cloudinary';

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

    const formData = await readBoundedForm(request, MAX_UPLOAD_REQUEST_BYTES);
    const image = formData.get('image');

    if (!(image instanceof File)) {
      return NextResponse.json(buildApiError('Image file is required.', 'INVALID_INPUT'), { status: 400 });
    }

    const upload = await uploadCategoryImage(image);

    return NextResponse.json(buildApiSuccess(upload), { status: 201 });
  } catch (error) {
    if (error instanceof RequestBodyTooLarge) return NextResponse.json(buildApiError('Upload is too large.', 'UPLOAD_FAILED'), { status: 413 });
    if (error instanceof InvalidImageUpload) return NextResponse.json(buildApiError(error.message, 'UPLOAD_FAILED'), { status: 400 });
    console.error('Admin image upload failed');
    return NextResponse.json(buildApiError('Unable to upload image.', 'UPLOAD_FAILED'), { status: 500 });
  }
}
