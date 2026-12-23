import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { ArrowRight } from "lucide-react";
import { getDb } from "@/db";
import { conversations, enrollments, payments, users } from "@/db/schema";
import { AdminHeader, Kpi, Panel } from "@/components/admin-ui";
import { StatusBadge } from "@/components/StatusBadge";
import { dateFr, fcfa } from "@/lib/format";
import { PERIODS, resolvePeriod } from "@/lib/period";
import { computeRecap } from "@/lib/stats";

export const metadata = { title: "Tableau de bord" };

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const period = resolvePeriod((await searchParams).p);
  const recap = await computeRecap(period);
  const db = await getDb();
  const count = (q: Promise<{ c: number }[]>) => q.then((r) => r[0]?.c ?? 0);
  const [nbUsers, nbEnroll, nbValid, nbPending, , total, recent, recentPays, byFormation, unread] = await Promise.all([
    count(db.select({ c: sql<number>`count(*)::int` }).from(users).where(eq(users.role, "apprenant"))),
    count(db.select({ c: sql<number>`count(*)::int` }).from(enrollments).where(sql`${enrollments.status} <> 'annulee'`)),
    count(db.select({ c: sql<number>`count(*)::int` }).from(enrollments).where(eq(enrollments.status, "validee"))),
    count(db.select({ c: sql<number>`count(*)::int` }).from(enrollments).where(eq(enrollments.status, "en_attente"))),
    count(db.select({ c: sql<number>`count(*)::int` }).from(payments)),
    db.select({ t: sql<number>`coalesce(sum(${payments.amount}),0)::bigint` }).from(payments).then((r) => Number(r[0]?.t ?? 0)),
    db.select({ e: enrollments, u: users }).from(enrollments).innerJoin(users, eq(enrollments.userId, users.id)).orderBy(desc(enrollments.createdAt)).limit(8),
    db.select({ p: payments, ref: enrollments.reference, eid: enrollments.id }).from(payments).innerJoin(enrollments, eq(payments.enrollmentId, enrollments.id)).orderBy(desc(payments.createdAt)).limit(6),
    db
      .select({ title: enrollments.formationTitle, c: sql<number>`count(*)::int`, paid: sql<number>`coalesce(sum(${enrollments.amountPaid}),0)::bigint` })
      .from(enrollments)
      .where(sql`${enrollments.status} <> 'annulee'`)
      .groupBy(enrollments.formationTitle)
      .orderBy(desc(sql`count(*)`)),
    count(db.select({ c: sql<number>`count(*)::int` }).from(conversations).where(eq(conversations.unreadForAdmin, true))),
  ]);
  const max = Math.max(1, ...byFormation.map((b) => b.c));

  return (
    <div>
      <AdminHeader title="Tableau de bord" text="Statistiques calculées en temps réel à partir de la base de données.">
        <Link href="/admin/inscriptions?statut=en_attente" className="btn btn-primary btn-sm">Inscriptions en attente ({nbPending})</Link>
      </AdminHeader>
      {process.env.BLOB_READ_WRITE_TOKEN ? (
        <p className="mb-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Stockage des photos actif : les images et les captures de paiement sont bien conservées.</p>
      ) : (
        <p className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>Stockage des photos non activé.</strong> Les images envoyées et les captures de paiement ne sont pas conservées. Dans Vercel : Storage → Create → Blob → Connect, puis redéployez.</p>
      )}
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
        <div>
          <label className="field-label" htmlFor="p">Période</label>
          <select id="p" name="p" defaultValue={period.key} className="field !min-h-[2.75rem] !py-2 text-sm">
            {Object.entries(PERIODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <button type="submit" className="btn btn-dark btn-sm">Afficher</button>
        <Link href={`/admin/rapports?p=${period.key}`} className="btn btn-ghost btn-sm">Voir le rapport</Link>
      </form>
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-mute">{period.label}</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Visiteurs entrés" value={String(recap.visiteurs.total)} hint="registre d'accueil" tone="brand" />
        <Kpi label="Demandes d'inscription" value={String(recap.inscriptions.demandes)} hint={`${recap.comptes_crees} compte(s) créé(s)`} />
        <Kpi label="Diplômés" value={String(recap.inscriptions.diplomes)} hint={`${recap.situation_actuelle.diplomes_au_total} au total`} />
        <Kpi label="Encaissé (formations)" value={fcfa(recap.finances.encaisse_fcfa)} hint={`${recap.finances.nombre_paiements} paiement(s)`} tone="dark" />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Clientes du salon" value={String(recap.salon.clientes)} hint="notées à la caisse" tone="brand" />
        <Kpi label="Encaissé au salon" value={fcfa(recap.salon.encaisse_fcfa)} hint={recap.salon.clientes ? `panier moyen ${fcfa(recap.salon.panier_moyen_fcfa)}` : undefined} />
        <Kpi label="Total encaissé" value={fcfa(recap.total_encaisse_formation_et_salon_fcfa)} hint="formations + salon" tone="dark" />
        <Kpi label="Captures à vérifier" value={String(recap.situation_actuelle.captures_de_paiement_a_verifier)} hint="paiements Mobile Money envoyés" />
      </div>
      <p className="mb-3 mt-8 text-xs font-semibold uppercase tracking-wider text-ink-mute">Aujourd&apos;hui</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Apprenants en formation" value={String(recap.situation_actuelle.apprenants_en_formation)} hint={`${nbValid} inscription(s) validée(s)`} />
        <Kpi label="En attente de paiement" value={String(nbPending)} hint="aucun paiement enregistré" />
        <Kpi label="Reste à percevoir" value={fcfa(recap.situation_actuelle.reste_a_percevoir_fcfa)} hint={`${fcfa(total)} encaissés depuis le début`} />
        <Kpi label="Messages non lus" value={String(unread)} hint={`${nbUsers} compte(s) apprenant · ${nbEnroll} dossier(s)`} />
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Dernières demandes d'inscription" actions={<Link href="/admin/inscriptions" className="text-sm font-semibold text-brand-700">Tout voir</Link>}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-ink-mute">
                <tr><th className="pb-3">Référence</th><th className="pb-3">Apprenant</th><th className="pb-3">Formation</th><th className="pb-3">Statut</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recent.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-ink-mute">Aucune demande pour le moment.</td></tr>}
                {recent.map(({ e, u }) => (
                  <tr key={e.id}>
                    <td className="py-3"><Link href={`/admin/inscriptions/${e.id}`} className="font-semibold text-brand-700">{e.reference}</Link><br /><span className="text-xs text-ink-mute">{dateFr(e.createdAt)}</span></td>
                    <td className="py-3">{u.firstName} {u.lastName}<br /><span className="text-xs text-ink-mute">{u.phone}</span></td>
                    <td className="py-3">{e.formationTitle}<br /><span className="text-xs text-ink-mute">{e.planLabel}</span></td>
                    <td className="py-3"><StatusBadge status={e.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <div className="space-y-6">
          <Panel title="Inscriptions par formation">
            {byFormation.length === 0 ? <p className="text-sm text-ink-mute">Pas encore de données.</p> : (
              <ul className="space-y-3">
                {byFormation.map((b) => (
                  <li key={b.title}>
                    <div className="flex justify-between text-sm"><span>{b.title}</span><span className="font-semibold">{b.c}</span></div>
                    <div className="mt-1 h-2 rounded-full bg-sand"><div className="h-2 rounded-full bg-gradient-to-r from-brand-400 to-brand-700" style={{ width: `${(b.c / max) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Derniers paiements enregistrés">
            <ul className="divide-y divide-line text-sm">
              {recentPays.length === 0 && <li className="py-2 text-ink-mute">Aucun paiement enregistré.</li>}
              {recentPays.map(({ p, ref, eid }) => (
                <li key={p.id} className="flex justify-between py-2.5">
                  <Link href={`/admin/inscriptions/${eid}`} className="text-brand-700">{ref}<span className="block text-xs text-ink-mute">{dateFr(p.receivedAt)}</span></Link>
                  <span className="font-semibold">{fcfa(p.amount)}</span>
                </li>
              ))}
            </ul>
            <Link href="/admin/inscriptions" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700">Enregistrer un paiement <ArrowRight className="h-4 w-4" /></Link>
          </Panel>
        </div>
      </div>
    </div>
  );
}
