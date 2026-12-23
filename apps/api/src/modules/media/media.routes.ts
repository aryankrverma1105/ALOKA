import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireAnyPermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { createSignedUploadParams, deleteCloudinaryAsset } from '../../services/cloudinary.js';
import { AppError, ok } from '../../utils/http.js';

export const mediaRouter = Router();

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB

// Local drag-and-drop upload endpoint (works without Cloudinary keys during local dev).
// Saves validated images into apps/web/public/uploads so Vite serves them immediately at /uploads/<file>.
mediaRouter.post(
  '/upload',
  authenticate,
  requireAnyPermission('products.edit', 'products.dimmer.edit', 'categories.manage', 'cms.manage'),
  validate(
    z.object({
      filename: z.string().min(1).max(200),
      mimeType: z.string().min(3).max(64),
      dataBase64: z.string().min(10),
    })
  ),
  asyncHandler(async (req, res) => {
    const mime = req.body.mimeType.toLowerCase();
    const ext = ALLOWED_MIME_EXT[mime];
    if (!ext) {
      throw AppError.badRequest('Unsupported image type. Please upload JPG, PNG, WebP, or AVIF.', undefined, 'INVALID_MIME_TYPE');
    }

    const base64Clean = req.body.dataBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const buffer = Buffer.from(base64Clean, 'base64');
    if (buffer.length === 0) {
      throw AppError.badRequest('Uploaded file appears empty.');
    }
    if (buffer.length > MAX_BYTES) {
      throw AppError.badRequest('Image must be 8 MB or smaller.', undefined, 'FILE_TOO_LARGE');
    }

    const uploadsDir = path.resolve(process.cwd(), '../web/public/uploads');
    await fs.mkdir(uploadsDir, { recursive: true });

    const safeName = `${crypto.randomUUID()}.${ext}`;
    const fullPath = path.join(uploadsDir, safeName);
    await fs.writeFile(fullPath, buffer);

    ok(
      res,
      {
        url: `/uploads/${safeName}`,
        filename: safeName,
        sizeBytes: buffer.length,
        mimeType: mime,
      },
      undefined,
      201
    );
  })
);

mediaRouter.post(
  '/sign',
  authenticate,
  requireAnyPermission('products.edit', 'products.dimmer.edit', 'categories.manage', 'cms.manage'),
  validate(
    z.object({
      folder: z.enum(['products', 'dimmer', 'categories', 'collections', 'cms', 'banners']).default('products'),
      resourceType: z.enum(['image', 'video']).default('image'),
    })
  ),
  asyncHandler(async (req, res) => {
    const params = createSignedUploadParams(req.body);
    ok(res, params);
  })
);

mediaRouter.delete(
  '/:publicId',
  authenticate,
  requireAnyPermission('products.edit', 'products.dimmer.edit', 'cms.manage'),
  asyncHandler(async (req, res) => {
    const result = await deleteCloudinaryAsset(decodeURIComponent(String(req.params.publicId)));
    ok(res, result);
  })
);
