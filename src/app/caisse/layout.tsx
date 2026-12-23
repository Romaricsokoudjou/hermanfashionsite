import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { LogOut, UserCog } from "lucide-react";
import { requireCaisse } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { logoutAction } from "@/app/actions/auth";
import { Logo } from "@/components/Logo";
import { Toast } from "@/components/Toast";
import { AppInstall } from "@/components/AppInstall";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Caisse du salon", template: "%s · Caisse HERMAN FASHION" }, robots: { index: false } };

export default async function CaisseLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCaisse();
  const settings = await getSettings();
  return (
    <div className="min-h-screen bg-ivory">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-night px-4 py-3 text-white print:hidden">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <Logo light src={settings.logo_url} />
          <span className="ml-auto hidden text-xs text-white/60 sm:block">Caisse · {user.firstName}</span>
          {user.role === "admin" && <Link href="/admin/salon" className="rounded-full bg-white/10 px-3 py-2 text-xs font-semibold">Administration</Link>}
          <Link href="/caisse/compte" className="flex h-10 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-semibold" aria-label="Mon compte"><UserCog className="h-4 w-4" /> Compte</Link>
          <form action={logoutAction}>
            <button className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10" aria-label="Se déconnecter"><LogOut className="h-4 w-4" /></button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6 md:py-10">{children}</main>
      <Suspense><Toast /></Suspense>
      <AppInstall />
    </div>
  );
}
