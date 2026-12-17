import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { checkAdminAuth, errorResponse, successResponse } from '@/lib/api-helpers';
import { isBlobStorageConfigured } from '@/lib/storage';
import {
  ALLOWED_BANNER_EXTENSIONS,
  ALLOWED_BANNER_VIDEO_EXTENSIONS,
  MAX_BANNER_FILE_SIZE,
  MAX_DESKTOP_VIDEO_FILE_SIZE,
  MAX_MOBILE_VIDEO_FILE_SIZE,
} from '@/lib/hero-banners';

type UploadVariant =
  | 'desktop-video'
  | 'mobile-video'
  | 'desktop-image'
  | 'mobile-image'
  | 'desktop-poster'
  | 'mobile-poster';

const VIDEO_VARIANTS = new Set<UploadVariant>(['desktop-video', 'mobile-video']);

/**
 * GET /api/admin/hero-banners/upload
 * Reports storage mode (Vercel Blob vs fallback) and configured upload limits.
 */
export async function GET() {
  const { errorResponse: authError } = await checkAdminAuth();
  if (authError) return authError;

  return successResponse({
    blobConfigured: isBlobStorageConfigured(),
    limits: {
      imageMaxBytes: MAX_BANNER_FILE_SIZE,
      desktopVideoMaxBytes: MAX_DESKTOP_VIDEO_FILE_SIZE,
      mobileVideoMaxBytes: MAX_MOBILE_VIDEO_FILE_SIZE,
    },
  });
}

/**
 * POST /api/admin/hero-banners/upload
 * Generates client upload tokens for direct browser-to-Vercel-Blob uploads (required for large videos).
 */
export async function POST(req: NextRequest) {
  let body: HandleUploadBody;
  try {
    body = (await req.json()) as HandleUploadBody;
  } catch {
    return errorResponse('Invalid upload request payload', 400);
  }

  // Require authenticated admin session before generating client upload tokens.
  if (body.type !== 'blob.upload-completed') {
    const { errorResponse: authError } = await checkAdminAuth();
    if (authError) return authError;
  }

  if (!isBlobStorageConfigured()) {
    return errorResponse(
      'Vercel Blob Storage (BLOB_READ_WRITE_TOKEN) is not configured. Video file uploads require Vercel Blob Storage; images and external HTTPS video URLs still work.',
      503
    );
  }

  try {
    const jsonResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const { session } = await checkAdminAuth();
        if (!session) {
          throw new Error('Unauthorized: Admin session required');
        }

        let variant: UploadVariant = 'desktop-video';
        if (clientPayload) {
          try {
            const parsed = JSON.parse(clientPayload) as { variant?: UploadVariant };
            if (parsed.variant) {
              variant = parsed.variant;
            }
          } catch {
            throw new Error('Invalid upload metadata payload');
          }
        }

        const normalizedPath = pathname.replace(/^\/+/, '');
        if (!normalizedPath.startsWith('banners/')) {
          throw new Error('Invalid upload destination path');
        }

        const ext = path.extname(normalizedPath).toLowerCase();
        const isVideo = VIDEO_VARIANTS.has(variant);

        if (isVideo) {
          if (!ALLOWED_BANNER_VIDEO_EXTENSIONS.includes(ext)) {
            throw new Error('Invalid video format. Only MP4 and WebM files are allowed.');
          }
          return {
            allowedContentTypes: ['video/mp4', 'video/webm'],
            maximumSizeInBytes:
              variant === 'desktop-video'
                ? MAX_DESKTOP_VIDEO_FILE_SIZE
                : MAX_MOBILE_VIDEO_FILE_SIZE,
            addRandomSuffix: true,
          };
        }

        if (!ALLOWED_BANNER_EXTENSIONS.includes(ext)) {
          throw new Error('Invalid image format. Only JPG, JPEG, PNG, and WebP files are allowed.');
        }

        return {
          allowedContentTypes: ['image/jpeg', 'image/png', 'image/webp'],
          maximumSizeInBytes: MAX_BANNER_FILE_SIZE,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {
        // Blob URL is saved when the admin submits the hero banner create/update request.
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to authorize upload';
    const status = message.toLowerCase().includes('unauthorized') ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
