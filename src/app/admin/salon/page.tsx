import Link from "next/link";
import { and, asc, desc, eq, gte, ilike, lt, or, type SQL } from "drizzle-orm";
import { Download, Store, Trash2 } from "lucide-react";
import { getDb } from "@/db";
import { salonServices, salonVisits, users } from "@/db/schema";
import { PERIODS, resolvePeriod } from "@/lib/period";
import { PAY_METHODS } from "@/lib/salon";
import { dateFr, fcfa } from "@/lib/format";
import { createCashierAction, deleteSalonVisitAction, saveSalonServiceAction, updateCashierAction } from "@/app/actions/salon";
import { AdminHeader, Input, Kpi, Panel } from "@/components/admin-ui";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Salon" };

export default async function AdminSalon({ searchParams }: { searchParams: Promise<{ p?: string; q?: string; c?: string }> }) {
  const sp = await searchParams;
  const period = resolvePeriod(sp.p || "jour");
  const q = (sp.q || "").trim().slice(0, 80);
  const db = await getDb();
  const conds: SQL[] = [];
  if (period.from) conds.push(gte(salonVisits.visitedAt, period.from));
  if (period.to) conds.push(lt(salonVisits.visitedAt, period.to));
  if (sp.c) conds.push(eq(salonVisits.recordedById, Number(sp.c) || 0));
  if (q) conds.push(or(ilike(salonVisits.clientName, `%${q}%`), ilike(salonVisits.phone, `%${q}%`), ilike(salonVisits.serviceName, `%${q}%`))!);
  const [rows, services, cashiers] = await Promise.all([
    db.select().from(salonVisits).where(conds.length ? and(...conds) : undefined).orderBy(desc(salonVisits.visitedAt)).limit(1000),
    db.select().from(salonServices).orderBy(asc(salonServices.sortOrder), asc(salonServices.id)),
    db.select().from(users).where(eq(users.role, "caissiere")).orderBy(asc(users.firstName)),
  ]);
  const total = rows.reduce((a, v) => a + v.amount, 0);
  const group = (key: (v: (typeof rows)[number]) => string) => {
    const m = new Map<string, { n: number; sum: number }>();
    for (const v of rows) { const k = key(v); const e = m.get(k) || { n: 0, sum: 0 }; e.n++; e.sum += v.amount; m.set(k, e); }
    return [...m.entries()].sort((a, b) => b[1].sum - a[1].sum);
  };
  const byService = group((v) => v.serviceName);
  const byMethod = group((v) => PAY_METHODS[v.method] || v.method);
  const byCashier = group((v) => v.recordedByName || "—");
  const qs = new URLSearchParams({ p: period.key, ...(q ? { q } : {}), ...(sp.c ? { c: sp.c } : {}) }).toString();
  const backUrl = `/admin/salon?${qs}`;
  const when = (d: Date) => d.toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Douala" });

  return (
    <div>
      <AdminHeader title="Salon" text="Les clientes du salon (coiffure, tresses, soins, manucure, pédicure…) notées par la caissière, et l'argent encaissé.">
        <Link href="/caisse" className="btn btn-dark btn-sm"><Store className="h-4 w-4" /> Ouvrir la caisse</Link>
        <a href={`/admin/salon/export?${qs}`} className="btn btn-ghost btn-sm"><Download className="h-4 w-4" /> Exporter (Excel)</a>
      </AdminHeader>

      <form className="mb-6 flex flex-wrap items-end gap-3" method="get">
        <div>
          <label className="field-label" htmlFor="p">Période</label>
          <select id="p" name="p" defaultValue={period.key} className="field !min-h-[2.75rem] !py-2 text-sm">
            {Object.entries(PERIODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="c">Caissière</label>
          <select id="c" name="c" defaultValue={sp.c || ""} className="field !min-h-[2.75rem] !py-2 text-sm">
            <option value="">Toutes</option>
            {cashiers.map((u) => <option key={u.id} value={u.id}>{u.firstName} {u.lastName}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="q">Cliente ou prestation</label>
          <input id="q" name="q" defaultValue={q} className="field !min-h-[2.75rem] !py-2 text-sm" />
        </div>
        <button className="btn btn-dark btn-sm" type="submit">Filtrer</button>
      </form>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={`Clientes · ${period.label}`} value={String(rows.length)} tone="brand" hint={rows.length >= 1000 ? "1 000 dernières affichées" : undefined} />
        <Kpi label="Argent encaissé" value={fcfa(total)} tone="dark" />
        <Kpi label="Panier moyen" value={rows.length ? fcfa(total / rows.length) : "—"} />
        <Kpi label="Prestation n° 1" value={byService[0]?.[0] || "—"} hint={byService[0] ? `${byService[0][1].n} clientes` : undefined} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel title={`Passages (${rows.length})`}>
          {rows.length === 0 ? (
            <p className="text-sm text-ink-mute">Aucune cliente sur cette période.</p>
          ) : (
            <ul className="divide-y divide-line">
              {rows.map((v) => (
                <li key={v.id} className="flex items-center gap-3 py-3 text-sm">
                  <span className="w-20 shrink-0 text-xs text-ink-mute">{when(v.visitedAt)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{v.clientName}{v.phone && <span className="font-normal text-ink-soft"> · {v.phone}</span>}</p>
                    <p className="truncate text-xs text-ink-soft">{v.serviceName}{v.details ? ` · ${v.details}` : ""} · {PAY_METHODS[v.method] || v.method} · par {v.recordedByName || "—"}</p>
                  </div>
                  <span className="font-semibold">{fcfa(v.amount)}</span>
                  <form action={deleteSalonVisitAction}>
                    <input type="hidden" name="id" value={v.id} />
                    <input type="hidden" name="_back" value={backUrl} />
                    <SubmitButton className="btn-ghost btn-sm !h-8 !w-8 !p-0" confirm={`Supprimer le passage de ${v.clientName} ?`} ariaLabel="Supprimer"><Trash2 className="h-4 w-4" /></SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-6">
          {[["Par prestation", byService], ["Par moyen de paiement", byMethod], ["Par caissière", byCashier]].map(([title, list]) => (
            <Panel key={title as string} title={title as string}>
              {(list as typeof byService).length === 0 ? <p className="text-sm text-ink-mute">—</p> : (
                <ul className="space-y-2 text-sm">
                  {(list as typeof byService).map(([k, e]) => (
                    <li key={k} className="flex justify-between gap-3"><span>{k} <span className="text-ink-mute">({e.n})</span></span><strong>{fcfa(e.sum)}</strong></li>
                  ))}
                </ul>
              )}
            </Panel>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Panel title="Équipe de la caisse">
          <div id="equipe" />
          {cashiers.length === 0 ? <p className="text-sm text-ink-mute">Aucune caissière pour l&apos;instant.</p> : (
            <ul className="mb-6 divide-y divide-line">
              {cashiers.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{u.firstName} {u.lastName} {!u.active && <span className="ml-1 rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700">suspendue</span>}</p>
                    <p className="text-xs text-ink-soft">{u.email} · {u.phone}</p>
                  </div>
                  {(["toggle", "reset", "remove"] as const).map((op) => (
                    <form key={op} action={updateCashierAction}>
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="_op" value={op} />
                      <SubmitButton className="btn-ghost btn-sm !h-8 !px-3 text-xs" confirm={op === "remove" ? `Retirer l'accès caisse de ${u.firstName} ?` : op === "reset" ? `Créer un nouveau mot de passe provisoire pour ${u.firstName} ?` : undefined}>
                        {op === "toggle" ? (u.active ? "Suspendre" : "Rétablir") : op === "reset" ? "Nouveau mot de passe" : "Retirer"}
                      </SubmitButton>
                    </form>
                  ))}
                </li>
              ))}
            </ul>
          )}
          <form action={createCashierAction} className="space-y-4 rounded-2xl bg-ivory p-4">
            <p className="font-semibold">Créer un compte caissière</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Prénom" name="firstName" required />
              <Input label="Nom" name="lastName" required />
              <Input label="Téléphone" name="phone" type="tel" />
              <Input label="E-mail (identifiant)" name="email" type="email" required />
            </div>
            <p className="text-xs text-ink-soft">Un mot de passe provisoire s&apos;affiche après la création. Elle se connecte sur la page Connexion et arrive directement sur la caisse.</p>
            <SubmitButton className="btn-primary btn-sm" pendingText="Création…">Créer le compte</SubmitButton>
          </form>
        </Panel>

        <Panel title="Prestations proposées dans la caisse">
          <div id="prestations" />
          <ul className="mb-6 divide-y divide-line">
            {services.map((sv) => (
              <li key={sv.id} className="py-3">
                <form action={saveSalonServiceAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={sv.id} />
                  <input name="name" defaultValue={sv.name} aria-label="Nom" className={`field !min-h-[2.5rem] flex-1 !py-1.5 text-sm ${sv.active ? "" : "opacity-50"}`} />
                  <input name="defaultPrice" defaultValue={sv.defaultPrice || ""} placeholder="Prix indicatif" aria-label="Prix indicatif" inputMode="numeric" className="field !min-h-[2.5rem] w-32 !py-1.5 text-sm" />
                  <input name="sortOrder" defaultValue={sv.sortOrder} aria-label="Ordre" inputMode="numeric" className="field !min-h-[2.5rem] w-16 !py-1.5 text-sm" />
                  <SubmitButton className="btn-ghost btn-sm !h-10 text-xs">Enregistrer</SubmitButton>
                  <SubmitButton className="btn-ghost btn-sm !h-10 text-xs" name="_op" value="toggle">{sv.active ? "Masquer" : "Afficher"}</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
          <form action={saveSalonServiceAction} className="flex flex-wrap items-end gap-2 rounded-2xl bg-ivory p-4">
            <Input label="Nouvelle prestation" name="name" required className="flex-1" />
            <Input label="Prix indicatif (FCFA)" name="defaultPrice" />
            <SubmitButton className="btn-primary btn-sm">Ajouter</SubmitButton>
          </form>
        </Panel>
      </div>
      <p className="mt-6 text-xs text-ink-mute">Mis à jour le {dateFr(new Date(), true)}.</p>
    </div>
  );
}
