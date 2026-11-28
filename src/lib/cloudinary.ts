import { MAX_UPLOAD_BYTES } from '@/lib/security/request';
import { v2 as cloudinary } from 'cloudinary';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function assertCloudinaryConfigured() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary credentials are not configured.');
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

export class InvalidImageUpload extends Error {}

export async function validateImageFile(file: File) {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new InvalidImageUpload('Only JPEG, PNG, WebP, and GIF images are supported.');
  }

  if (!file.size || file.size > MAX_UPLOAD_BYTES) {
    throw new InvalidImageUpload('Image must be nonempty and 4 MiB or smaller.');
  }
  const bytes = Buffer.from(await file.slice(0, 16).arrayBuffer());
  const expected = {
    'image/jpeg': bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])),
    'image/png': bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'image/gif': ['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString('ascii')),
    'image/webp': bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP',
  }[file.type];
  if (!expected) throw new InvalidImageUpload('File content does not match the selected image type.');
}

async function uploadImage(file: File, folder: string, publicId?: string) {
  await validateImageFile(file);
  assertCloudinaryConfigured();

  const buffer = Buffer.from(await file.arrayBuffer());
  const dataUri = `data:${file.type};base64,${buffer.toString('base64')}`;

  try {
    const result = await cloudinary.uploader.upload(dataUri, {
      folder,
      ...(publicId ? { public_id: publicId } : {}),
      resource_type: 'image',
      overwrite: false,
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width,
      height: result.height,
    };
  } catch (error) {
    // With a deterministic public id and overwrite disabled, re-uploading an
    // asset that already exists fails. Resolve the existing asset instead so
    // imports can be safely re-run without creating duplicate uploads.
    if (publicId && error instanceof Error && /already exists/i.test(error.message)) {
      const existing = await cloudinary.api.resource(`${folder}/${publicId}`);
      return {
        url: existing.secure_url,
        publicId: existing.public_id,
        width: existing.width,
        height: existing.height,
      };
    }

    throw error;
  }
}

export async function uploadBannerImage(file: File) {
  return uploadImage(file, 'rc-catalog/banners');
}

export async function uploadProductImage(file: File, publicId?: string) {
  return uploadImage(file, 'rc-catalog/products', publicId);
}

export async function uploadCategoryImage(file: File) {
  return uploadImage(file, 'rc-catalog/categories');
}
