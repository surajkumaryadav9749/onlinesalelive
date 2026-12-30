'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { TopAffiliateNotice } from '@/components/ui/TopAffiliateNotice';

interface SiteShellProps {
  children: React.ReactNode;
}

/**
 * Renders the public storefront chrome (Navbar, top AffiliateNotice, Footer)
 * outside admin routes so `/admin/*` operates as an unobstructed full-viewport
 * CMS shell without overlapping headers or nested scrollbars.
 */
export function SiteShell({ children }: SiteShellProps) {
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith('/admin');

  if (isAdminRoute) {
    return <>{children}</>;
  }

  return (
    <>
      <Navbar />
      <main className="flex-1 w-full">
        <TopAffiliateNotice />
        {children}
      </main>
      <Footer />
    </>
  );
}
