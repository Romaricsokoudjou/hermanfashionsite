import { requireAdmin } from "@/lib/auth";
import { resolvePeriod } from "@/lib/period";
import { computeRecap } from "@/lib/stats";

export const dynamic = "force-dynamic";

/** Récapitulatif chiffré au format JSON, à joindre à une IA ou à archiver. */
export async function GET(request: Request) {
  await requireAdmin();
  const sp = new URL(request.url).searchParams;
  const period = resolvePeriod(sp.get("p") || undefined, sp.get("m") || undefined);
  const recap = await computeRecap(period);
  return new Response(JSON.stringify(recap, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="recapitulatif-herman-fashion-${period.key.replace(":", "-")}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
