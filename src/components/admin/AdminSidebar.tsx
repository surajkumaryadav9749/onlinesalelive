'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Package,
  Layers,
  Flame,
  BookOpen,
  Award,
  Newspaper,
  GitCompare,
  LogOut,
  ExternalLink,
  Image as ImageIcon,
  Menu,
  X,
} from 'lucide-react';
import { Logo } from '@/components/layout/Logo';

interface AdminSidebarProps {
  adminName?: string;
  adminEmail?: string;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  adminName = 'Admin',
  adminEmail = 'admin@onlinesalelive.in',
}) => {
  const pathname = usePathname();
  const router = useRouter();
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const mobileOpen = openForPath === pathname;

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenForPath(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/admin/login');
      router.refresh();
    } catch {
      router.push('/admin/login');
    }
  };

  const navItems = [
    { name: 'Dashboard', href: '/admin', icon: LayoutDashboard, exact: true },
    { name: 'Hero Banners', href: '/admin/hero-banners', icon: ImageIcon },
    { name: 'Products', href: '/admin/products', icon: Package },
    { name: 'Categories', href: '/admin/categories', icon: Layers },
    { name: 'Deals', href: '/admin/deals', icon: Flame },
    { name: 'Guides', href: '/admin/guides', icon: BookOpen },
    { name: 'Reviews', href: '/admin/reviews', icon: Award },
    { name: 'Blog / Articles', href: '/admin/blog', icon: Newspaper },
    { name: 'Comparisons', href: '/admin/comparisons', icon: GitCompare },
  ];

  const renderSidebarContent = (isMobileDrawer: boolean) => (
    <>
      {/* Brand Header (pinned) */}
      <div className="h-16 px-6 flex items-center justify-between border-b border-slate-800 shrink-0">
        <Logo size="sm" theme="dark" subtitle="Admin CMS" href="/admin" />
        {isMobileDrawer && (
          <button
            type="button"
            onClick={() => setOpenForPath(null)}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close admin navigation"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Navigation Links (scrolls independently if items exceed viewport height) */}
      <nav className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={() => isMobileDrawer && setOpenForPath(null)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Icon size={16} className={isActive ? 'text-white' : 'text-slate-400'} />
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* Footer Info & Actions (pinned) */}
      <div className="p-4 border-t border-slate-800 space-y-3 shrink-0">
        {/* Admin identity */}
        <div className="px-2 py-1.5 bg-slate-950/60 rounded-xl border border-slate-800/80">
          <div className="text-xs font-bold text-slate-200 truncate">{adminName}</div>
          <div className="text-[11px] text-slate-500 truncate">{adminEmail}</div>
        </div>

        {/* Actions */}
        <div className="space-y-1">
          <Link
            href="/"
            target="_blank"
            className="flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <span>View Public Website</span>
            <ExternalLink size={13} />
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile Top Bar with Drawer Toggle */}
      <div className="md:hidden h-14 px-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0 z-30">
        <Logo size="sm" theme="dark" subtitle="Admin CMS" href="/admin" />
        <button
          type="button"
          onClick={() => setOpenForPath(pathname)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
          aria-label="Open admin navigation"
          aria-expanded={mobileOpen}
        >
          <Menu size={16} />
          <span>Menu</span>
        </button>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setOpenForPath(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-dvh bg-slate-900 border-r border-slate-800 flex flex-col overflow-hidden shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Desktop Fixed-Height Sidebar */}
      <aside className="hidden md:flex w-64 h-full bg-slate-900 border-r border-slate-800 flex-col shrink-0 overflow-hidden">
        {renderSidebarContent(false)}
      </aside>
    </>
  );
};
