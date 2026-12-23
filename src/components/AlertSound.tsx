"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellOff, BellRing, CheckCircle2 } from "lucide-react";

/** Petit carillon joué par le téléphone (aucun fichier son à télécharger). */
let ctx: AudioContext | null = null;
function audio() {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  return ctx;
}
export function playChime() {
  const a = audio();
  if (!a) return;
  if (a.state === "suspended") void a.resume();
  const now = a.currentTime;
  [880, 1318.5].forEach((f, i) => {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, now + i * 0.18);
    g.gain.exponentialRampToValueAtTime(0.35, now + i * 0.18 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.6);
    o.connect(g).connect(a.destination);
    o.start(now + i * 0.18);
    o.stop(now + i * 0.18 + 0.65);
  });
  navigator.vibrate?.([180, 80, 180]);
}

const LABELS: Record<string, string> = {
  inscriptions: "Nouvelle inscription",
  captures: "Nouvelle capture de paiement",
  messages: "Nouveau message",
  salon: "Nouvelle cliente au salon",
  visiteurs: "Nouveau visiteur",
  notifications: "Nouvelle notification",
};

/** Surveille l'activité tant que la page est ouverte : sonne et affiche un bandeau quand un compteur monte. */
export function AlertSound() {
  const last = useRef<Record<string, number> | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const unlock = () => { const a = audio(); if (a?.state === "suspended") void a.resume(); };
    window.addEventListener("pointerdown", unlock, { once: true });
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/alertes", { cache: "no-store" });
        const d = (await r.json()) as { items?: Record<string, number> };
        const items = d.items || {};
        if (last.current) {
          const up = Object.keys(items).filter((k) => (items[k] ?? 0) > (last.current![k] ?? 0));
          if (up.length && !stop) {
            if (localStorage.getItem("hf-sound") !== "off") playChime();
            setMsg(up.map((k) => LABELS[k] || "Nouvelle activité").join(" · "));
            setTimeout(() => setMsg(null), 7000);
            router.refresh();
          }
        }
        last.current = items;
      } catch { /* réseau faible : on réessaie au prochain tour */ }
    };
    void tick();
    const id = setInterval(tick, 20000);
    const onVis = () => { if (document.visibilityState === "visible") void tick(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { stop = true; clearInterval(id); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("pointerdown", unlock); };
  }, [router]);

  if (!msg) return null;
  return (
    <div role="status" className="fade-up fixed left-1/2 top-16 z-[90] flex w-[min(92vw,420px)] -translate-x-1/2 items-center gap-3 rounded-2xl bg-night px-4 py-3 text-sm text-white shadow-lift print:hidden">
      <BellRing className="h-5 w-5 shrink-0 text-brand-300" /> {msg}
    </div>
  );
}

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
}

/** Bloc « Notifications sonores » des paramètres : active les alertes même appli fermée. */
export function NotificationSettings() {
  const [state, setState] = useState<"idle" | "on" | "off" | "denied" | "unsupported" | "ios-install" | "busy">("idle");
  const [sound, setSound] = useState(true);

  useEffect(() => {
    setTimeout(() => setSound(localStorage.getItem("hf-sound") !== "off"), 0);
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setTimeout(() => setState(ios && !standalone ? "ios-install" : "unsupported"), 0);
      return;
    }
    if (Notification.permission === "denied") { setTimeout(() => setState("denied"), 0); return; }
    navigator.serviceWorker.register("/sw.js").then((reg) => reg.pushManager.getSubscription()).then((sub) => setState(sub ? "on" : "off")).catch(() => setState("off"));
  }, []);

  const enable = async () => {
    setState("busy");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const { publicKey } = (await (await fetch("/api/push")).json()) as { publicKey: string };
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) }));
      const r = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      setState(r.ok ? "on" : "off");
      playChime();
    } catch { setState("off"); }
  };
  const disable = async () => {
    setState("busy");
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint, remove: true }) }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    setState("off");
  };
  const toggleSound = () => { const next = !sound; setSound(next); localStorage.setItem("hf-sound", next ? "on" : "off"); if (next) playChime(); };

  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        {state === "on" ? (
          <>
            <span className="flex items-center gap-2 font-medium text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Notifications activées sur cet appareil</span>
            <button onClick={disable} className="btn btn-ghost btn-sm"><BellOff className="h-4 w-4" /> Désactiver</button>
          </>
        ) : state === "off" || state === "busy" || state === "idle" ? (
          <button onClick={enable} disabled={state === "busy"} className="btn btn-primary btn-sm"><Bell className="h-4 w-4" /> Activer les notifications sonores</button>
        ) : state === "denied" ? (
          <p className="rounded-xl bg-red-50 p-3 text-red-700">Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du téléphone (Chrome : ⋮ → Paramètres → Notifications), puis revenez ici.</p>
        ) : state === "ios-install" ? (
          <p className="rounded-xl bg-brand-50 p-3">Sur iPhone, installez d&apos;abord l&apos;appli sur l&apos;écran d&apos;accueil (bloc Application ci-dessous), ouvrez-la, puis revenez ici pour activer les notifications.</p>
        ) : (
          <p className="rounded-xl bg-brand-50 p-3">Ce navigateur ne gère pas les notifications. Utilisez Chrome sur Android, ou l&apos;appli installée sur iPhone.</p>
        )}
      </div>
      <label className="flex items-center gap-3">
        <input type="checkbox" checked={sound} onChange={toggleSound} className="h-5 w-5 accent-[var(--color-brand-500)]" />
        Jouer un son quand la page est ouverte et qu&apos;une nouveauté arrive
      </label>
      <button type="button" onClick={playChime} className="text-xs font-semibold text-brand-700 underline">Écouter le son</button>
    </div>
  );
}
