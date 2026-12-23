import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { ArrowLeft, Mail, MapPin, Phone, Trash2 } from "lucide-react";
import { getDb } from "@/db";
import { centres, enrollments, paymentProofs, payments, users } from "@/db/schema";
import { deletePaymentAction, recordPaymentAction, reviewPaymentProofAction, saveEnrollmentNoteAction, setEnrollmentStateAction } from "@/app/actions/admin";
import { AdminHeader, Area, Panel, Toggle } from "@/components/admin-ui";
import { StatusBadge } from "@/components/StatusBadge";
import { SubmitButton } from "@/components/SubmitButton";
import { Progress } from "@/components/EnrollmentCard";
import { schedule } from "@/lib/enrollments";
import { dateFr, fcfa, PAYMENT_METHODS } from "@/lib/format";

export const metadata = { title: "Dossier d'inscription" };

export default async function AdminInscription({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const db = await getDb();
  const [row] = await db.select({ e: enrollments, u: users }).from(enrollments).innerJoin(users, eq(enrollments.userId, users.id)).where(eq(enrollments.id, id)).limit(1);
  if (!row) notFound();
  const { e, u } = row;
  const [pays, allCentres, proofs] = await Promise.all([db.select().from(payments).where(eq(payments.enrollmentId, id)).orderBy(desc(payments.receivedAt)), db.select().from(centres), db.select().from(paymentProofs).where(eq(paymentProofs.enrollmentId, id)).orderBy(desc(paymentProofs.createdAt))]);
  const remaining = Math.max(0, e.totalDue - e.amountPaid);
  const sched = schedule(e);
  const nextDue = sched.find((s) => s.cumul > e.amountPaid);
  const suggested = nextDue ? Math.min(remaining, nextDue.cumul - e.amountPaid) : remaining;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <Link href="/admin/inscriptions" className="mb-4 inline-flex items-center gap-2 text-sm text-ink-soft hover:text-brand-700"><ArrowLeft className="h-4 w-4" /> Inscriptions</Link>
      <AdminHeader title={e.reference} text={`${e.formationTitle} · ${e.planLabel}${e.diploma ? ` · ${e.diploma}` : ""} — demandé le ${dateFr(e.createdAt, true)}`}>
        <StatusBadge status={e.status} className="text-sm" />
      </AdminHeader>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Panel title="Situation financière">
            <div className="grid gap-4 sm:grid-cols-3">
              <div><p className="text-xs text-ink-mute">Total dû</p><p className="font-display text-3xl">{fcfa(e.totalDue)}</p></div>
              <div><p className="text-xs text-ink-mute">Réglé</p><p className="font-display text-3xl text-emerald-700">{fcfa(e.amountPaid)}</p></div>
              <div><p className="text-xs text-ink-mute">Reste</p><p className="font-display text-3xl text-brand-700">{fcfa(remaining)}</p></div>
            </div>
            <div className="mt-4"><Progress paid={e.amountPaid} total={e.totalDue} /></div>
            <ul className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
              {sched.map((s) => (
                <li key={s.label} className={`flex justify-between rounded-lg px-3 py-2 ${e.amountPaid >= s.cumul ? "bg-emerald-50 text-emerald-900" : "bg-ivory"}`}>
                  <span>{s.label}</span><span className="font-semibold">{fcfa(s.amount)}</span>
                </li>
              ))}
            </ul>
          </Panel>

          {proofs.length > 0 && (
            <Panel title={`Captures de paiement (${proofs.filter((p) => p.status === "en_attente").length} à vérifier)`}>
              <div id="captures" />
              <ul className="space-y-4">
                {proofs.map((p) => (
                  <li key={p.id} className={`flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row ${p.status === "en_attente" ? "border-amber-300 bg-amber-50/50" : "border-line"}`}>
                    <a href={p.imageUrl} target="_blank" rel="noopener noreferrer" className="block shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.imageUrl} alt={`Capture envoyée le ${dateFr(p.createdAt)}`} className="h-40 w-32 rounded-xl border border-line object-cover" />
                      <span className="mt-1 block text-center text-xs text-brand-700 underline">Agrandir</span>
                    </a>
                    <div className="flex-1 space-y-2 text-sm">
                      <p className="font-semibold">{fcfa(p.amount)} · {PAYMENT_METHODS[p.method] || (p.method === "virement" ? "Virement" : "Autre")}</p>
                      <p className="text-xs text-ink-soft">Envoyée le {dateFr(p.createdAt, true)}{p.reference ? ` · Transaction : ${p.reference}` : ""}</p>
                      {p.status === "en_attente" ? (
                        <div className="flex flex-wrap gap-3 pt-1">
                          <form action={reviewPaymentProofAction} className="flex flex-wrap items-end gap-2">
                            <input type="hidden" name="proofId" value={p.id} />
                            <input type="hidden" name="op" value="accept" />
                            <div>
                              <label className="field-label">Montant reçu</label>
                              <input name="amount" type="number" min={1} defaultValue={p.amount} className="field !min-h-[2.5rem] w-32 !py-1.5 text-sm" />
                            </div>
                            <SubmitButton className="btn-primary btn-sm" pendingText="…">Confirmer le paiement</SubmitButton>
                          </form>
                          <form action={reviewPaymentProofAction} className="flex flex-wrap items-end gap-2">
                            <input type="hidden" name="proofId" value={p.id} />
                            <input type="hidden" name="op" value="refuse" />
                            <input name="adminNote" placeholder="Motif (facultatif)" className="field !min-h-[2.5rem] w-44 !py-1.5 text-sm" />
                            <SubmitButton className="btn-ghost btn-sm" confirm="Refuser cette capture ?">Refuser</SubmitButton>
                          </form>
                        </div>
                      ) : (
                        <p className={`text-xs font-semibold ${p.status === "acceptee" ? "text-emerald-700" : "text-red-700"}`}>{p.status === "acceptee" ? `Confirmée le ${dateFr(p.reviewedAt, true)}` : `Refusée${p.adminNote ? ` : ${p.adminNote}` : ""}`}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {!e.cancelled && remaining > 0 && (
            <Panel title="Enregistrer un paiement reçu">
              <form action={recordPaymentAction} className="grid gap-4 sm:grid-cols-2">
                <input type="hidden" name="enrollmentId" value={e.id} />
                <div>
                  <label className="field-label">Montant reçu (FCFA)</label>
                  <input name="amount" type="number" min={1} max={remaining} required defaultValue={suggested} className="field !min-h-[2.75rem] !py-2 text-sm" />
                </div>
                <div>
                  <label className="field-label">Libellé</label>
                  <select name="label" defaultValue={nextDue?.label} className="field !min-h-[2.75rem] !py-2 text-sm">
                    {sched.map((s) => <option key={s.label}>{s.label}</option>)}
                    <option>Paiement partiel</option>
                    <option>Solde</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Mode de paiement</label>
                  <select name="method" className="field !min-h-[2.75rem] !py-2 text-sm">
                    <option value="especes">Espèces</option>
                    <option value="orange_money">Orange Money</option>
                    <option value="mtn_momo">MTN Mobile Money</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Date de réception</label>
                  <input type="date" name="receivedAt" defaultValue={today} className="field !min-h-[2.75rem] !py-2 text-sm" />
                </div>
                <div>
                  <label className="field-label">N° de reçu (facultatif)</label>
                  <input name="reference" className="field !min-h-[2.75rem] !py-2 text-sm" />
                </div>
                <div>
                  <label className="field-label">Note interne</label>
                  <input name="note" className="field !min-h-[2.75rem] !py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <SubmitButton pendingText="Enregistrement…" confirm="Confirmer l'enregistrement de ce paiement ? L'apprenant sera notifié.">Confirmer le paiement</SubmitButton>
                </div>
              </form>
            </Panel>
          )}

          <Panel title={`Paiements enregistrés (${pays.length})`}>
            {pays.length === 0 ? <p className="text-sm text-ink-mute">Aucun paiement.</p> : (
              <ul className="divide-y divide-line text-sm">
                {pays.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                    <span>
                      <span className="font-semibold">{fcfa(p.amount)}</span> · {p.label || "Paiement"}
                      <span className="block text-xs text-ink-mute">{dateFr(p.receivedAt)} · {PAYMENT_METHODS[p.method] || p.method}{p.reference && ` · reçu ${p.reference}`}{p.note && ` · ${p.note}`}</span>
                    </span>
                    <form action={deletePaymentAction}>
                      <input type="hidden" name="paymentId" value={p.id} />
                      <SubmitButton className="btn-ghost btn-sm !h-9 !px-3 text-red-600" pendingText="…" confirm="Supprimer ce paiement (erreur de saisie) ? Les montants seront recalculés.">
                        <Trash2 className="h-4 w-4" />
                      </SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Apprenant">
            <p className="font-display text-2xl">{u.firstName} {u.lastName}</p>
            <ul className="mt-3 space-y-2 text-sm text-ink-soft">
              <li className="flex gap-2"><Phone className="h-4 w-4 text-brand-600" /> <a href={`tel:${u.phone}`}>{u.phone}</a></li>
              <li className="flex gap-2"><Mail className="h-4 w-4 text-brand-600" /> <a href={`mailto:${u.email}`}>{u.email}</a></li>
              <li className="flex gap-2"><MapPin className="h-4 w-4 text-brand-600" /> {u.city}, {u.country}</li>
            </ul>
            {e.message && <p className="mt-4 rounded-xl bg-ivory p-3 text-sm"><span className="block text-xs font-semibold text-ink-mute">Message du candidat</span>{e.message}</p>}
            <p className="mt-3 text-xs text-ink-mute">Mode souhaité : {e.paymentMode === "unique" ? "paiement unique" : "paiement en tranches"}</p>
          </Panel>

          <Panel title="Décision">
            <div className="flex flex-wrap gap-2">
              {[
                !e.validated && !e.cancelled && ["validate", "Valider l'inscription", "btn-primary"],
                e.validated && ["unvalidate", "Retirer la validation", "btn-ghost"],
                !e.cancelled && ["cancel", "Annuler le dossier", "btn-ghost text-red-600"],
                e.cancelled && ["restore", "Rétablir le dossier", "btn-ghost"],
              ]
                .filter(Boolean)
                .map((x) => {
                  const [op, label, cls] = x as string[];
                  return (
                    <form key={op} action={setEnrollmentStateAction}>
                      <input type="hidden" name="enrollmentId" value={e.id} />
                      <input type="hidden" name="op" value={op} />
                      <SubmitButton className={`${cls} btn-sm`} confirm={op === "cancel" ? "Annuler ce dossier ?" : undefined}>{label}</SubmitButton>
                    </form>
                  );
                })}
            </div>
            {e.validated && !e.cancelled && (
              <div className="mt-5 rounded-xl border border-violet-200 bg-violet-50/60 p-4">
                {e.graduatedAt ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-violet-900">
                      <span className="font-semibold">Diplômé(e) le {dateFr(e.graduatedAt)}</span>
                      {e.promotion && ` · ${e.promotion}`}
                    </p>
                    <form action={setEnrollmentStateAction}>
                      <input type="hidden" name="enrollmentId" value={e.id} />
                      <input type="hidden" name="op" value="ungraduate" />
                      <SubmitButton className="btn-ghost btn-sm" confirm="Retirer le statut diplômé ?">Retirer</SubmitButton>
                    </form>
                  </div>
                ) : (
                  <form action={setEnrollmentStateAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                    <input type="hidden" name="enrollmentId" value={e.id} />
                    <input type="hidden" name="op" value="graduate" />
                    <div>
                      <label className="field-label" htmlFor="graduatedAt">Date du diplôme</label>
                      <input id="graduatedAt" type="date" name="graduatedAt" defaultValue={today} className="field !min-h-[2.6rem] !py-1.5 text-sm" />
                    </div>
                    <div>
                      <label className="field-label" htmlFor="promotion">Promotion</label>
                      <input id="promotion" name="promotion" defaultValue={`Promotion ${today.slice(0, 4)}`} className="field !min-h-[2.6rem] !py-1.5 text-sm" />
                    </div>
                    <SubmitButton className="btn-dark btn-sm" confirm="Marquer cet apprenant diplômé ? Il recevra une notification de félicitations.">Marquer diplômé</SubmitButton>
                  </form>
                )}
              </div>
            )}
            <p className="mt-3 text-xs text-ink-mute">Les statuts « en attente », « paiement partiel » et « paiement confirmé » sont calculés automatiquement à partir des paiements enregistrés.</p>
          </Panel>

          <Panel title="Suivi interne">
            <form action={saveEnrollmentNoteAction} className="space-y-4">
              <input type="hidden" name="enrollmentId" value={e.id} />
              <div>
                <label className="field-label">Centre</label>
                <select name="centreId" defaultValue={e.centreId ?? ""} className="field !min-h-[2.75rem] !py-2 text-sm">
                  <option value="">Non défini</option>
                  {allCentres.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <input type="hidden" name="durationConfirmed" value="false" />
              <Toggle name="durationConfirmed" label="Durée confirmée par la direction" defaultChecked={e.durationConfirmed} />
              <Area label="Note interne (non visible par l'apprenant)" name="adminNote" defaultValue={e.adminNote} rows={3} />
              <SubmitButton className="btn-dark btn-sm">Enregistrer</SubmitButton>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
