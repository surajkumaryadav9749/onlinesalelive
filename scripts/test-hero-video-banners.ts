import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { NextRequest } from 'next/server';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HeroBanner } from '../src/models/HeroBanner';
import { HeroBackgroundCarousel } from '../src/components/home/HeroBackgroundCarousel';
import { HeroSection } from '../src/components/home/HeroSection';
import {
  validateBannerImageFile,
  validateBannerVideoFile,
  isSafeHeroUrl,
  normalizeOverlayColor,
  normalizeVideoDurationSeconds,
} from '../src/lib/hero-banners';
import { publicCatalog, PRODUCT_PLACEHOLDER } from '../src/lib/amazon-compliance';

const require = createRequire(import.meta.url);

async function main() {
  // 1. Validation helpers: images, MP4/WebM videos, limits, URLs, colors, durations
  assert.equal(
    validateBannerImageFile(new File([new Uint8Array(1024)], 'banner.webp', { type: 'image/webp' })).valid,
    true
  );
  assert.equal(
    validateBannerImageFile(new File([new Uint8Array(1024)], 'bad.svg', { type: 'image/svg+xml' })).valid,
    false
  );
  assert.equal(
    validateBannerVideoFile({ name: 'christmas.mp4', size: 15 * 1024 * 1024, type: 'video/mp4' }, 'desktop').valid,
    true
  );
  assert.equal(
    validateBannerVideoFile({ name: 'christmas.webm', size: 8 * 1024 * 1024, type: 'video/webm' }, 'mobile').valid,
    true
  );
  assert.equal(
    validateBannerVideoFile({ name: 'huge.mp4', size: 21 * 1024 * 1024, type: 'video/mp4' }, 'desktop').valid,
    false,
    'Desktop video > 20 MB default must fail validation'
  );
  assert.equal(
    validateBannerVideoFile({ name: 'huge-mob.mp4', size: 11 * 1024 * 1024, type: 'video/mp4' }, 'mobile').valid,
    false,
    'Mobile video > 10 MB default must fail validation'
  );
  assert.equal(
    validateBannerVideoFile({ name: 'clip.mov', size: 2 * 1024 * 1024, type: 'video/quicktime' }, 'desktop').valid,
    false,
    'Unsupported .mov video must fail validation'
  );
  assert.equal(isSafeHeroUrl('https://cdn.example.com/xmas.mp4'), true);
  assert.equal(isSafeHeroUrl('javascript:alert(1)', { allowRelative: true }), false);
  assert.equal(isSafeHeroUrl('/deals', { allowRelative: true }), true);
  assert.equal(normalizeOverlayColor('#f97316'), '#f97316');
  assert.equal(normalizeOverlayColor('red'), '#ffffff');
  assert.equal(normalizeVideoDurationSeconds(200), 120);
  assert.equal(normalizeVideoDurationSeconds(2), 5);
  assert.equal(normalizeVideoDurationSeconds(25), 25);

  // 2. Schema backward compatibility: existing image banner without mediaType resolves cleanly
  const legacyBanner = new HeroBanner({
    title: 'Legacy Diwali Image Banner',
    imageUrl: '/uploads/banners/legacy.png',
  });
  assert.equal(legacyBanner.mediaType, 'image');
  assert.equal(legacyBanner.overlayEnabled, false);
  assert.equal(legacyBanner.maxVideoDurationSeconds, 30);

  // 3. Compliance helper sanitizes Amazon-hosted poster URLs on public catalog
  const sanitizedPosterBanner = publicCatalog({
    title: 'Poster check',
    mediaType: 'video',
    desktopVideoUrl: 'https://cdn.example.com/hero.mp4',
    desktopPosterUrl: 'https://m.media-amazon.com/images/I/poster.jpg',
    mobilePosterUrl: 'https://ssl-images-amazon.com/images/I/mob.jpg',
  });
  assert.equal(sanitizedPosterBanner.desktopPosterUrl, PRODUCT_PLACEHOLDER);
  assert.equal(sanitizedPosterBanner.mobilePosterUrl, PRODUCT_PLACEHOLDER);

  // 4. Mock DB / Auth / Revalidate for Admin API route verification
  const modules = ['../src/lib/api-helpers', '../src/lib/db', '../src/lib/revalidate'];
  const originals = modules.map((id) => {
    const filename = require.resolve(id);
    require(filename);
    return { filename, module: require.cache[filename]!, exports: require.cache[filename]!.exports };
  });

  const origFind = HeroBanner.find;
  const origFindById = HeroBanner.findById;
  const origUpdateMany = HeroBanner.updateMany;
  const origCreate = HeroBanner.create;
  const origDelete = HeroBanner.findByIdAndDelete;
  const origBlobToken = process.env.BLOB_READ_WRITE_TOKEN;

  let isAdmin = false;
  let revalidatedCount = 0;
  let updateManyCalledWith: Record<string, unknown> = {};
  let lastCreatedDoc: Record<string, unknown> = {};

  try {
    originals[0].module.exports = {
      ...originals[0].exports,
      checkAdminAuth: async () =>
        isAdmin
          ? { session: { role: 'admin', id: 'adm-1' }, errorResponse: null }
          : { session: null, errorResponse: new Response(JSON.stringify({ success: false, error: 'Unauthorized' }), { status: 401 }) },
    };
    originals[1].module.exports = {
      ...originals[1].exports,
      connectToDatabase: async () => ({ mocked: true }),
    };
    originals[2].module.exports = {
      ...originals[2].exports,
      revalidateHeroBanners: () => {
        revalidatedCount++;
      },
    };

    const { GET: getUploadConfig, POST: postUploadToken } = require('../src/app/api/admin/hero-banners/upload/route') as typeof import('../src/app/api/admin/hero-banners/upload/route');
    const { POST: createBanner } = require('../src/app/api/admin/hero-banners/route') as typeof import('../src/app/api/admin/hero-banners/route');
    const { PATCH: patchBanner } = require('../src/app/api/admin/hero-banners/[id]/route') as typeof import('../src/app/api/admin/hero-banners/[id]/route');

    // 4a. Unauthenticated upload token request fails closed with 401
    isAdmin = false;
    const unauthUploadRes = await postUploadToken(
      new NextRequest('https://www.onlinesalelive.in/api/admin/hero-banners/upload', {
        method: 'POST',
        body: JSON.stringify({ type: 'blob.generate-client-token', payload: { pathname: 'banners/x.mp4', multipart: false, clientPayload: null } }),
        headers: { 'Content-Type': 'application/json' },
      })
    );
    assert.equal(unauthUploadRes.status, 401);

    // 4b. When BLOB_READ_WRITE_TOKEN is absent, admin GET reports blobConfigured=false and POST returns 503
    isAdmin = true;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    const cfgRes = await getUploadConfig();
    const cfgJson = await cfgRes.json();
    assert.equal(cfgJson.data.blobConfigured, false);
    assert.equal(cfgJson.data.limits.desktopVideoMaxBytes, 20 * 1024 * 1024);

    const noBlobUploadRes = await postUploadToken(
      new NextRequest('https://www.onlinesalelive.in/api/admin/hero-banners/upload', {
        method: 'POST',
        body: JSON.stringify({ type: 'blob.generate-client-token', payload: { pathname: 'banners/x.mp4', multipart: false, clientPayload: null } }),
        headers: { 'Content-Type': 'application/json' },
      })
    );
    assert.equal(noBlobUploadRes.status, 503);

    // 4c. Reject direct FormData video files on POST /api/admin/hero-banners (never save video blobs to MongoDB)
    const badForm = new FormData();
    badForm.append('mediaType', 'video');
    badForm.append('title', 'Direct Video');
    badForm.append('desktopVideoFile', new File([new Uint8Array(64)], 'x.mp4', { type: 'video/mp4' }));
    const directVideoRes = await createBanner(
      new NextRequest('https://www.onlinesalelive.in/api/admin/hero-banners', { method: 'POST', body: badForm })
    );
    assert.equal(directVideoRes.status, 400);

    // 4d. Max 5 active banners enforced across mixed image + video banners on POST
    const fiveExistingActive = Array.from({ length: 5 }, (_, i) => ({
      _id: `00000000000000000000001${i}`,
      mediaType: i % 2 === 0 ? 'image' : 'video',
      isActive: true,
    }));
    HeroBanner.find = (() => ({
      sort: async () => fiveExistingActive,
    })) as unknown as typeof HeroBanner.find;
    HeroBanner.updateMany = (async (filter: Record<string, unknown>, update: Record<string, unknown>) => {
      updateManyCalledWith = { filter, update };
      return { modifiedCount: 1 };
    }) as unknown as typeof HeroBanner.updateMany;
    HeroBanner.create = (async (doc: Record<string, unknown>) => {
      lastCreatedDoc = doc;
      return { _id: '000000000000000000000099', ...doc };
    }) as unknown as typeof HeroBanner.create;

    const createVideoRes = await createBanner(
      new NextRequest('https://www.onlinesalelive.in/api/admin/hero-banners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaType: 'video',
          title: 'Christmas Magic Campaign',
          desktopVideoUrl: 'https://cdn.example.com/christmas-desktop.mp4',
          mobileVideoUrl: 'https://cdn.example.com/christmas-mobile.mp4',
          desktopPosterUrl: 'https://cdn.example.com/christmas-poster.webp',
          maxVideoDurationSeconds: 20,
          overlayEnabled: true,
          overlaySubheading: 'Holiday Collection',
          overlayHeading: 'Festive Shopping Guides',
          ctaText: 'Explore Deals',
          ctaUrl: '/deals',
          textAlignment: 'center',
          textColor: '#ffffff',
          displayOrder: 0,
          isActive: true,
        }),
      })
    );
    assert.equal(createVideoRes.status, 201);
    const createdJson = await createVideoRes.json();
    assert.equal(createdJson.data.deactivatedOldest, true, 'Creating 6th active banner must deactivate oldest');
    assert.ok('filter' in updateManyCalledWith, 'enforceMaxActiveBanners must deactivate excess active slide');
    assert.equal(lastCreatedDoc.mediaType, 'video');
    assert.equal(lastCreatedDoc.imageUrl, 'https://cdn.example.com/christmas-poster.webp');
    assert.equal(revalidatedCount, 1);

    // 4e. Edit / Patch preserves validation and supports toggling overlay/status
    const mockExisting = {
      _id: '000000000000000000000099',
      mediaType: 'video',
      title: 'Christmas Magic Campaign',
      imageUrl: 'https://cdn.example.com/christmas-poster.webp',
      mobileImageUrl: '',
      desktopVideoUrl: 'https://cdn.example.com/christmas-desktop.mp4',
      mobileVideoUrl: '',
      desktopPosterUrl: 'https://cdn.example.com/christmas-poster.webp',
      mobilePosterUrl: '',
      maxVideoDurationSeconds: 20,
      linkUrl: '/deals',
      overlayEnabled: true,
      isActive: false,
      displayOrder: 0,
      save: async () => mockExisting,
    };
    HeroBanner.findById = (async () => mockExisting) as unknown as typeof HeroBanner.findById;
    const patchRes = await patchBanner(
      new NextRequest('https://www.onlinesalelive.in/api/admin/hero-banners/000000000000000000000099', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: true, overlayEnabled: false }),
      }),
      { params: Promise.resolve({ id: '000000000000000000000099' }) }
    );
    assert.equal(patchRes.status, 200);
    assert.equal(mockExisting.isActive, true);
    assert.equal(mockExisting.overlayEnabled, false);

    // 5. Carousel SSR rendering verification
    // 5a. Single active video slide inside HeroBackgroundCarousel: continuous loop, no arrows/dots, no overlay when disabled, NO in-banner playback controls
    const singleVideoBanner = {
      id: 'vid-1',
      title: 'Single Video Campaign',
      mediaType: 'video' as const,
      imageUrl: '/uploads/banners/poster.webp',
      desktopVideoUrl: 'https://cdn.example.com/hero.mp4',
      desktopPosterUrl: '/uploads/banners/poster.webp',
      overlayEnabled: false,
      overlayHeading: 'Should Not Appear',
      isActive: true,
    };
    const singleVideoMarkup = renderToStaticMarkup(
      React.createElement(HeroBackgroundCarousel, {
        banners: [singleVideoBanner],
      })
    );
    assert.ok(singleVideoMarkup.includes('<video'), 'Single video slide renders native <video>');
    assert.ok(singleVideoMarkup.includes('loop=""') || singleVideoMarkup.includes('loop'), 'Single video loops seamlessly');
    assert.ok(singleVideoMarkup.includes('muted'), 'Video must remain muted');
    assert.ok(singleVideoMarkup.includes('playsInline') || singleVideoMarkup.includes('playsinline'), 'Video must preserve playsInline');
    assert.ok(!singleVideoMarkup.includes('controls=""') && !singleVideoMarkup.includes('controls='), 'Default video controls omitted');
    assert.ok(!singleVideoMarkup.includes('<button'), 'No playback/control buttons rendered inside single-slide hero banner');
    assert.ok(!singleVideoMarkup.includes('Should Not Appear'), 'Hidden overlay text must not render');
    assert.ok(!singleVideoMarkup.includes('Next promotional banner'), 'Arrows hidden when only 1 active banner exists');

    // 5a-ii. HeroSection places unobtrusive accessible pause/resume button strictly OUTSIDE the borderless <section>
    const heroSectionMarkup = renderToStaticMarkup(
      React.createElement(HeroSection, {
        banners: [singleVideoBanner],
      })
    );
    const sectionEndIdx = heroSectionMarkup.indexOf('</section>');
    const pauseBtnIdx = heroSectionMarkup.indexOf('Pause hero video playback');
    assert.ok(sectionEndIdx !== -1, 'HeroSection renders <section>');
    assert.ok(pauseBtnIdx > sectionEndIdx, 'Accessible pause/resume control sits outside hero <section>');
    assert.ok(!heroSectionMarkup.slice(0, sectionEndIdx).includes('<button'), 'No playback buttons inside hero <section>');
    assert.ok(!heroSectionMarkup.slice(0, sectionEndIdx).includes('border-slate-200'), 'Hero <section> has no decorative border classes');

    // 5b. Mixed multi-slide with overlay enabled: renders arrows, dots, overlay heading & sibling CTA link
    const mixedOverlayMarkup = renderToStaticMarkup(
      React.createElement(HeroBackgroundCarousel, {
        banners: [
          {
            id: 'vid-1',
            title: 'Christmas Video',
            mediaType: 'video',
            imageUrl: '/uploads/banners/xmas.webp',
            desktopVideoUrl: 'https://cdn.example.com/xmas.mp4',
            desktopPosterUrl: '/uploads/banners/xmas.webp',
            linkUrl: '/sale',
            overlayEnabled: true,
            overlaySubheading: 'Holiday Edition',
            overlayHeading: 'Christmas & New Year Sale',
            discountText: 'Curated Store Offers',
            ctaText: 'Shop Holiday Deals',
            ctaUrl: '/deals',
            textAlignment: 'left',
            textColor: '#ffffff',
            isActive: true,
          },
          {
            id: 'img-2',
            title: 'Fashion Image',
            mediaType: 'image',
            imageUrl: '/uploads/banners/fashion.webp',
            isActive: true,
          },
        ],
      })
    );
    assert.ok(mixedOverlayMarkup.includes('Christmas &amp; New Year Sale'));
    assert.ok(mixedOverlayMarkup.includes('Shop Holiday Deals'));
    assert.ok(mixedOverlayMarkup.includes('href="/deals"'));
    assert.ok(mixedOverlayMarkup.includes('href="/sale"'));
    assert.ok(mixedOverlayMarkup.includes('Next promotional banner'), 'Carousel arrows shown for multiple slides');
    assert.ok(mixedOverlayMarkup.includes('Go to banner 2 of 2'), 'Pagination dots shown for multiple slides');

    console.log('Hero video & image banner upgrade tests passed cleanly.');
  } finally {
    HeroBanner.find = origFind;
    HeroBanner.findById = origFindById;
    HeroBanner.updateMany = origUpdateMany;
    HeroBanner.create = origCreate;
    HeroBanner.findByIdAndDelete = origDelete;
    if (origBlobToken === undefined) {
      delete process.env.BLOB_READ_WRITE_TOKEN;
    } else {
      process.env.BLOB_READ_WRITE_TOKEN = origBlobToken;
    }
    for (const entry of originals) entry.module.exports = entry.exports;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
