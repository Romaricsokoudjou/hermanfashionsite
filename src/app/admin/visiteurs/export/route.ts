import { and, desc, eq, gte, ilike, lt, or, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { centres, visitors } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { csvResponse } from "@/lib/csv";
import { resolvePeriod } from "@/lib/period";
import { FOLLOW_UPS, VISIT_ORIGINS, VISIT_REASONS, VISIT_SOURCES } from "@/lib/visitors";
import { dateFr } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await requireAdmin();
  const sp = new URL(request.url).searchParams;
  const period = resolvePeriod(sp.get("p") || "semaine");
  const q = (sp.get("q") || "").trim().slice(0, 80);
  const r = sp.get("r") || "";
  const conds: SQL[] = [];
  if (period.from) conds.push(gte(visitors.visitedAt, period.from));
  if (period.to) conds.push(lt(visitors.visitedAt, period.to));
  if (r && r in VISIT_REASONS) conds.push(eq(visitors.reason, r));
  if (q) conds.push(or(ilike(visitors.fullName, `%${q}%`), ilike(visitors.phone, `%${q}%`))!);
  const db = await getDb();
  const [rows, allCentres] = await Promise.all([
    db.select().from(visitors).where(conds.length ? and(...conds) : undefined).orderBy(desc(visitors.visitedAt)),
    db.select().from(centres),
  ]);
  const centreName = new Map(allCentres.map((c) => [c.id, c.name]));
  return csvResponse(`visiteurs-herman-fashion-${period.key}.csv`, [
    ["Date", "Nom", "Téléphone", "E-mail", "Motif", "Formation", "Centre", "Connu par", "Origine", "Suivi", "Note"],
    ...rows.map((v) => [
      dateFr(v.visitedAt, true),
      v.fullName,
      v.phone,
      v.email,
      VISIT_REASONS[v.reason] || v.reason,
      v.formationInterest,
      v.centreId ? centreName.get(v.centreId) || "" : "",
      VISIT_SOURCES[v.source] || v.source,
      VISIT_ORIGINS[v.origin] || v.origin,
      FOLLOW_UPS[v.followUp] || v.followUp,
      v.note,
    ]),
  ]);
}
