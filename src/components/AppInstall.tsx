"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, Share, X } from "lucide-react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type Variant = "site" | "admin";

/* L'invitation du téléphone (Android/Chrome) n'arrive qu'une fois : on la garde pour la bannière ET le bouton des paramètres. */
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as InstallEvent; emit(); });
  window.addEventListener("appinstalled", () => { deferred = null; localStorage.setItem("hf-installed", "1"); emit(); });
}

const TEXT = {
  site: { title: "Installer l'appli Herman Fashion", sub: "Gratuit · ouvrez le site en un geste depuis votre écran d'accueil.", icon: "/app/icon-192.png", key: "hf-install-later" },
  admin: { title: "Installer l'appli Herman Fashion Admin", sub: "Votre administration en un geste, avec sa propre icône.", icon: "/app/admin-192.png", key: "hf-admin-install-later" },
};

function useInstall() {
  const [, force] = useState(0);
  const [env, setEnv] = useState({ standalone: false, ios: false, ready: false });
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const l = () => force((n) => n + 1);
    listeners.add(l);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    setTimeout(() => setEnv({ standalone, ios, ready: true }), 0);
    return () => { listeners.delete(l); };
  }, []);
  const install = async () => {
    if (!deferred) return false;
    const e = deferred;
    await e.prompt();
    const r = await e.userChoice.catch(() => null);
    deferred = null; emit();
    return r?.outcome === "accepted";
  };
  return { ...env, canPrompt: !!deferred, install };
}

/** Bannière affichée à l'ouverture du site (Android : bouton Installer ; iPhone : explication). */
export function AppInstall({ variant = "site" }: { variant?: Variant }) {
  const t = TEXT[variant];
  const { ready, standalone, ios, canPrompt, install } = useInstall();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    if (!ready || standalone) return;
    const later = Number(localStorage.getItem(t.key) || 0);
    if (Date.now() - later < 3 * 864e5) return;
    const timer = setTimeout(() => setHidden(false), ios ? 2500 : 0);
    return () => clearTimeout(timer);
  }, [ready, standalone, ios, t.key]);

  const later = () => { localStorage.setItem(t.key, String(Date.now())); setHidden(true); };
  if (hidden || standalone || (!canPrompt && !ios)) return null;

  return (
    <div role="dialog" aria-label={t.title} className={`fade-up fixed inset-x-3 ${variant === "admin" ? "bottom-4" : "bottom-[5.5rem]"} z-50 rounded-2xl border border-line bg-white p-4 shadow-lift md:inset-x-auto md:bottom-6 md:right-6 md:w-[380px] print:hidden`}>
      <button onClick={later} aria-label="Fermer" className="absolute right-2 top-2 rounded-full p-1.5 text-ink-soft hover:bg-brand-50"><X className="h-4 w-4" /></button>
      <div className="flex items-center gap-3 pr-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={t.icon} alt="" className="h-12 w-12 rounded-xl border border-line" />
        <div>
          <p className="font-semibold">{t.title}</p>
          <p className="text-xs text-ink-soft">{t.sub}</p>
        </div>
      </div>
      {canPrompt ? (
        <div className="mt-3 flex gap-2">
          <button onClick={async () => { await install(); setHidden(true); }} className="btn btn-primary btn-sm flex-1"><Download className="h-4 w-4" /> Télécharger l&apos;appli</button>
          <button onClick={later} className="btn btn-ghost btn-sm">Plus tard</button>
        </div>
      ) : (
        <IosSteps />
      )}
      <p className="mt-2 text-[0.7rem] text-ink-soft">Vous la retrouvez aussi dans {variant === "admin" ? "Mon compte" : "Mon espace → Mon profil"}.</p>
    </div>
  );
}

function IosSteps() {
  return (
    <p className="mt-3 rounded-xl bg-brand-50 p-3 text-xs text-ink">
      Dans Safari, touchez <Share className="inline h-3.5 w-3.5 align-[-2px]" /> <strong>Partager</strong>, puis <strong>Sur l&apos;écran d&apos;accueil</strong>, puis <strong>Ajouter</strong>.
    </p>
  );
}

/** Bloc « Application » pour les paramètres (Mon profil, Mon compte). */
export function InstallAppCard({ variant = "site" }: { variant?: Variant }) {
  const t = TEXT[variant];
  const { ready, standalone, ios, canPrompt, install } = useInstall();
  const [done, setDone] = useState(false);
  if (!ready) return null;
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={t.icon} alt="" className="h-16 w-16 rounded-2xl border border-line" />
      <div className="flex-1 space-y-2">
        <p className="font-semibold">{t.title.replace("Installer l'appli ", "Appli ")}</p>
        {standalone || done ? (
          <p className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" /> L&apos;appli est installée sur cet appareil.</p>
        ) : canPrompt ? (
          <button onClick={async () => setDone(await install())} className="btn btn-primary btn-sm"><Download className="h-4 w-4" /> Télécharger l&apos;appli</button>
        ) : ios ? (
          <IosSteps />
        ) : (
          <p className="rounded-xl bg-brand-50 p-3 text-xs text-ink">
            Sur Android, ouvrez ce site dans <strong>Chrome</strong>, touchez le menu <strong>⋮</strong> en haut à droite, puis <strong>Installer l&apos;application</strong> (ou <strong>Ajouter à l&apos;écran d&apos;accueil</strong>).
          </p>
        )}
      </div>
    </div>
  );
}
