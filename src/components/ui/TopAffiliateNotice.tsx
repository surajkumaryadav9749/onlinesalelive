'use client';

import { usePathname } from 'next/navigation';
import { AffiliateNotice } from './AffiliateNotice';

/**
 * Renders the top layout AffiliateNotice bar on non-homepage routes.
 * On the homepage (`/`), the disclosure is rendered below the hero section so
 * the hero banner appears directly beneath the navbar with no extra gap.
 */
export function TopAffiliateNotice() {
  const pathname = usePathname();
  if (pathname === '/') {
    return null;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-3">
      <AffiliateNotice />
    </div>
  );
}
