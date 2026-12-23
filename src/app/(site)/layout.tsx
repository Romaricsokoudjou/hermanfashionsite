import { Suspense } from "react";
import type { Metadata } from "next";
import { siteImage } from "@/lib/site-images";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getCentres, getFormations, getSettings } from "@/lib/data";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { AppTabBar } from "@/components/AppTabBar";
import { AppInstall } from "@/components/AppInstall";
import { AlertSound } from "@/components/AlertSound";
import { RevealObserver } from "@/components/Reveal";
import { Toast } from "@/components/Toast";

export const dynamic = "force-dynamic";

/** Image de partage réglable dans Administration → Images du site. */
export async function generateMetadata(): Promise<Metadata> {
  const share = siteImage(await getSettings(), "share");
  return { openGraph: { type: "website", locale: "fr_FR", siteName: "HERMAN FASHION", images: [{ url: share.src, alt: share.alt }] } };
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [user, formations, settings, centres] = await Promise.all([getCurrentUser(), getFormations(), getSettings(), getCentres()]);
  let unread = 0;
  if (user) {
    const db = await getDb();
    const [r] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
    unread = r?.c ?? 0;
  }
  const nav = formations.map((f) => ({ slug: f.slug, title: f.title, tagline: f.tagline, image: f.image }));
  return (
    <>
      <SiteHeader user={user ? { firstName: user.firstName, role: user.role } : null} formations={nav} unread={unread} logo={settings.logo_url} />
      <main className="flex-1">{children}</main>
      <SiteFooter settings={settings} formations={nav} centres={centres} />
      <AppTabBar
        signedIn={!!user}
        accountHref={user ? (user.role === "admin" ? "/admin" : user.role === "caissiere" ? "/caisse" : "/espace") : "/connexion"}
        enrollHref={user ? "/espace/inscriptions/nouvelle" : "/inscription"}
      />
      <WhatsAppButton number={settings.whatsapp} logo={settings.logo_url} />
      <AppInstall />
      {user && <AlertSound />}
      <RevealObserver />
      <Suspense>
        <Toast />
      </Suspense>
    </>
  );
}
