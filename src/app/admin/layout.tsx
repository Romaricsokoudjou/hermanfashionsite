import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { conversations, enrollments, paymentProofs } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { AdminNav } from "@/components/AdminNav";
import { Toast } from "@/components/Toast";
import { AppInstall } from "@/components/AppInstall";
import { AlertSound } from "@/components/AlertSound";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "Administration", template: "%s · Administration HERMAN FASHION" },
  robots: { index: false },
  manifest: "/manifest-admin.webmanifest",
  applicationName: "Herman Fashion Admin",
  appleWebApp: { capable: true, title: "HF Admin", statusBarStyle: "black-translucent" },
  icons: { icon: [{ url: "/app/admin-192.png", sizes: "192x192" }], apple: "/app/admin-apple-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: "#14100e" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const db = await getDb();
  const settings = await getSettings();
  const [[p], [m], [pr]] = await Promise.all([
    db.select({ c: sql<number>`count(*)::int` }).from(enrollments).where(eq(enrollments.status, "en_attente")),
    db.select({ c: sql<number>`count(*)::int` }).from(conversations).where(eq(conversations.unreadForAdmin, true)),
    db.select({ c: sql<number>`count(*)::int` }).from(paymentProofs).where(eq(paymentProofs.status, "en_attente")),
  ]);
  return (
    <div className="min-h-screen bg-ivory">
      <div className="print:hidden">
        <AdminNav counts={{ pending: p.c + pr.c, messages: m.c }} name={`${admin.firstName} ${admin.lastName}`} logo={settings.logo_url} />
      </div>
      <main className="px-4 py-8 md:px-8 lg:ml-72 lg:px-12 lg:py-10 print:m-0 print:p-0">{children}</main>
      <Suspense><Toast /></Suspense>
      <AppInstall variant="admin" />
      <AlertSound />
    </div>
  );
}
