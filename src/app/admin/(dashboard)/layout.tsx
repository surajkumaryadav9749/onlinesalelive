import React from 'react';
import { redirect } from 'next/navigation';
import { getAdminSession } from '@/lib/auth';
import { AdminSidebar } from '@/components/admin/AdminSidebar';

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSession();
  if (!session) {
    redirect('/admin/login');
  }

  return (
    <div className="h-dvh w-full overflow-hidden bg-slate-50 flex flex-col md:flex-row">
      {/* Responsive Fixed Sidebar & Mobile Drawer */}
      <AdminSidebar adminName={session.name} adminEmail={session.email} />

      {/* Main Content Area (scrolls independently without moving sidebar) */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-y-auto">
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
