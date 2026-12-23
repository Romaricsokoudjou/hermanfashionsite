import { and, eq, gte, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { resolvePeriod } from "@/lib/period";

export const dynamic = "force-dynamic";

/** Compteurs légers lus toutes les 20 s par la page ouverte : s'ils montent, l'appareil sonne. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ total: 0 }, { headers: { "Cache-Control": "no-store" } });
  const db = await getDb();
  const count = async (q: Promise<{ c: number }[]>) => (await q)[0]?.c ?? 0;
  const c = sql<number>`count(*)::int`;
  if (user.role === "admin") {
    const today = resolvePeriod("jour").from!;
    const [inscriptions, captures, messages, salon, visiteurs] = await Promise.all([
      count(db.select({ c }).from(s.enrollments).where(eq(s.enrollments.status, "en_attente"))),
      count(db.select({ c }).from(s.paymentProofs).where(eq(s.paymentProofs.status, "en_attente"))),
      count(db.select({ c }).from(s.conversations).where(eq(s.conversations.unreadForAdmin, true))),
      count(db.select({ c }).from(s.salonVisits).where(gte(s.salonVisits.createdAt, today))),
      count(db.select({ c }).from(s.visitors).where(gte(s.visitors.createdAt, today))),
    ]);
    const items = { inscriptions, captures, messages, salon, visiteurs };
    return Response.json({ total: inscriptions + captures + messages + salon + visiteurs, items }, { headers: { "Cache-Control": "no-store" } });
  }
  const unread = await count(db.select({ c }).from(s.notifications).where(and(eq(s.notifications.userId, user.id), isNull(s.notifications.readAt))));
  return Response.json({ total: unread, items: { notifications: unread } }, { headers: { "Cache-Control": "no-store" } });
}
