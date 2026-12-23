import "server-only";
import { eq, inArray } from "drizzle-orm";
import { after } from "next/server";
import webpush from "web-push";
import { getDb, type DB } from "@/db";
import * as s from "@/db/schema";
import { siteUrl } from "./site-url";

/**
 * Notifications sonores sur téléphone et ordinateur (Web Push).
 * Les clés sont créées automatiquement une seule fois et gardées en base (jamais affichées),
 * sauf si VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY sont fournies dans l'hébergeur.
 */
export async function vapidKeys(db: DB) {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  const rows = await db.select().from(s.appSecrets).where(inArray(s.appSecrets.key, ["vapid_public", "vapid_private"]));
  const pub = rows.find((r) => r.key === "vapid_public")?.value;
  const priv = rows.find((r) => r.key === "vapid_private")?.value;
  if (pub && priv) return { publicKey: pub, privateKey: priv };
  const k = webpush.generateVAPIDKeys();
  await db.insert(s.appSecrets).values([{ key: "vapid_public", value: k.publicKey }, { key: "vapid_private", value: k.privateKey }]).onConflictDoNothing();
  const again = await db.select().from(s.appSecrets).where(inArray(s.appSecrets.key, ["vapid_public", "vapid_private"]));
  return { publicKey: again.find((r) => r.key === "vapid_public")!.value, privateKey: again.find((r) => r.key === "vapid_private")!.value };
}

export type PushPayload = { title: string; body?: string; url?: string; tag?: string };

async function sendTo(db: DB, userIds: number[], payload: PushPayload, subject: string) {
  if (!userIds.length) return;
  const subs = await db.select().from(s.pushSubscriptions).where(inArray(s.pushSubscriptions.userId, userIds));
  if (!subs.length) return;
  const keys = await vapidKeys(db);
  webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
  const body = JSON.stringify({ title: payload.title, body: payload.body || "", url: payload.url || "/", tag: payload.tag || "herman-fashion" });
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, body, { TTL: 3600, urgency: "high" });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.delete(s.pushSubscriptions).where(eq(s.pushSubscriptions.id, sub.id));
      }
    }),
  );
}

async function subjectUrl() {
  try {
    const u = await siteUrl();
    return u.startsWith("https://") ? u : "https://hermanfashion.cm";
  } catch {
    return "https://hermanfashion.cm";
  }
}

/** Envoie sans ralentir la page (après la réponse). */
function later(job: () => Promise<void>) {
  try {
    after(job);
  } catch {
    void job().catch(() => {});
  }
}

export async function pushUsers(userIds: number[], payload: PushPayload) {
  const subject = await subjectUrl();
  later(async () => sendTo(await getDb(), userIds, payload, subject));
}

/** Prévient tous les administrateurs actifs. */
export async function pushAdmins(payload: PushPayload) {
  const subject = await subjectUrl();
  later(async () => {
    const db = await getDb();
    const admins = await db.select({ id: s.users.id, active: s.users.active }).from(s.users).where(eq(s.users.role, "admin"));
    await sendTo(db, admins.filter((a) => a.active).map((a) => a.id), payload, subject);
  });
}
