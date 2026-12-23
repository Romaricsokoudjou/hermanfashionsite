import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { ArrowLeft, Camera, CheckCircle2, Circle, Clock, PartyPopper, Ticket, XCircle } from "lucide-react";
import { submitPaymentProofAction } from "@/app/actions/learner";
import { SubmitButton } from "@/components/SubmitButton";
import { getDb } from "@/db";
import { centres, enrollments, paymentProofs, payments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { schedule } from "@/lib/enrollments";
import { StatusBadge } from "@/components/StatusBadge";
import { Progress } from "@/components/EnrollmentCard";
import { dateFr, fcfa, PAYMENT_METHODS } from "@/lib/format";

export const metadata = { title: "Mon inscription" };

export default async function InscriptionDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nouveau?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { nouveau } = await searchParams;
  const db = await getDb();
  // Chaque utilisateur n'accède qu'à ses propres dossiers
  const [e] = await db.select().from(enrollments).where(and(eq(enrollments.id, Number(id)), eq(enrollments.userId, user.id))).limit(1);
  if (!e) notFound();
  const [pays, s, centre, proofs] = await Promise.all([
    db.select().from(payments).where(eq(payments.enrollmentId, e.id)).orderBy(desc(payments.receivedAt)),
    getSettings(),
    e.centreId ? db.select().from(centres).where(eq(centres.id, e.centreId)).then((r) => r[0]) : Promise.resolve(undefined),
    db.select().from(paymentProofs).where(eq(paymentProofs.enrollmentId, e.id)).orderBy(desc(paymentProofs.createdAt)),
  ]);
  const remaining = Math.max(0, e.totalDue - e.amountPaid);
  const steps = [
    { label: "Demande soumise", done: true },
    { label: "Premier paiement enregistré", done: e.amountPaid > 0 },
    { label: "Formation entièrement réglée", done: e.amountPaid >= e.totalDue },
    { label: "Inscription validée par la direction", done: e.validated },
  ];

  return (
    <div className="space-y-6">
      <Link href="/espace/inscriptions" className="inline-flex items-center gap-2 text-sm text-ink-soft hover:text-brand-700"><ArrowLeft className="h-4 w-4" /> Mes inscriptions</Link>

      {nouveau && (
        <div className="fade-up flex gap-4 rounded-[1.5rem] border border-emerald-200 bg-emerald-50 p-6">
          <PartyPopper className="h-6 w-6 shrink-0 text-emerald-700" />
          <div>
            <p className="font-semibold text-emerald-900">Votre demande d&apos;inscription est enregistrée !</p>
            <p className="mt-1 text-sm text-emerald-800">Présentez-vous à la direction dans l&apos;un de nos centres avec votre référence <strong>{e.reference}</strong> pour régler en espèces, ou payez par Orange Money / MTN Mobile Money et envoyez la capture ci-dessous.</p>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line p-6 md:p-8">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-brand-700"><Ticket className="h-4 w-4" /> {e.reference}</p>
            <h1 className="mt-2 font-display text-4xl">{e.formationTitle}</h1>
            <p className="text-ink-soft">{e.planLabel}{e.diploma ? ` · Diplôme indiqué : ${e.diploma}` : ""} · demandée le {dateFr(e.createdAt)}</p>
            {!e.durationConfirmed && <p className="mt-2 text-xs text-amber-700">Durée en attente de confirmation par la direction.</p>}
          </div>
          <StatusBadge status={e.status} className="text-sm" />
        </div>
        <div className="grid gap-8 p-6 md:grid-cols-2 md:p-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-ink-mute">Suivi du dossier</p>
            <ol className="mt-4 space-y-3">
              {steps.map((st) => (
                <li key={st.label} className="flex items-center gap-3 text-sm">
                  {st.done ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <Circle className="h-5 w-5 text-line" />}
                  <span className={st.done ? "font-medium" : "text-ink-mute"}>{st.label}</span>
                </li>
              ))}
            </ol>
            {centre && <p className="mt-6 text-sm text-ink-soft">Centre souhaité : <strong>{centre.name}</strong></p>}
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-ink-mute">Situation financière</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-ink-soft">Total à régler</dt><dd className="font-semibold">{fcfa(e.totalDue)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-soft">Montant réglé</dt><dd className="font-semibold text-emerald-700">{fcfa(e.amountPaid)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-soft">Reste à régler</dt><dd className="font-semibold text-brand-700">{fcfa(remaining)}</dd></div>
            </dl>
            <div className="mt-4"><Progress paid={e.amountPaid} total={e.totalDue} /></div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-6">
          <h2 className="font-display text-2xl">Échéancier indicatif</h2>
          <p className="mt-1 text-xs text-ink-mute">{e.paymentMode === "unique" ? "Paiement en une fois" : "Paiement en tranches"}</p>
          <ul className="mt-4 divide-y divide-line text-sm">
            {schedule(e).map((r) => (
              <li key={r.label} className="flex items-center justify-between py-3">
                <span className="flex items-center gap-2">
                  {e.amountPaid >= r.cumul ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4 text-line" />}
                  {r.label}
                </span>
                <span className="font-semibold">{fcfa(r.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-6">
          <h2 className="font-display text-2xl">Paiements confirmés</h2>
          {pays.length === 0 ? (
            <p className="mt-4 text-sm text-ink-soft">Aucun paiement enregistré pour l&apos;instant. {s.payment_instructions}</p>
          ) : (
            <ul className="mt-4 divide-y divide-line text-sm">
              {pays.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-3">
                  <span>
                    <span className="block font-medium">{p.label || "Paiement"}</span>
                    <span className="text-xs text-ink-mute">{dateFr(p.receivedAt)} · {PAYMENT_METHODS[p.method] || p.method}</span>
                  </span>
                  <span className="font-semibold text-emerald-700">{fcfa(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 rounded-xl bg-ivory p-3 text-xs text-ink-mute">Seuls les paiements confirmés par l&apos;administration apparaissent ici.</p>
        </div>
      </div>
      <Link href={`/contact`} className="inline-block text-sm font-semibold text-brand-700">Une question sur ce dossier ? Écrire à la direction →</Link>
      {!e.cancelled && remaining > 0 && (
        <div id="capture" className="card p-6 md:p-8">
          <h2 className="flex items-center gap-2 font-display text-2xl"><Camera className="h-5 w-5 text-brand-600" /> Payer à distance et envoyer la capture</h2>
          {(s.orange_money_number || s.mtn_momo_number) ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {s.orange_money_number && <div className="rounded-2xl border border-line bg-white p-4"><p className="text-xs font-bold uppercase tracking-wider text-[#ff7900]">Orange Money</p><p className="mt-1 font-display text-2xl">{s.orange_money_number}</p>{s.momo_account_name && <p className="text-xs text-ink-soft">au nom de {s.momo_account_name}</p>}</div>}
              {s.mtn_momo_number && <div className="rounded-2xl border border-line bg-white p-4"><p className="text-xs font-bold uppercase tracking-wider text-[#c99a00]">MTN Mobile Money</p><p className="mt-1 font-display text-2xl">{s.mtn_momo_number}</p>{s.momo_account_name && <p className="text-xs text-ink-soft">au nom de {s.momo_account_name}</p>}</div>}
            </div>
          ) : (
            <p className="mt-3 text-sm text-ink-soft">Demandez le numéro Mobile Money de l&apos;établissement sur WhatsApp, puis envoyez votre capture ici.</p>
          )}
          <p className="mt-4 text-sm text-ink-soft">1. Envoyez le montant (frais d&apos;inscription : <strong>{fcfa(e.registrationFee)}</strong>, reste à régler : <strong>{fcfa(remaining)}</strong>). 2. Faites une capture d&apos;écran du message de confirmation. 3. Envoyez-la avec ce formulaire.</p>
          <form action={submitPaymentProofAction} className="mt-5 grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="enrollmentId" value={e.id} />
            <div>
              <label className="field-label" htmlFor="amount">Montant envoyé (FCFA)</label>
              <input id="amount" name="amount" required inputMode="numeric" defaultValue={e.amountPaid === 0 ? e.registrationFee : ""} className="field" />
            </div>
            <div>
              <label className="field-label" htmlFor="method">Moyen utilisé</label>
              <select id="method" name="method" className="field" defaultValue="orange_money">
                <option value="orange_money">Orange Money</option>
                <option value="mtn_momo">MTN Mobile Money</option>
                <option value="virement">Virement bancaire</option>
                <option value="autre">Autre</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="reference">N° de transaction <span className="font-normal text-ink-mute">(facultatif)</span></label>
              <input id="reference" name="reference" className="field" placeholder="Ex. MP2412…" />
            </div>
            <div>
              <label className="field-label" htmlFor="capture">Capture d&apos;écran</label>
              <input id="capture" name="capture" type="file" accept="image/*" required className="field !py-2 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-brand-700" />
            </div>
            <div className="sm:col-span-2"><SubmitButton className="btn-primary w-full sm:w-auto" pendingText="Envoi…">Envoyer ma capture</SubmitButton></div>
          </form>
        </div>
      )}

      {proofs.length > 0 && (
        <div className="card p-6">
          <h2 className="font-display text-2xl">Mes captures envoyées</h2>
          <ul className="mt-4 divide-y divide-line text-sm">
            {proofs.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-3">
                {p.status === "acceptee" ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : p.status === "refusee" ? <XCircle className="h-5 w-5 text-red-600" /> : <Clock className="h-5 w-5 text-amber-600" />}
                <div className="flex-1">
                  <p className="font-medium">{fcfa(p.amount)} · {PAYMENT_METHODS[p.method] || (p.method === "virement" ? "Virement" : "Autre")}</p>
                  <p className="text-xs text-ink-mute">Envoyée le {dateFr(p.createdAt, true)} · {p.status === "acceptee" ? "confirmée" : p.status === "refusee" ? `non validée${p.adminNote ? ` : ${p.adminNote}` : ""}` : "en cours de vérification"}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
