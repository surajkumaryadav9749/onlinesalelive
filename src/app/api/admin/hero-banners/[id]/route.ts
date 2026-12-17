import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { HeroBanner, type HeroBannerMediaType, type HeroBannerTextAlignment } from '@/models/HeroBanner';
import { checkAdminAuth, errorResponse, successResponse, isValidId } from '@/lib/api-helpers';
import {
  enforceMaxActiveBanners,
  deleteUploadedBannerFile,
  validateBannerImageFile,
  saveUploadedBannerFile,
  isSafeHeroUrl,
  normalizeOverlayColor,
  normalizeVideoDurationSeconds,
} from '@/lib/hero-banners';
import { revalidateHeroBanners } from '@/lib/revalidate';

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parseBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') return val === 'true' || val === '1';
  return false;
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
 * GET /api/admin/hero-banners/[id]
 */
export async function GET(req: NextRequest, context: RouteContext) {
  const { errorResponse: authError } = await checkAdminAuth();
  if (authError) return authError;

  const { id } = await context.params;
  if (!isValidId(id)) {
    return errorResponse('Invalid banner ID', 400);
  }

  try {
    await connectToDatabase();
    const banner = await HeroBanner.findById(id).lean();
    if (!banner) {
      return errorResponse('Hero banner not found', 404);
    }
    return successResponse(banner);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch banner';
    return errorResponse(message, 500);
  }
}

/**
 * PATCH /api/admin/hero-banners/[id]
 * Updates banner details, media type, video/image/poster assets, overlay text/CTA, or active status.
 */
export async function PATCH(req: NextRequest, context: RouteContext) {
  const { errorResponse: authError } = await checkAdminAuth();
  if (authError) return authError;

  const { id } = await context.params;
  if (!isValidId(id)) {
    return errorResponse('Invalid banner ID', 400);
  }

  try {
    await connectToDatabase();
    const existing = await HeroBanner.findById(id);
    if (!existing) {
      return errorResponse('Hero banner not found', 404);
    }

    const contentType = (req.headers.get('content-type') || '').toLowerCase();
    let mediaType: HeroBannerMediaType | undefined;
    let title: string | undefined;
    let linkUrl: string | undefined;
    let imageUrl: string | undefined;
    let mobileImageUrl: string | undefined;
    let desktopVideoUrl: string | undefined;
    let mobileVideoUrl: string | undefined;
    let desktopPosterUrl: string | undefined;
    let mobilePosterUrl: string | undefined;
    let maxVideoDurationSeconds: number | undefined;
    let isActive: boolean | undefined;
    let displayOrder: number | undefined;

    let overlayEnabled: boolean | undefined;
    let overlaySubheading: string | undefined;
    let overlayHeading: string | undefined;
    let discountText: string | undefined;
    let overlayDescription: string | undefined;
    let ctaText: string | undefined;
    let ctaUrl: string | undefined;
    let textAlignment: HeroBannerTextAlignment | undefined;
    let textColor: string | undefined;

    let replacementFile: File | null = null;
    let replacementMobileFile: File | null = null;
    let replacementDesktopPosterFile: File | null = null;
    let replacementMobilePosterFile: File | null = null;
    let removeMobileImage = false;
    let removeMobileVideo = false;
    let removeDesktopPoster = false;
    let removeMobilePoster = false;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();

      if (formData.get('desktopVideoFile') || formData.get('mobileVideoFile')) {
        return errorResponse(
          'Video files must be uploaded directly to Vercel Blob storage before submitting this form.',
          400
        );
      }

      const rawMediaType = formData.get('mediaType');
      if (typeof rawMediaType === 'string' && rawMediaType.trim()) {
        mediaType = parseMediaType(rawMediaType);
      }

      const rawTitle = formData.get('title');
      if (typeof rawTitle === 'string') title = rawTitle.trim();

      const rawLink = formData.get('linkUrl');
      if (typeof rawLink === 'string') linkUrl = rawLink.trim();

      const rawOrder = formData.get('displayOrder');
      if (rawOrder !== null && rawOrder !== undefined) {
        displayOrder = parseInt(String(rawOrder), 10) || 0;
      }

      const rawMaxDuration = formData.get('maxVideoDurationSeconds');
      if (rawMaxDuration !== null && rawMaxDuration !== undefined && String(rawMaxDuration).trim() !== '') {
        maxVideoDurationSeconds = normalizeVideoDurationSeconds(rawMaxDuration);
      }

      const rawActive = formData.get('isActive');
      if (rawActive !== null && rawActive !== undefined) {
        isActive = parseBool(rawActive);
      }

      const rawImageUrl = formData.get('imageUrl');
      if (typeof rawImageUrl === 'string' && rawImageUrl.trim()) {
        imageUrl = rawImageUrl.trim();
      }

      const rawDesktopVideoUrl = formData.get('desktopVideoUrl');
      if (typeof rawDesktopVideoUrl === 'string' && rawDesktopVideoUrl.trim()) {
        desktopVideoUrl = rawDesktopVideoUrl.trim();
      }

      const rawMobileVideoUrl = formData.get('mobileVideoUrl');
      if (typeof rawMobileVideoUrl === 'string') {
        mobileVideoUrl = rawMobileVideoUrl.trim();
      }

      const rawDesktopPosterUrl = formData.get('desktopPosterUrl');
      if (typeof rawDesktopPosterUrl === 'string') {
        desktopPosterUrl = rawDesktopPosterUrl.trim();
      }

      const rawMobilePosterUrl = formData.get('mobilePosterUrl');
      if (typeof rawMobilePosterUrl === 'string') {
        mobilePosterUrl = rawMobilePosterUrl.trim();
      }

      const fileEntry = formData.get('file') ?? formData.get('image');
      if (fileEntry && typeof fileEntry !== 'string' && fileEntry.size > 0) {
        replacementFile = fileEntry as File;
      }

      const mobileFileEntry = formData.get('mobileFile') ?? formData.get('mobileImage');
      if (mobileFileEntry && typeof mobileFileEntry !== 'string' && mobileFileEntry.size > 0) {
        replacementMobileFile = mobileFileEntry as File;
      }

      const desktopPosterEntry = formData.get('desktopPosterFile');
      if (desktopPosterEntry && typeof desktopPosterEntry !== 'string' && desktopPosterEntry.size > 0) {
        replacementDesktopPosterFile = desktopPosterEntry as File;
      }

      const mobilePosterEntry = formData.get('mobilePosterFile');
      if (mobilePosterEntry && typeof mobilePosterEntry !== 'string' && mobilePosterEntry.size > 0) {
        replacementMobilePosterFile = mobilePosterEntry as File;
      }

      const rawMobileImageUrl = formData.get('mobileImageUrl');
      if (typeof rawMobileImageUrl === 'string') {
        mobileImageUrl = rawMobileImageUrl.trim();
      }

      if (parseBool(formData.get('removeMobileImage'))) removeMobileImage = true;
      if (parseBool(formData.get('removeMobileVideo'))) removeMobileVideo = true;
      if (parseBool(formData.get('removeDesktopPoster'))) removeDesktopPoster = true;
      if (parseBool(formData.get('removeMobilePoster'))) removeMobilePoster = true;

      const rawOverlayEnabled = formData.get('overlayEnabled');
      if (rawOverlayEnabled !== null && rawOverlayEnabled !== undefined) {
        overlayEnabled = parseBool(rawOverlayEnabled);
      }
      const rawSubheading = formData.get('overlaySubheading');
      if (typeof rawSubheading === 'string') overlaySubheading = rawSubheading.trim();
      const rawHeading = formData.get('overlayHeading');
      if (typeof rawHeading === 'string') overlayHeading = rawHeading.trim();
      const rawDiscount = formData.get('discountText');
      if (typeof rawDiscount === 'string') discountText = rawDiscount.trim();
      const rawDesc = formData.get('overlayDescription');
      if (typeof rawDesc === 'string') overlayDescription = rawDesc.trim();
      const rawCtaText = formData.get('ctaText');
      if (typeof rawCtaText === 'string') ctaText = rawCtaText.trim();
      const rawCtaUrl = formData.get('ctaUrl');
      if (typeof rawCtaUrl === 'string') ctaUrl = rawCtaUrl.trim();
      const rawAlign = formData.get('textAlignment');
      if (typeof rawAlign === 'string') textAlignment = parseTextAlignment(rawAlign);
      const rawColor = formData.get('textColor');
      if (typeof rawColor === 'string') textColor = normalizeOverlayColor(rawColor);
    } else {
      const body = await req.json().catch(() => ({}));
      if (body.mediaType !== undefined) mediaType = parseMediaType(body.mediaType);
      if (body.title !== undefined) title = String(body.title).trim();
      if (body.linkUrl !== undefined) linkUrl = String(body.linkUrl).trim();
      if (body.imageUrl !== undefined) imageUrl = String(body.imageUrl).trim();
      if (body.mobileImageUrl !== undefined) mobileImageUrl = String(body.mobileImageUrl).trim();
      if (body.desktopVideoUrl !== undefined) desktopVideoUrl = String(body.desktopVideoUrl).trim();
      if (body.mobileVideoUrl !== undefined) mobileVideoUrl = String(body.mobileVideoUrl).trim();
      if (body.desktopPosterUrl !== undefined) desktopPosterUrl = String(body.desktopPosterUrl).trim();
      if (body.mobilePosterUrl !== undefined) mobilePosterUrl = String(body.mobilePosterUrl).trim();
      if (body.maxVideoDurationSeconds !== undefined) {
        maxVideoDurationSeconds = normalizeVideoDurationSeconds(body.maxVideoDurationSeconds);
      }
      if (body.removeMobileImage === true) removeMobileImage = true;
      if (body.removeMobileVideo === true) removeMobileVideo = true;
      if (body.removeDesktopPoster === true) removeDesktopPoster = true;
      if (body.removeMobilePoster === true) removeMobilePoster = true;
      if (body.isActive !== undefined) isActive = Boolean(body.isActive);
      if (body.displayOrder !== undefined) displayOrder = Number(body.displayOrder) || 0;

      if (body.overlayEnabled !== undefined) overlayEnabled = Boolean(body.overlayEnabled);
      if (body.overlaySubheading !== undefined) overlaySubheading = String(body.overlaySubheading || '').trim();
      if (body.overlayHeading !== undefined) overlayHeading = String(body.overlayHeading || '').trim();
      if (body.discountText !== undefined) discountText = String(body.discountText || '').trim();
      if (body.overlayDescription !== undefined) overlayDescription = String(body.overlayDescription || '').trim();
      if (body.ctaText !== undefined) ctaText = String(body.ctaText || '').trim();
      if (body.ctaUrl !== undefined) ctaUrl = String(body.ctaUrl || '').trim();
      if (body.textAlignment !== undefined) textAlignment = parseTextAlignment(body.textAlignment);
      if (body.textColor !== undefined) textColor = normalizeOverlayColor(body.textColor);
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

    const oldImageUrl = existing.imageUrl || '';
    const oldMobileImageUrl = existing.mobileImageUrl || '';
    const oldDesktopVideoUrl = existing.desktopVideoUrl || '';
    const oldMobileVideoUrl = existing.mobileVideoUrl || '';
    const oldDesktopPosterUrl = existing.desktopPosterUrl || '';
    const oldMobilePosterUrl = existing.mobilePosterUrl || '';

    const urlsToDelete: string[] = [];

    // 1. Desktop image replacement
    if (replacementFile) {
      const validation = validateBannerImageFile(replacementFile);
      if (!validation.valid) {
        return errorResponse(validation.error || 'Invalid banner image file', 400);
      }
      const newImageUrl = await saveUploadedBannerFile(replacementFile);
      if (oldImageUrl && oldImageUrl !== newImageUrl) urlsToDelete.push(oldImageUrl);
      existing.imageUrl = newImageUrl;
    } else if (imageUrl !== undefined && imageUrl !== '') {
      if (oldImageUrl && oldImageUrl !== imageUrl) urlsToDelete.push(oldImageUrl);
      existing.imageUrl = imageUrl;
    }

    // 2. Mobile image replacement / removal
    if (removeMobileImage) {
      if (oldMobileImageUrl) urlsToDelete.push(oldMobileImageUrl);
      existing.mobileImageUrl = '';
    } else if (replacementMobileFile) {
      const mobileVal = validateBannerImageFile(replacementMobileFile);
      if (!mobileVal.valid) {
        return errorResponse(mobileVal.error || 'Invalid mobile banner image file', 400);
      }
      const newMobileUrl = await saveUploadedBannerFile(replacementMobileFile);
      if (oldMobileImageUrl && oldMobileImageUrl !== newMobileUrl) urlsToDelete.push(oldMobileImageUrl);
      existing.mobileImageUrl = newMobileUrl;
    } else if (mobileImageUrl !== undefined) {
      if (oldMobileImageUrl && oldMobileImageUrl !== mobileImageUrl) urlsToDelete.push(oldMobileImageUrl);
      existing.mobileImageUrl = mobileImageUrl;
    }

    // 3. Desktop video URL update
    if (desktopVideoUrl !== undefined && desktopVideoUrl !== '') {
      if (oldDesktopVideoUrl && oldDesktopVideoUrl !== desktopVideoUrl) urlsToDelete.push(oldDesktopVideoUrl);
      existing.desktopVideoUrl = desktopVideoUrl;
    }

    // 4. Mobile video URL update / removal
    if (removeMobileVideo) {
      if (oldMobileVideoUrl) urlsToDelete.push(oldMobileVideoUrl);
      existing.mobileVideoUrl = '';
    } else if (mobileVideoUrl !== undefined) {
      if (oldMobileVideoUrl && oldMobileVideoUrl !== mobileVideoUrl) urlsToDelete.push(oldMobileVideoUrl);
      existing.mobileVideoUrl = mobileVideoUrl;
    }

    // 5. Desktop poster replacement / removal
    if (removeDesktopPoster) {
      if (oldDesktopPosterUrl) urlsToDelete.push(oldDesktopPosterUrl);
      existing.desktopPosterUrl = '';
    } else if (replacementDesktopPosterFile) {
      const posterVal = validateBannerImageFile(replacementDesktopPosterFile);
      if (!posterVal.valid) {
        return errorResponse(posterVal.error || 'Invalid desktop poster image file', 400);
      }
      const newPosterUrl = await saveUploadedBannerFile(replacementDesktopPosterFile);
      if (oldDesktopPosterUrl && oldDesktopPosterUrl !== newPosterUrl) urlsToDelete.push(oldDesktopPosterUrl);
      existing.desktopPosterUrl = newPosterUrl;
    } else if (desktopPosterUrl !== undefined) {
      if (oldDesktopPosterUrl && oldDesktopPosterUrl !== desktopPosterUrl) urlsToDelete.push(oldDesktopPosterUrl);
      existing.desktopPosterUrl = desktopPosterUrl;
    }

    // 6. Mobile poster replacement / removal
    if (removeMobilePoster) {
      if (oldMobilePosterUrl) urlsToDelete.push(oldMobilePosterUrl);
      existing.mobilePosterUrl = '';
    } else if (replacementMobilePosterFile) {
      const mobilePosterVal = validateBannerImageFile(replacementMobilePosterFile);
      if (!mobilePosterVal.valid) {
        return errorResponse(mobilePosterVal.error || 'Invalid mobile poster image file', 400);
      }
      const newMobilePosterUrl = await saveUploadedBannerFile(replacementMobilePosterFile);
      if (oldMobilePosterUrl && oldMobilePosterUrl !== newMobilePosterUrl) urlsToDelete.push(oldMobilePosterUrl);
      existing.mobilePosterUrl = newMobilePosterUrl;
    } else if (mobilePosterUrl !== undefined) {
      if (oldMobilePosterUrl && oldMobilePosterUrl !== mobilePosterUrl) urlsToDelete.push(oldMobilePosterUrl);
      existing.mobilePosterUrl = mobilePosterUrl;
    }

    if (mediaType !== undefined) existing.mediaType = mediaType;
    const effectiveMediaType = existing.mediaType === 'video' ? 'video' : 'image';

    if (effectiveMediaType === 'video' && !existing.desktopVideoUrl) {
      return errorResponse('Desktop video is required when Media Type is Video Banner', 400);
    }
    if (effectiveMediaType === 'image' && !existing.imageUrl) {
      return errorResponse('Desktop image is required when Media Type is Image Banner', 400);
    }

    if (effectiveMediaType === 'video' && !existing.imageUrl && existing.desktopPosterUrl) {
      existing.imageUrl = existing.desktopPosterUrl;
    }

    let deactivatedOldest = false;
    if (isActive === true && !existing.isActive) {
      const result = await enforceMaxActiveBanners(1, id);
      deactivatedOldest = result.deactivatedCount > 0;
    }

    if (title !== undefined && title.length > 0) existing.title = title;
    if (linkUrl !== undefined) existing.linkUrl = linkUrl;
    if (isActive !== undefined) existing.isActive = isActive;
    if (displayOrder !== undefined) existing.displayOrder = displayOrder;
    if (maxVideoDurationSeconds !== undefined) existing.maxVideoDurationSeconds = maxVideoDurationSeconds;

    if (overlayEnabled !== undefined) existing.overlayEnabled = overlayEnabled;
    if (overlaySubheading !== undefined) existing.overlaySubheading = overlaySubheading;
    if (overlayHeading !== undefined) existing.overlayHeading = overlayHeading;
    if (discountText !== undefined) existing.discountText = discountText;
    if (overlayDescription !== undefined) existing.overlayDescription = overlayDescription;
    if (ctaText !== undefined) existing.ctaText = ctaText;
    if (ctaUrl !== undefined) existing.ctaUrl = ctaUrl;
    if (textAlignment !== undefined) existing.textAlignment = textAlignment;
    if (textColor !== undefined) existing.textColor = textColor;

    await existing.save();

    // Clean up replaced media after successful save
    for (const staleUrl of new Set(urlsToDelete)) {
      await deleteUploadedBannerFile(staleUrl, id);
    }

    revalidateHeroBanners();

    return successResponse({
      banner: existing,
      deactivatedOldest,
      message: deactivatedOldest
        ? 'Banner updated and activated. Oldest active banner was automatically deactivated.'
        : 'Banner updated successfully.',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update hero banner';
    return errorResponse(message, 500);
  }
}

export const PUT = PATCH;

/**
 * DELETE /api/admin/hero-banners/[id]
 * Deactivates or permanently removes a banner and cleans up unreferenced media assets.
 */
export async function DELETE(req: NextRequest, context: RouteContext) {
  const { errorResponse: authError } = await checkAdminAuth();
  if (authError) return authError;

  const { id } = await context.params;
  if (!isValidId(id)) {
    return errorResponse('Invalid banner ID', 400);
  }

  try {
    await connectToDatabase();

    const url = new URL(req.url);
    const permanent = url.searchParams.get('permanent') === 'true';

    if (permanent) {
      const existing = await HeroBanner.findById(id);
      if (!existing) {
        return errorResponse('Banner not found', 404);
      }

      const candidateUrls = new Set(
        [
          existing.imageUrl,
          existing.mobileImageUrl,
          existing.desktopVideoUrl,
          existing.mobileVideoUrl,
          existing.desktopPosterUrl,
          existing.mobilePosterUrl,
        ].filter((u): u is string => Boolean(u && u.trim()))
      );

      await HeroBanner.findByIdAndDelete(id);

      for (const mediaUrl of candidateUrls) {
        await deleteUploadedBannerFile(mediaUrl, id);
      }
    } else {
      const banner = await HeroBanner.findByIdAndUpdate(
        id,
        { $set: { isActive: false } },
        { new: true }
      );
      if (!banner) {
        return errorResponse('Banner not found', 404);
      }
    }

    revalidateHeroBanners();

    return successResponse({
      message: permanent ? 'Banner permanently deleted' : 'Banner deactivated successfully',
      id,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to delete hero banner';
    return errorResponse(message, 500);
  }
}
