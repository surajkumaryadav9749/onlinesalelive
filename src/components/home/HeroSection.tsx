'use client';

import React, { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { HeroBanner } from '@/types';
import { HeroBackgroundCarousel } from './HeroBackgroundCarousel';

interface HeroSectionProps {
  banners: HeroBanner[];
}

/**
 * Renders the borderless homepage hero banner section with an unobtrusive,
 * accessible pause/resume control placed strictly outside the banner canvas.
 */
export const HeroSection: React.FC<HeroSectionProps> = ({ banners }) => {
  const [isPaused, setIsPaused] = useState(false);

  const hasVideoSlide = (banners || []).some(
    (b) => b?.mediaType === 'video' && Boolean(b.desktopVideoUrl || b.mobileVideoUrl)
  );
  const showExternalPlaybackControl = (banners?.length || 0) > 1 || hasVideoSlide;

  return (
    <>
      <section
        className="relative w-full overflow-hidden hero-section-container flex items-center justify-center p-0 m-0 border-0 outline-none bg-slate-900"
        aria-label="Promotional Offers and Banners"
      >
        <h1 className="sr-only">
          Find the Best Deals, Sales &amp; Discounts in India — OnlineSaleLive
        </h1>
        <HeroBackgroundCarousel banners={banners} isPaused={isPaused} />
      </section>

      {showExternalPlaybackControl && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-1.5 flex justify-end">
          <button
            type="button"
            onClick={() => setIsPaused((prev) => !prev)}
            aria-pressed={isPaused}
            aria-label={
              isPaused
                ? hasVideoSlide
                  ? 'Resume hero video playback'
                  : 'Resume hero banner rotation'
                : hasVideoSlide
                ? 'Pause hero video playback'
                : 'Pause hero banner rotation'
            }
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-800 px-2 py-0.5 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            {isPaused ? <Play size={11} className="fill-current" /> : <Pause size={11} />}
            <span>
              {isPaused
                ? hasVideoSlide
                  ? 'Resume video'
                  : 'Resume banner'
                : hasVideoSlide
                ? 'Pause video'
                : 'Pause banner'}
            </span>
          </button>
        </div>
      )}
    </>
  );
};
