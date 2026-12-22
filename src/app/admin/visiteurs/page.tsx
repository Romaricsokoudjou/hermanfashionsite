import Link from "next/link";
import { and, desc, eq, gte, ilike, lt, or, type SQL } from "drizzle-orm";
import { Download, Printer } from "lucide-react";
import { getDb } from "@/db";
import { centres, visitors } from "@/db/schema";
import { getFormations } from "@/lib/data";
import { PERIODS, resolvePeriod, todayDouala } from "@/lib/period";
import { FOLLOW_UPS, VISIT_ORIGINS, VISIT_REASONS, VISIT_SOURCES } from "@/lib/visitors";
import { dateFr } from "@/lib/format";
import { addVisitorAction, updateVisitorAction } from "@/app/actions/admin";
import { AdminHeader, Input, Kpi, Panel } from "@/components/admin-ui";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Registre des visiteurs" };

export default async function AdminVisiteurs({ searchParams }: { searchParams: Promise<{ p?: string; q?: string; r?: string }> }) {
  const sp = await searchParams;
  const period = resolvePeriod(sp.p || "semaine");
  const q = (sp.q || "").trim().slice(0, 80);
  const db = await getDb();
  const conds: SQL[] = [];
  if (period.from) conds.push(gte(visitors.visitedAt, period.from));
  if (period.to) conds.push(lt(visitors.visitedAt, period.to));
  if (sp.r && sp.r in VISIT_REASONS) conds.push(eq(visitors.reason, sp.r));
  if (q) conds.push(or(ilike(visitors.fullName, `%${q}%`), ilike(visitors.phone, `%${q}%`))!);
  const [rows, allCentres, formations] = await Promise.all([
    db.select().from(visitors).where(conds.length ? and(...conds) : undefined).orderBy(desc(visitors.visitedAt)).limit(300),
    db.select().from(centres),
    getFormations(),
  ]);
  const centreName = new Map(allCentres.map((c) => [c.id, c.name]));
  const count = (pred: (v: (typeof rows)[number]) => boolean) => rows.filter(pred).length;
  const byReason = Object.entries(VISIT_REASONS).map(([k, l]) => [l, count((v) => v.reason === k)] as const).filter(([, n]) => n > 0);
  const bySource = Object.entries(VISIT_SOURCES).map(([k, l]) => [l, count((v) => v.source === k)] as const).filter(([, n]) => n > 0);
  const qs = new URLSearchParams({ p: period.key, ...(q ? { q } : {}), ...(sp.r ? { r: sp.r } : {}) }).toString();
  const backUrl = `/admin/visiteurs?${qs}`;
  const today = todayDouala();

  return (
    <div>
      <AdminHeader title="Registre des visiteurs" text="Toutes les personnes entrées dans l'établissement : celles qui scannent le QR code à l'accueil et celles que vous saisissez vous-même.">
        <Link href="/admin/visiteurs/affiche" className="btn btn-dark btn-sm"><Printer className="h-4 w-4" /> Affiche QR code</Link>
        <a href={`/admin/visiteurs/export?${qs}`} className="btn btn-ghost btn-sm"><Download className="h-4 w-4" /> Exporter (Excel)</a>
      </AdminHeader>

      <form className="mb-6 flex flex-wrap items-end gap-3" method="get">
        <div>
          <label className="field-label" htmlFor="p">Période</label>
          <select id="p" name="p" defaultValue={period.key} className="field !min-h-[2.75rem] !py-2 text-sm">
            {Object.entries(PERIODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="r">Motif</label>
          <select id="r" name="r" defaultValue={sp.r || ""} className="field !min-h-[2.75rem] !py-2 text-sm">
            <option value="">Tous</option>
            {Object.entries(VISIT_REASONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="q">Nom ou téléphone</label>
          <input id="q" name="q" defaultValue={q} className="field !min-h-[2.75rem] !py-2 text-sm" />
        </div>
        <button className="btn btn-dark btn-sm" type="submit">Filtrer</button>
      </form>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={`Visiteurs · ${period.label}`} value={String(rows.length)} tone="brand" hint={rows.length >= 300 ? "300 derniers affichés" : undefined} />
        <Kpi label="Venus pour s'inscrire" value={String(count((v) => v.reason === "inscription"))} />
        <Kpi label="Devenus inscrits" value={String(count((v) => v.followUp === "inscrit"))} hint="selon votre suivi" />
        <Kpi label="À rappeler" value={String(count((v) => v.followUp === "nouveau" && v.reason !== "paiement"))} tone="dark" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel title={`Visites (${rows.length})`}>
          {rows.length === 0 ? (
            <p className="text-sm text-ink-mute">Aucune visite sur cette période.</p>
          ) : (
            <ul className="divide-y divide-line">
              {rows.map((v) => (
                <li key={v.id} className="py-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-ink">{v.fullName}</p>
                      <p className="text-xs text-ink-mute">
                        {dateFr(v.visitedAt, true)} · {VISIT_ORIGINS[v.origin] || v.origin}
                        {v.centreId && centreName.get(v.centreId) ? ` · ${centreName.get(v.centreId)}` : ""}
                      </p>
                      <p className="mt-1 text-sm text-ink-soft">
                        {VISIT_REASONS[v.reason] || v.reason}
                        {v.formationInterest && ` · ${v.formationInterest}`}
                        {v.source && ` · connu par : ${VISIT_SOURCES[v.source] || v.source}`}
                      </p>
                      <p className="mt-1 text-sm">
                        {v.phone && <a className="font-medium text-brand-700" href={`tel:${v.phone.replace(/\s/g, "")}`}>{v.phone}</a>}
                        {v.email && <span className="text-ink-mute"> · {v.email}</span>}
                      </p>
                    </div>
                  </div>
                  <form action={updateVisitorAction} className="mt-3 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={v.id} />
                    <input type="hidden" name="_back" value={backUrl} />
                    <select name="followUp" defaultValue={v.followUp} aria-label="Suivi" className="field !min-h-[2.4rem] !w-auto !py-1 text-sm">
                      {Object.entries(FOLLOW_UPS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                    <input name="note" defaultValue={v.note} placeholder="Note de suivi" aria-label="Note de suivi" className="field !min-h-[2.4rem] min-w-[10rem] flex-1 !py-1 text-sm" />
                    <SubmitButton className="btn-dark btn-sm !h-10">OK</SubmitButton>
                    <SubmitButton className="btn-ghost btn-sm !h-10 text-red-600" name="op" value="delete" confirm="Supprimer cette visite du registre ?">Suppr.</SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel title="Enregistrer une visite à l'accueil">
            <form action={addVisitorAction} className="space-y-4">
              <input type="hidden" name="_back" value={backUrl} />
              <Input label="Nom et prénom" name="fullName" required />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Téléphone" name="phone" type="tel" />
                <Input label="Date de la visite" name="visitedAt" type="date" defaultValue={today} />
              </div>
              <div>
                <label className="field-label" htmlFor="reason-add">Motif</label>
                <select id="reason-add" name="reason" className="field !min-h-[2.75rem] !py-2 text-sm">
                  {Object.entries(VISIT_REASONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="field-label" htmlFor="formation-add">Formation</label>
                  <select id="formation-add" name="formationInterest" className="field !min-h-[2.75rem] !py-2 text-sm">
                    <option value="">—</option>
                    {formations.map((f) => <option key={f.id} value={f.title}>{f.title}</option>)}
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor="centre-add">Centre</label>
                  <select id="centre-add" name="centreId" className="field !min-h-[2.75rem] !py-2 text-sm">
                    <option value="">—</option>
                    {allCentres.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="field-label" htmlFor="source-add">Connu par</label>
                <select id="source-add" name="source" className="field !min-h-[2.75rem] !py-2 text-sm">
                  <option value="">—</option>
                  {Object.entries(VISIT_SOURCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
              <SubmitButton pendingText="Enregistrement…">Enregistrer la visite</SubmitButton>
            </form>
          </Panel>

          {(byReason.length > 0 || bySource.length > 0) && (
            <Panel title="Répartition">
              {[["Motifs", byReason], ["Comment ils nous ont connus", bySource]].map(([title, list]) =>
                (list as (readonly [string, number])[]).length ? (
                  <div key={title as string} className="mb-5 last:mb-0">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-mute">{title as string}</p>
                    <ul className="space-y-2 text-sm">
                      {(list as (readonly [string, number])[]).map(([l, n]) => (
                        <li key={l}>
                          <div className="flex justify-between"><span>{l}</span><span className="font-semibold">{n}</span></div>
                          <div className="mt-1 h-1.5 rounded-full bg-sand"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.round((n / rows.length) * 100)}%` }} /></div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null,
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
