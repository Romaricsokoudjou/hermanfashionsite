import { and, desc, eq, gte, ilike, lt, or, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { salonVisits } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { csvResponse } from "@/lib/csv";
import { resolvePeriod } from "@/lib/period";
import { PAY_METHODS } from "@/lib/salon";
import { dateFr } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await requireAdmin();
  const sp = new URL(request.url).searchParams;
  const period = resolvePeriod(sp.get("p") || "jour");
  const q = (sp.get("q") || "").trim().slice(0, 80);
  const c = Number(sp.get("c") || 0);
  const conds: SQL[] = [];
  if (period.from) conds.push(gte(salonVisits.visitedAt, period.from));
  if (period.to) conds.push(lt(salonVisits.visitedAt, period.to));
  if (c) conds.push(eq(salonVisits.recordedById, c));
  if (q) conds.push(or(ilike(salonVisits.clientName, `%${q}%`), ilike(salonVisits.phone, `%${q}%`), ilike(salonVisits.serviceName, `%${q}%`))!);
  const db = await getDb();
  const rows = await db.select().from(salonVisits).where(conds.length ? and(...conds) : undefined).orderBy(desc(salonVisits.visitedAt));
  return csvResponse(`salon-herman-fashion-${period.key}.csv`, [
    ["Date", "Cliente", "Téléphone", "Prestation", "Détails", "Montant (FCFA)", "Paiement", "Caissière"],
    ...rows.map((v) => [dateFr(v.visitedAt, true), v.clientName, v.phone, v.serviceName, v.details, v.amount, PAY_METHODS[v.method] || v.method, v.recordedByName]),
  ]);
}
