import path from 'path';
import { HeroBanner } from '@/models/HeroBanner';
import { connectToDatabase } from '@/lib/db';
import { uploadFileToStorage, deleteFileFromStorage } from '@/lib/storage';

export const MAX_ACTIVE_HERO_BANNERS = 5;
export const MAX_BANNER_FILE_SIZE = 5 * 1024 * 1024; // 5 MB images / posters

function parseEnvLimitMb(raw: string | undefined, fallbackMb: number): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 100) {
    return fallbackMb * 1024 * 1024;
  }
  return Math.round(parsed) * 1024 * 1024;
}

export const MAX_DESKTOP_VIDEO_FILE_SIZE = parseEnvLimitMb(
  process.env.NEXT_PUBLIC_HERO_DESKTOP_VIDEO_MAX_MB,
  20
);
export const MAX_MOBILE_VIDEO_FILE_SIZE = parseEnvLimitMb(
  process.env.NEXT_PUBLIC_HERO_MOBILE_VIDEO_MAX_MB,
  10
);
export const DEFAULT_MAX_VIDEO_DURATION_SECONDS = 30;

export const ALLOWED_BANNER_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/jpg',
];

export const ALLOWED_BANNER_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

export const ALLOWED_BANNER_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm'];
export const ALLOWED_BANNER_VIDEO_EXTENSIONS = ['.mp4', '.webm'];

/**
 * Validates uploaded image/poster file against allowed types and file size limit.
 */
export function validateBannerImageFile(file: File): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: 'No image file provided' };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'Uploaded file is empty' };
  }

  if (file.size > MAX_BANNER_FILE_SIZE) {
    return {
      valid: false,
      error: `File size exceeds the 5 MB limit (file is ${(file.size / (1024 * 1024)).toFixed(2)} MB)`,
    };
  }

  const mime = file.type?.toLowerCase() || '';
  const ext = path.extname(file.name || '').toLowerCase();

  const isAllowedMime = ALLOWED_BANNER_MIME_TYPES.includes(mime);
  const isAllowedExt = ALLOWED_BANNER_EXTENSIONS.includes(ext);

  if (!isAllowedMime && !isAllowedExt) {
    return {
      valid: false,
      error: 'Invalid file type. Only JPG, JPEG, PNG, and WebP images are allowed.',
    };
  }

  return { valid: true };
}

/**
 * Validates uploaded video file (desktop max 20 MB by default, mobile max 10 MB by default).
 */
export function validateBannerVideoFile(
  file: { name?: string; size: number; type?: string },
  variant: 'desktop' | 'mobile'
): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: 'No video file provided' };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'Uploaded video file is empty' };
  }

  const limitBytes =
    variant === 'desktop' ? MAX_DESKTOP_VIDEO_FILE_SIZE : MAX_MOBILE_VIDEO_FILE_SIZE;
  const limitMb = Math.round(limitBytes / (1024 * 1024));

  if (file.size > limitBytes) {
    return {
      valid: false,
      error: `${variant === 'desktop' ? 'Desktop' : 'Mobile'} video exceeds the ${limitMb} MB limit (file is ${(file.size / (1024 * 1024)).toFixed(2)} MB)`,
    };
  }

  const mime = file.type?.toLowerCase() || '';
  const ext = path.extname(file.name || '').toLowerCase();

  const isAllowedMime = ALLOWED_BANNER_VIDEO_MIME_TYPES.includes(mime);
  const isAllowedExt = ALLOWED_BANNER_VIDEO_EXTENSIONS.includes(ext);

  if (!isAllowedMime && !isAllowedExt) {
    return {
      valid: false,
      error: 'Invalid video format. Only MP4 and WebM videos are allowed.',
    };
  }

  return { valid: true };
}

/**
 * Validates a banner media or destination URL (relative `/...` or `https://...`).
 */
export function isSafeHeroUrl(value: string, options: { allowRelative?: boolean } = {}): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (options.allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Sanitizes a hex color string for optional overlay typography.
 */
export function normalizeOverlayColor(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed)) {
    return trimmed;
  }
  return '#ffffff';
}

/**
 * Clamps configurable max video slide duration to 5-120 seconds.
 */
export function normalizeVideoDurationSeconds(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_MAX_VIDEO_DURATION_SECONDS;
  return Math.min(120, Math.max(5, Math.round(n)));
}

/**
 * Saves uploaded image/poster file to persistent object storage (Vercel Blob / persistent DB store) and returns the public URL.
 * Videos are intentionally uploaded directly to Vercel Blob via client upload to avoid MongoDB storage and serverless body limits.
 */
export async function saveUploadedBannerFile(file: File): Promise<string> {
  return uploadFileToStorage(file, 'banners');
}

/**
 * Safely deletes an uploaded banner media file from persistent object storage.
 * Ensures the object is deleted if no other banner record references it.
 */
export async function deleteUploadedBannerFile(
  mediaUrl: string,
  excludeBannerId?: string
): Promise<boolean> {
  return deleteFileFromStorage(mediaUrl, 'banners', excludeBannerId);
}

/**
 * Enforces that at most 5 banners remain active across image and video banners combined.
 * When a new active banner is added (or existing activated), if total active exceeds 5,
 * the oldest active banners are deactivated (isActive set to false).
 * Historical records are preserved without deleting media or database entries.
 */
export async function enforceMaxActiveBanners(
  activatingCount: number = 1,
  excludeId?: string
): Promise<{ deactivatedIds: string[]; deactivatedCount: number }> {
  await connectToDatabase();

  const query: Record<string, unknown> = { isActive: true };
  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  // Fetch all currently active banners sorted newest first
  const activeBanners = await HeroBanner.find(query).sort({ createdAt: -1 });

  // How many existing active banners can remain so that + activatingCount <= MAX_ACTIVE_HERO_BANNERS
  const allowedExisting = Math.max(0, MAX_ACTIVE_HERO_BANNERS - activatingCount);

  if (activeBanners.length > allowedExisting) {
    // The items beyond allowedExisting are the oldest
    const toDeactivate = activeBanners.slice(allowedExisting);
    const deactivatedIds = toDeactivate.map((b) => b._id.toString());

    await HeroBanner.updateMany(
      { _id: { $in: deactivatedIds } },
      { $set: { isActive: false } }
    );

    return {
      deactivatedIds,
      deactivatedCount: deactivatedIds.length,
    };
  }

  return {
    deactivatedIds: [],
    deactivatedCount: 0,
  };
}
