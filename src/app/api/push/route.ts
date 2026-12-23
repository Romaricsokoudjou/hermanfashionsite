import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { vapidKeys } from "@/lib/push";

export const dynamic = "force-dynamic";

/** Clé publique pour activer les notifications. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Connexion requise" }, { status: 401 });
  const { publicKey } = await vapidKeys(await getDb());
  return Response.json({ publicKey });
}

/** Enregistre (ou retire) l'abonnement de cet appareil. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Connexion requise" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { endpoint?: string; keys?: { p256dh?: string; auth?: string }; remove?: boolean } | null;
  const endpoint = String(body?.endpoint || "");
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000) return Response.json({ error: "Abonnement invalide" }, { status: 400 });
  const db = await getDb();
  if (body?.remove) {
    await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, user.id)));
    return Response.json({ ok: true });
  }
  const p256dh = String(body?.keys?.p256dh || "").slice(0, 200);
  const auth = String(body?.keys?.auth || "").slice(0, 100);
  if (!p256dh || !auth) return Response.json({ error: "Abonnement invalide" }, { status: 400 });
  const ua = (request.headers.get("user-agent") || "").slice(0, 300);
  await db
    .insert(pushSubscriptions)
    .values({ userId: user.id, endpoint, p256dh, auth, userAgent: ua })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { userId: user.id, p256dh, auth, userAgent: ua } });
  return Response.json({ ok: true });
}
