import { and, asc, desc, eq, gte } from "drizzle-orm";
import { Trash2 } from "lucide-react";
import { getDb } from "@/db";
import { salonServices, salonVisits } from "@/db/schema";
import { requireCaisse } from "@/lib/auth";
import { fcfa } from "@/lib/format";
import { resolvePeriod } from "@/lib/period";
import { PAY_METHODS } from "@/lib/salon";
import { addSalonVisitAction, deleteSalonVisitAction } from "@/app/actions/salon";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Caisse du salon" };

const time = (d: Date) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Douala" });

export default async function Caisse() {
  const user = await requireCaisse();
  const db = await getDb();
  const today = resolvePeriod("jour").from!;
  const [services, mine] = await Promise.all([
    db.select().from(salonServices).where(eq(salonServices.active, true)).orderBy(asc(salonServices.sortOrder), asc(salonServices.id)),
    db.select().from(salonVisits).where(and(eq(salonVisits.recordedById, user.id), gte(salonVisits.createdAt, today))).orderBy(desc(salonVisits.createdAt)),
  ]);
  const total = mine.reduce((a, v) => a + v.amount, 0);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">Bonjour {user.firstName}</p>
        <h1 className="mt-1 font-display text-4xl">Caisse du salon</h1>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-night p-4 text-white"><p className="text-xs text-white/60">Clientes aujourd&apos;hui</p><p className="mt-1 font-display text-4xl">{mine.length}</p></div>
        <div className="rounded-2xl bg-gradient-to-br from-brand-400 to-brand-700 p-4 text-white"><p className="text-xs text-white/80">Encaissé aujourd&apos;hui</p><p className="mt-1 font-display text-3xl">{fcfa(total)}</p></div>
      </div>

      <form action={addSalonVisitAction} className="card space-y-4 p-5 md:p-7">
        <h2 className="font-display text-2xl">Nouvelle cliente</h2>
        <div>
          <label className="field-label" htmlFor="clientName">Nom de la cliente</label>
          <input id="clientName" name="clientName" required minLength={2} autoComplete="off" className="field" placeholder="Ex. Aïcha Ngo" />
        </div>
        <div>
          <span className="field-label">Prestation</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {services.map((sv, i) => (
              <label key={sv.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-white px-3 py-3 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 has-[:checked]:font-semibold">
                <input type="radio" name="serviceId" value={sv.id} defaultChecked={i === 0} required className="accent-[var(--color-brand-500)]" />
                <span>{sv.name}{sv.defaultPrice > 0 && <span className="block text-[0.7rem] font-normal text-ink-soft">{fcfa(sv.defaultPrice)}</span>}</span>
              </label>
            ))}
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="details">Besoin / détails <span className="font-normal text-ink-mute">(facultatif)</span></label>
          <input id="details" name="details" className="field" placeholder="Ex. tresses collées + soin" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="amount">Montant versé (FCFA)</label>
            <input id="amount" name="amount" required inputMode="numeric" pattern="[0-9 ]*" className="field text-lg font-semibold" placeholder="5000" />
          </div>
          <div>
            <label className="field-label" htmlFor="method">Moyen de paiement</label>
            <select id="method" name="method" className="field" defaultValue="especes">
              {Object.entries(PAY_METHODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="phone">Téléphone <span className="font-normal text-ink-mute">(facultatif)</span></label>
          <input id="phone" name="phone" type="tel" inputMode="tel" className="field" />
        </div>
        <SubmitButton className="btn-primary w-full" pendingText="Enregistrement…">Enregistrer la cliente</SubmitButton>
      </form>

      <div className="card p-5 md:p-7">
        <h2 className="font-display text-2xl">Mes clientes du jour</h2>
        {mine.length === 0 ? (
          <p className="mt-3 text-sm text-ink-mute">Aucune cliente enregistrée aujourd&apos;hui.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {mine.map((v) => (
              <li key={v.id} className="flex items-center gap-3 py-3">
                <span className="w-12 shrink-0 text-xs text-ink-mute">{time(v.createdAt)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{v.clientName}</p>
                  <p className="truncate text-xs text-ink-soft">{v.serviceName}{v.details ? ` · ${v.details}` : ""} · {PAY_METHODS[v.method] || v.method}</p>
                </div>
                <span className="font-semibold">{fcfa(v.amount)}</span>
                <form action={deleteSalonVisitAction}>
                  <input type="hidden" name="id" value={v.id} />
                  <SubmitButton className="btn-ghost btn-sm !h-8 !w-8 !p-0" confirm={`Supprimer le passage de ${v.clientName} ?`} ariaLabel="Supprimer"><Trash2 className="h-4 w-4" /></SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
