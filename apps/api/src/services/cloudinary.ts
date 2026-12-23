import { v2 as cloudinary } from 'cloudinary';
import { env, isCloudinaryConfigured } from '../config/env.js';
import { AppError } from '../utils/http.js';

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export function createSignedUploadParams(params: { folder?: string; resourceType?: 'image' | 'video' }) {
  if (!isCloudinaryConfigured()) {
    throw AppError.unprocessable(
      'Cloudinary credentials are not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.',
      { configured: false },
      'CLOUDINARY_NOT_CONFIGURED'
    );
  }
  const timestamp = Math.round(Date.now() / 1000);
  const folder = params.folder ? `${env.CLOUDINARY_UPLOAD_FOLDER}/${params.folder}` : env.CLOUDINARY_UPLOAD_FOLDER;
  const toSign = { timestamp, folder };
  const signature = cloudinary.utils.api_sign_request(toSign, env.CLOUDINARY_API_SECRET);

  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    timestamp,
    folder,
    signature,
    resourceType: params.resourceType || 'image',
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/${params.resourceType || 'image'}/upload`,
  };
}

export async function deleteCloudinaryAsset(publicId: string, resourceType: 'image' | 'video' = 'image') {
  if (!isCloudinaryConfigured()) {
    return { skipped: true };
  }
  return cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
}
