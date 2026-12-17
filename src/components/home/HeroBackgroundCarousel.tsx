'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Pause, Play, ArrowRight } from 'lucide-react';
import { HeroBanner } from '@/types';

interface HeroBackgroundCarouselProps {
  banners: HeroBanner[];
}

export const HeroBackgroundCarousel: React.FC<HeroBackgroundCarouselProps> = ({ banners }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHoverPaused, setIsHoverPaused] = useState(false);
  const [isManuallyPaused, setIsManuallyPaused] = useState(false);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});
  const [videoErrors, setVideoErrors] = useState<Record<string, boolean>>({});
  const [videoReady, setVideoReady] = useState<Record<string, boolean>>({});
  const [hasInteracted, setHasInteracted] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  // Track viewport width for mobile vs desktop media selection and reduced-motion preference
  useEffect(() => {
    const mqDesktop = window.matchMedia('(min-width: 768px)');
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const updateViewport = () => setIsDesktopViewport(mqDesktop.matches);
    const updateMotion = () => setPrefersReducedMotion(mqMotion.matches);

    updateViewport();
    updateMotion();

    mqDesktop.addEventListener('change', updateViewport);
    mqMotion.addEventListener('change', updateMotion);
    return () => {
      mqDesktop.removeEventListener('change', updateViewport);
      mqMotion.removeEventListener('change', updateMotion);
    };
  }, []);

  // Keep valid slides (image slides without image error; video slides with video URL or poster fallback)
  const validBanners = (banners || []).filter((b, idx) => {
    if (!b) return false;
    const key = b._id || b.id || `banner-${idx}`;
    const isVideo = b.mediaType === 'video';
    if (isVideo) {
      const hasVideoSrc = Boolean(b.desktopVideoUrl || b.mobileVideoUrl);
      const hasPosterSrc = Boolean(b.desktopPosterUrl || b.mobilePosterUrl || b.imageUrl);
      if (videoErrors[key]) {
        return hasPosterSrc && !imageErrors[key];
      }
      return hasVideoSrc || (hasPosterSrc && !imageErrors[key]);
    }
    return Boolean(b.imageUrl) && !imageErrors[key];
  });

  const bannerCount = validBanners.length;
  const safeIndex = bannerCount > 0 ? Math.min(currentIndex, bannerCount - 1) : 0;

  const nextSlide = useCallback(() => {
    if (bannerCount <= 1) return;
    setHasInteracted(true);
    setCurrentIndex((prev) => (prev + 1) % bannerCount);
  }, [bannerCount]);

  const prevSlide = useCallback(() => {
    if (bannerCount <= 1) return;
    setHasInteracted(true);
    setCurrentIndex((prev) => (prev - 1 + bannerCount) % bannerCount);
  }, [bannerCount]);

  const goToSlide = (idx: number) => {
    if (idx >= 0 && idx < bannerCount) {
      setHasInteracted(true);
      setCurrentIndex(idx);
    }
  };

  const activeBanner = validBanners[safeIndex] || validBanners[0];
  const activeKey = activeBanner ? activeBanner._id || activeBanner.id || `banner-${safeIndex}` : '';
  const activeIsVideo = Boolean(
    activeBanner?.mediaType === 'video' &&
      !videoErrors[activeKey] &&
      !prefersReducedMotion &&
      (activeBanner.desktopVideoUrl || activeBanner.mobileVideoUrl)
  );

  // Sync video playback: only active video plays (unless paused or reduced-motion); pause all others
  useEffect(() => {
    Object.entries(videoRefs.current).forEach(([key, videoEl]) => {
      if (!videoEl) return;
      if (key === activeKey && activeIsVideo && !isManuallyPaused && !prefersReducedMotion) {
        if (hasInteracted) {
          try {
            videoEl.currentTime = 0;
          } catch {
            // Ignore seek failure if metadata is not yet loaded
          }
        }
        const playPromise = videoEl.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            // Browser blocked autoplay; poster remains visible until user presses Play
          });
        }
      } else {
        videoEl.pause();
      }
    });
  }, [activeKey, activeIsVideo, isManuallyPaused, prefersReducedMotion, hasInteracted, isDesktopViewport]);

  // Slide advancement timing:
  // - Image slides use 6.5s interval
  // - Video slides rely on onEnded, guarded by configurable maxVideoDurationSeconds fallback
  useEffect(() => {
    if (bannerCount <= 1 || isManuallyPaused || prefersReducedMotion) return;

    if (activeIsVideo) {
      const maxSeconds = activeBanner?.maxVideoDurationSeconds ?? 30;
      const fallbackMs = Math.min(120, Math.max(5, maxSeconds)) * 1000 + 250;
      const timer = setTimeout(() => {
        nextSlide();
      }, fallbackMs);
      return () => clearTimeout(timer);
    }

    if (isHoverPaused) return;
    const timer = setInterval(() => {
      nextSlide();
    }, 6500);
    return () => clearInterval(timer);
  }, [bannerCount, activeIsVideo, activeBanner?.maxVideoDurationSeconds, isHoverPaused, isManuallyPaused, prefersReducedMotion, nextSlide, safeIndex]);

  // Pause image auto-advance on desktop hover
  useEffect(() => {
    const parent = containerRef.current?.parentElement;
    if (!parent) return;

    const handleMouseEnter = () => setIsHoverPaused(true);
    const handleMouseLeave = () => setIsHoverPaused(false);

    parent.addEventListener('mouseenter', handleMouseEnter);
    parent.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      parent.removeEventListener('mouseenter', handleMouseEnter);
      parent.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length > 0) {
      setTouchStartX(e.touches[0].clientX);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null || e.changedTouches.length === 0) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX;
    if (deltaX > 45) prevSlide();
    else if (deltaX < -45) nextSlide();
    setTouchStartX(null);
  };

  const toggleManualPlayPause = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const nextPaused = !isManuallyPaused;
    setIsManuallyPaused(nextPaused);

    const activeVideo = videoRefs.current[activeKey];
    if (activeVideo && activeIsVideo) {
      if (nextPaused) {
        activeVideo.pause();
      } else {
        const playPromise = activeVideo.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {});
        }
      }
    }
  };

  // Zero-banner fallback
  if (bannerCount === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-linear-to-r from-orange-500/10 via-amber-500/10 to-red-500/10 border-b border-slate-200">
        <div className="text-center p-6 space-y-2">
          <p className="text-sm sm:text-base font-bold text-slate-800">
            India&apos;s Smart Shopping &amp; Live Deals Engine
          </p>
          <p className="text-xs text-slate-500">
            Explore curated deals and product comparisons across Indian online retailers
          </p>
        </div>
      </div>
    );
  }

  const hasBackgroundLink = Boolean(activeBanner?.linkUrl && activeBanner.linkUrl.trim() !== '');
  const showPlayPauseControl = activeIsVideo || bannerCount > 1;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden select-none bg-slate-900"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      aria-label="Promotional hero banner carousel"
    >
      {/* Background Banner Slides */}
      {validBanners.map((banner, index) => {
        const isActive = index === safeIndex;
        const bannerKey = banner._id || banner.id || `banner-${index}`;
        const isVideoBanner = banner.mediaType === 'video';
        const showVideoElement =
          isVideoBanner &&
          !videoErrors[bannerKey] &&
          !prefersReducedMotion &&
          Boolean(banner.desktopVideoUrl || banner.mobileVideoUrl);

        // Poster / Image URLs
        const desktopImgSrc =
          (isVideoBanner ? banner.desktopPosterUrl || banner.imageUrl : banner.imageUrl) || '';
        const mobileImgSrc =
          (isVideoBanner
            ? banner.mobilePosterUrl || banner.mobileImageUrl || desktopImgSrc
            : banner.mobileImageUrl || desktopImgSrc) || '';
        const hasSeparateMobileImg = Boolean(mobileImgSrc && mobileImgSrc !== desktopImgSrc);

        // Resolve single video source matching active viewport so both aren't downloaded unnecessarily
        const resolvedVideoSrc =
          isDesktopViewport === null
            ? undefined
            : isDesktopViewport
            ? banner.desktopVideoUrl || banner.mobileVideoUrl || undefined
            : banner.mobileVideoUrl || banner.desktopVideoUrl || undefined;

        const isVideoLoaded = Boolean(videoReady[bannerKey]);

        // Overlay settings
        const overlayHasContent = Boolean(
          banner.overlayEnabled &&
            (banner.overlaySubheading ||
              banner.overlayHeading ||
              banner.discountText ||
              banner.overlayDescription ||
              banner.ctaText)
        );
        const align = banner.textAlignment || 'left';
        const alignmentWrapperClass =
          align === 'center'
            ? 'items-center text-center'
            : align === 'right'
            ? 'items-end text-right'
            : 'items-start text-left';
        const overlayColor = banner.textColor || '#ffffff';
        const ctaHref = banner.ctaUrl?.trim() || banner.linkUrl?.trim() || '';

        if (!hasInteracted && !isActive) {
          return null;
        }

        return (
          <div
            key={bannerKey}
            className={`absolute inset-0 w-full h-full overflow-hidden ${
              isActive ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
            } ${hasInteracted && !prefersReducedMotion ? 'transition-opacity duration-700 ease-in-out' : ''}`}
            aria-hidden={!isActive}
          >
            {/* Poster / Static Image Layer (always rendered beneath video to eliminate flicker/black frames) */}
            {desktopImgSrc && (
              hasSeparateMobileImg ? (
                <>
                  <div className="relative w-full h-full md:hidden">
                    <Image
                      src={mobileImgSrc}
                      alt={banner.title || 'OnlineSaleLive Featured Offer'}
                      fill
                      priority={index === 0}
                      sizes="100vw"
                      className="hero-banner-image select-none"
                      onError={() => setImageErrors((prev) => ({ ...prev, [bannerKey]: true }))}
                    />
                  </div>
                  <div className="relative w-full h-full hidden md:block">
                    <Image
                      src={desktopImgSrc}
                      alt={banner.title || 'OnlineSaleLive Featured Offer'}
                      fill
                      priority={index === 0}
                      sizes="100vw"
                      className="hero-banner-image select-none"
                      onError={() => setImageErrors((prev) => ({ ...prev, [bannerKey]: true }))}
                    />
                  </div>
                </>
              ) : (
                <Image
                  src={desktopImgSrc}
                  alt={banner.title || 'OnlineSaleLive Featured Offer'}
                  fill
                  priority={index === 0}
                  sizes="100vw"
                  className="hero-banner-image select-none"
                  onError={() => setImageErrors((prev) => ({ ...prev, [bannerKey]: true }))}
                />
              )
            )}

            {/* Native HTML5 Video Layer (only active slide attaches src & autoplays) */}
            {showVideoElement && (
              <video
                ref={(el) => {
                  videoRefs.current[bannerKey] = el;
                }}
                src={isActive ? resolvedVideoSrc : undefined}
                poster={
                  (isDesktopViewport === false ? mobileImgSrc : desktopImgSrc) || undefined
                }
                autoPlay={isActive && !isManuallyPaused}
                muted
                playsInline
                loop={bannerCount === 1}
                preload={isActive ? 'auto' : 'none'}
                controls={false}
                disablePictureInPicture
                onCanPlay={() =>
                  setVideoReady((prev) => (prev[bannerKey] ? prev : { ...prev, [bannerKey]: true }))
                }
                onLoadedData={() =>
                  setVideoReady((prev) => (prev[bannerKey] ? prev : { ...prev, [bannerKey]: true }))
                }
                onEnded={() => {
                  if (isActive && bannerCount > 1 && !isManuallyPaused) {
                    nextSlide();
                  }
                }}
                onError={() => {
                  setVideoErrors((prev) => ({ ...prev, [bannerKey]: true }));
                }}
                className={`absolute inset-0 w-full h-full hero-banner-video transition-opacity duration-500 ${
                  isVideoLoaded || !desktopImgSrc ? 'opacity-100' : 'opacity-0'
                }`}
                aria-label={banner.title || 'Promotional hero video'}
              />
            )}

            {/* Optional Editorial Text & CTA Overlay (strictly omitted when overlayEnabled is false) */}
            {overlayHasContent && (
              <>
                <div
                  className={`absolute inset-0 pointer-events-none z-[25] ${
                    align === 'center'
                      ? 'bg-slate-950/45'
                      : align === 'right'
                      ? 'bg-linear-to-l from-slate-950/75 via-slate-950/35 to-transparent'
                      : 'bg-linear-to-r from-slate-950/75 via-slate-950/35 to-transparent'
                  }`}
                />
                <div className="relative z-[25] max-w-7xl mx-auto h-full px-5 sm:px-10 flex flex-col justify-center pointer-events-none">
                  <div className={`flex flex-col max-w-xl gap-1.5 sm:gap-2.5 ${alignmentWrapperClass} ${align === 'center' ? 'mx-auto' : align === 'right' ? 'ml-auto' : ''}`}>
                    {banner.overlaySubheading && (
                      <p
                        className="text-[11px] sm:text-xs font-bold uppercase tracking-widest opacity-90 drop-shadow-xs"
                        style={{ color: overlayColor }}
                      >
                        {banner.overlaySubheading}
                      </p>
                    )}

                    {banner.overlayHeading && (
                      <h2
                        className="text-lg sm:text-3xl md:text-4xl font-black tracking-tight leading-tight drop-shadow-sm"
                        style={{ color: overlayColor }}
                      >
                        {banner.overlayHeading}
                      </h2>
                    )}

                    {banner.discountText && (
                      <span className="inline-flex items-center w-fit bg-orange-600/95 text-white text-[11px] sm:text-xs font-extrabold px-2.5 py-1 rounded-full shadow-sm">
                        {banner.discountText}
                      </span>
                    )}

                    {banner.overlayDescription && (
                      <p
                        className="text-xs sm:text-sm md:text-base opacity-90 line-clamp-2 max-w-lg drop-shadow-xs"
                        style={{ color: overlayColor }}
                      >
                        {banner.overlayDescription}
                      </p>
                    )}

                    {banner.ctaText && ctaHref && (
                      <div className="pt-1 sm:pt-2 pointer-events-auto">
                        <Link
                          href={ctaHref}
                          className="inline-flex items-center gap-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-bold px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl shadow-lg transition-colors"
                        >
                          <span>{banner.ctaText}</span>
                          <ArrowRight size={15} />
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        );
      })}

      {/* Background Clickable Destination Link Layer (kept strictly sibling to CTA & controls) */}
      {hasBackgroundLink && (
        <Link
          href={activeBanner.linkUrl!}
          className="absolute inset-0 z-20 cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-500/50"
          aria-label={`View offer: ${activeBanner.title}`}
        />
      )}

      {/* Minimal Accessible Pause / Play Toggle */}
      {showPlayPauseControl && (
        <button
          type="button"
          onClick={toggleManualPlayPause}
          className="absolute bottom-3 right-3 z-30 w-8 h-8 rounded-full bg-slate-900/65 hover:bg-slate-900/90 text-white flex items-center justify-center backdrop-blur-xs transition-all cursor-pointer shadow-sm"
          aria-label={isManuallyPaused ? 'Play promotional hero' : 'Pause promotional hero'}
          aria-pressed={isManuallyPaused}
          title={isManuallyPaused ? 'Play' : 'Pause'}
        >
          {isManuallyPaused ? <Play size={14} className="ml-0.5 fill-white" /> : <Pause size={14} />}
        </button>
      )}

      {/* Carousel Navigation Arrows (hidden if only 1 active banner) */}
      {bannerCount > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              prevSlide();
            }}
            className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-900/60 hover:bg-slate-900/90 text-white flex items-center justify-center backdrop-blur-xs transition-all cursor-pointer shadow-md hidden sm:flex"
            aria-label="Previous promotional banner"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              nextSlide();
            }}
            className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-900/60 hover:bg-slate-900/90 text-white flex items-center justify-center backdrop-blur-xs transition-all cursor-pointer shadow-md hidden sm:flex"
            aria-label="Next promotional banner"
          >
            <ChevronRight size={20} />
          </button>
        </>
      )}

      {/* Slide Indicators (hidden if only 1 active banner) */}
      {bannerCount > 1 && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/60 backdrop-blur-xs">
          {validBanners.map((b, idx) => {
            const isSelected = idx === safeIndex;
            return (
              <button
                key={b._id || b.id || `dot-${idx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToSlide(idx);
                }}
                className={`transition-all duration-300 cursor-pointer ${
                  isSelected
                    ? 'w-6 h-1.5 rounded-full bg-orange-500 shadow-xs'
                    : 'w-1.5 h-1.5 rounded-full bg-white/70 hover:bg-white'
                }`}
                aria-label={`Go to banner ${idx + 1} of ${bannerCount}: ${b.title}`}
                aria-current={isSelected ? 'true' : undefined}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
