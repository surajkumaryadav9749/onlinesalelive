import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { HeroBanner, type HeroBannerMediaType, type HeroBannerTextAlignment } from '@/models/HeroBanner';
import { checkAdminAuth, errorResponse, successResponse } from '@/lib/api-helpers';
import {
  validateBannerImageFile,
  saveUploadedBannerFile,
  enforceMaxActiveBanners,
  MAX_ACTIVE_HERO_BANNERS,
  isSafeHeroUrl,
  normalizeOverlayColor,
  normalizeVideoDurationSeconds,
} from '@/lib/hero-banners';
import { revalidateHeroBanners } from '@/lib/revalidate';

function parseBool(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') return val === 'true' || val === '1';
  return fallback;
}

function parseMediaType(val: unknown): HeroBannerMediaType {
  return String(val || '').trim().toLowerCase() === 'video' ? 'video' : 'image';
}

function parseTextAlignment(val: unknown): HeroBannerTextAlignment {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'center' || s === 'right') return s;
  return 'left';
}

/**
 * GET /api/admin/hero-banners
 * Returns all banners (active & historical) with active counter metadata.
 */
export async function GET() {
  const { errorResponse: authError } = await checkAdminAuth();
  if (authError) return authError;

  try {
    await connectToDatabase();

    const banners = await HeroBanner.find({}).sort({ displayOrder: 1, createdAt: -1 }).lean();

    const activeCount = banners.filter((b) => b.isActive).length;

    return successResponse({
      banners,
      totalCount: banners.length,
      activeCount,
      maxActive: MAX_ACTIVE_HERO_BANNERS,
      isAtMaxCapacity: activeCount >= MAX_ACTIVE_HERO_BANNERS,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch hero banners';
    return errorResponse(message, 500);
  }
}

/**
 * POST /api/admin/hero-banners
 * Creates a new Image or Video hero banner with optional mobile asset, poster, and overlay copy.
 * Automatically enforces maximum 5 active banners combined by deactivating the oldest.
 */
export async function POST(req: NextRequest) {
  const { errorResponse: authError } = await checkAdminAuth();
  if (authError) return authError;

  try {
    await connectToDatabase();

    const contentType = req.headers.get('content-type') || '';
    let mediaType: HeroBannerMediaType = 'image';
    let title = '';
    let linkUrl = '';
    let imageUrl = '';
    let mobileImageUrl = '';
    let desktopVideoUrl = '';
    let mobileVideoUrl = '';
    let desktopPosterUrl = '';
    let mobilePosterUrl = '';
    let maxVideoDurationSeconds = 30;
    let isActive = true;
    let displayOrder = 0;

    let overlayEnabled = false;
    let overlaySubheading = '';
    let overlayHeading = '';
    let discountText = '';
    let overlayDescription = '';
    let ctaText = '';
    let ctaUrl = '';
    let textAlignment: HeroBannerTextAlignment = 'left';
    let textColor = '#ffffff';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();

      if (formData.get('desktopVideoFile') || formData.get('mobileVideoFile')) {
        return errorResponse(
          'Video files must be uploaded directly to Vercel Blob storage before submitting this form.',
          400
        );
      }

      mediaType = parseMediaType(formData.get('mediaType'));
      title = ((formData.get('title') as string) || '').trim();
      linkUrl = ((formData.get('linkUrl') as string) || '').trim();
      displayOrder = parseInt((formData.get('displayOrder') as string) || '0', 10) || 0;
      maxVideoDurationSeconds = normalizeVideoDurationSeconds(formData.get('maxVideoDurationSeconds'));

      const activeVal = formData.get('isActive');
      if (activeVal !== null && activeVal !== undefined) {
        isActive = parseBool(activeVal, true);
      }

      desktopVideoUrl = ((formData.get('desktopVideoUrl') as string) || '').trim();
      mobileVideoUrl = ((formData.get('mobileVideoUrl') as string) || '').trim();

      const file = formData.get('file');
      if (file && typeof file !== 'string' && file.size > 0) {
        const validation = validateBannerImageFile(file);
        if (!validation.valid) {
          return errorResponse(validation.error || 'Invalid banner image file', 400);
        }
        imageUrl = await saveUploadedBannerFile(file);
      } else {
        imageUrl = ((formData.get('imageUrl') as string) || '').trim();
      }

      const mobileFile = formData.get('mobileFile') ?? formData.get('mobileImage');
      if (mobileFile && typeof mobileFile !== 'string' && mobileFile.size > 0) {
        const mobileValidation = validateBannerImageFile(mobileFile);
        if (!mobileValidation.valid) {
          return errorResponse(mobileValidation.error || 'Invalid mobile banner image file', 400);
        }
        mobileImageUrl = await saveUploadedBannerFile(mobileFile);
      } else {
        mobileImageUrl = ((formData.get('mobileImageUrl') as string) || '').trim();
      }

      const desktopPosterFile = formData.get('desktopPosterFile');
      if (desktopPosterFile && typeof desktopPosterFile !== 'string' && desktopPosterFile.size > 0) {
        const posterVal = validateBannerImageFile(desktopPosterFile);
        if (!posterVal.valid) {
          return errorResponse(posterVal.error || 'Invalid desktop poster image file', 400);
        }
        desktopPosterUrl = await saveUploadedBannerFile(desktopPosterFile);
      } else {
        desktopPosterUrl = ((formData.get('desktopPosterUrl') as string) || '').trim();
      }

      const mobilePosterFile = formData.get('mobilePosterFile');
      if (mobilePosterFile && typeof mobilePosterFile !== 'string' && mobilePosterFile.size > 0) {
        const mobilePosterVal = validateBannerImageFile(mobilePosterFile);
        if (!mobilePosterVal.valid) {
          return errorResponse(mobilePosterVal.error || 'Invalid mobile poster image file', 400);
        }
        mobilePosterUrl = await saveUploadedBannerFile(mobilePosterFile);
      } else {
        mobilePosterUrl = ((formData.get('mobilePosterUrl') as string) || '').trim();
      }

      overlayEnabled = parseBool(formData.get('overlayEnabled'), false);
      overlaySubheading = ((formData.get('overlaySubheading') as string) || '').trim();
      overlayHeading = ((formData.get('overlayHeading') as string) || '').trim();
      discountText = ((formData.get('discountText') as string) || '').trim();
      overlayDescription = ((formData.get('overlayDescription') as string) || '').trim();
      ctaText = ((formData.get('ctaText') as string) || '').trim();
      ctaUrl = ((formData.get('ctaUrl') as string) || '').trim();
      textAlignment = parseTextAlignment(formData.get('textAlignment'));
      textColor = normalizeOverlayColor((formData.get('textColor') as string) || undefined);
    } else {
      const body = await req.json();
      mediaType = parseMediaType(body.mediaType);
      title = (body.title || '').trim();
      linkUrl = (body.linkUrl || '').trim();
      imageUrl = (body.imageUrl || '').trim();
      mobileImageUrl = (body.mobileImageUrl || '').trim();
      desktopVideoUrl = (body.desktopVideoUrl || '').trim();
      mobileVideoUrl = (body.mobileVideoUrl || '').trim();
      desktopPosterUrl = (body.desktopPosterUrl || '').trim();
      mobilePosterUrl = (body.mobilePosterUrl || '').trim();
      maxVideoDurationSeconds = normalizeVideoDurationSeconds(body.maxVideoDurationSeconds);
      displayOrder = typeof body.displayOrder === 'number' ? body.displayOrder : 0;
      if (typeof body.isActive === 'boolean') {
        isActive = body.isActive;
      }

      overlayEnabled = Boolean(body.overlayEnabled);
      overlaySubheading = String(body.overlaySubheading || '').trim();
      overlayHeading = String(body.overlayHeading || '').trim();
      discountText = String(body.discountText || '').trim();
      overlayDescription = String(body.overlayDescription || '').trim();
      ctaText = String(body.ctaText || '').trim();
      ctaUrl = String(body.ctaUrl || '').trim();
      textAlignment = parseTextAlignment(body.textAlignment);
      textColor = normalizeOverlayColor(body.textColor);
    }

    if (!title) {
      return errorResponse('Banner title is required', 400);
    }

    for (const [label, val, allowRel] of [
      ['Destination link URL', linkUrl, true],
      ['CTA button URL', ctaUrl, true],
      ['Desktop image URL', imageUrl, true],
      ['Mobile image URL', mobileImageUrl, true],
      ['Desktop video URL', desktopVideoUrl, false],
      ['Mobile video URL', mobileVideoUrl, false],
      ['Desktop poster URL', desktopPosterUrl, true],
      ['Mobile poster URL', mobilePosterUrl, true],
    ] as const) {
      if (val && !isSafeHeroUrl(val, { allowRelative: allowRel })) {
        return errorResponse(`${label} must be a valid HTTPS URL${allowRel ? ' or relative /path' : ''}.`, 400);
      }
    }

    if (mediaType === 'video') {
      if (!desktopVideoUrl) {
        return errorResponse('Desktop video (MP4/WebM upload or HTTPS URL) is required for video banners', 400);
      }
      if (!imageUrl && desktopPosterUrl) {
        imageUrl = desktopPosterUrl;
      }
    } else if (!imageUrl) {
      return errorResponse('Banner image is required (upload an image file or provide an image URL)', 400);
    }

    let deactivatedOldest = false;
    let deactivatedCount = 0;

    if (isActive) {
      const result = await enforceMaxActiveBanners(1);
      deactivatedCount = result.deactivatedCount;
      deactivatedOldest = result.deactivatedCount > 0;
    }

    const newBanner = await HeroBanner.create({
      mediaType,
      title,
      imageUrl,
      mobileImageUrl: mobileImageUrl || '',
      desktopVideoUrl: desktopVideoUrl || '',
      mobileVideoUrl: mobileVideoUrl || '',
      desktopPosterUrl: desktopPosterUrl || '',
      mobilePosterUrl: mobilePosterUrl || '',
      maxVideoDurationSeconds,
      linkUrl,
      overlayEnabled,
      overlaySubheading,
      overlayHeading,
      discountText,
      overlayDescription,
      ctaText,
      ctaUrl,
      textAlignment,
      textColor,
      isActive,
      displayOrder,
    });

    revalidateHeroBanners();

    return successResponse(
      {
        banner: newBanner,
        deactivatedOldest,
        deactivatedCount,
        message: deactivatedOldest
          ? 'Banner saved successfully. Oldest active banner was automatically deactivated.'
          : 'Banner saved successfully.',
      },
      201
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to create hero banner';
    return errorResponse(message, 500);
  }
}
