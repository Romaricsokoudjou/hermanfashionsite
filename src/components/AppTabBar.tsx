"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { BookOpen, Home, MessageCircle, PenLine, UserRound } from "lucide-react";

/** Barre de boutons façon appli, en bas de l'écran sur téléphone uniquement. */
export function AppTabBar({ accountHref, enrollHref, signedIn }: { accountHref: string; enrollHref: string; signedIn: boolean }) {
  const p = usePathname();
  const items = [
    { href: "/", label: "Accueil", icon: Home, active: p === "/" },
    { href: "/formations", label: "Formations", icon: BookOpen, active: p.startsWith("/formations") || p.startsWith("/tarifs") },
    { href: enrollHref, label: "S'inscrire", icon: PenLine, active: p.startsWith("/inscription") || p.startsWith("/espace/inscriptions/nouvelle"), main: true },
    { href: "/contact", label: "Contact", icon: MessageCircle, active: p.startsWith("/contact") },
    { href: accountHref, label: signedIn ? "Mon espace" : "Connexion", icon: UserRound, active: p.startsWith("/espace") || p.startsWith("/connexion") || p.startsWith("/caisse") },
  ];
  return (
    <>
      <div className="h-[4.5rem] md:hidden" aria-hidden />
      <nav aria-label="Navigation de l'appli" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {items.map((it) => (
            <Link key={it.label} href={it.href} className={clsx("flex flex-col items-center gap-0.5 px-1 py-2 text-[0.68rem] font-medium", it.active ? "text-brand-700" : "text-ink-soft")}>
              {it.main ? (
                <span className="-mt-5 flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-glow ring-4 ring-white"><it.icon className="h-5 w-5" /></span>
              ) : (
                <it.icon className={clsx("h-5 w-5", it.active && "stroke-[2.4]")} />
              )}
              {it.label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
