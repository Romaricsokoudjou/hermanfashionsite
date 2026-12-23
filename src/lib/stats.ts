import "server-only";
import { and, eq, gte, lt, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import type { Period } from "./period";
import { fcfa } from "./format";
import { VISIT_REASONS, VISIT_SOURCES } from "./visitors";

/**
 * Récapitulatif chiffré de l'établissement sur une période.
 * Structure volontairement simple et en français : elle est affichée dans le tableau de bord,
 * dans la page Rapports, et copiée telle quelle pour qu'une intelligence artificielle rédige un rapport.
 */
export type Recap = Awaited<ReturnType<typeof computeRecap>>;

const inPeriod = (d: Date | null | undefined, p: Period) => !!d && (!p.from || d >= p.from) && (!p.to || d < p.to);

function tally<T>(rows: T[], key: (r: T) => string, labels?: Record<string, string>) {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const k = key(r) || "non_renseigne";
    const l = labels?.[k] || (k === "non_renseigne" ? "Non renseigné" : k);
    out[l] = (out[l] || 0) + 1;
  }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]));
}

export async function computeRecap(period: Period) {
  const db = await getDb();
  const vConds: SQL[] = [];
  if (period.from) vConds.push(gte(s.visitors.visitedAt, period.from));
  if (period.to) vConds.push(lt(s.visitors.visitedAt, period.to));
  const pConds: SQL[] = [];
  if (period.from) pConds.push(gte(s.payments.receivedAt, period.from));
  if (period.to) pConds.push(lt(s.payments.receivedAt, period.to));

  const sConds: SQL[] = [];
  if (period.from) sConds.push(gte(s.salonVisits.visitedAt, period.from));
  if (period.to) sConds.push(lt(s.salonVisits.visitedAt, period.to));
  const [visitors, enrollments, payments, learners, centres, unread, salon, proofsPending] = await Promise.all([
    db.select().from(s.visitors).where(vConds.length ? and(...vConds) : undefined),
    db.select().from(s.enrollments),
    db.select({ amount: s.payments.amount, enrollmentId: s.payments.enrollmentId }).from(s.payments).where(pConds.length ? and(...pConds) : undefined),
    db.select({ createdAt: s.users.createdAt }).from(s.users).where(eq(s.users.role, "apprenant")),
    db.select({ id: s.centres.id, name: s.centres.name }).from(s.centres),
    db.select({ id: s.conversations.id }).from(s.conversations).where(eq(s.conversations.unreadForAdmin, true)),
    db.select({ amount: s.salonVisits.amount, serviceName: s.salonVisits.serviceName, method: s.salonVisits.method }).from(s.salonVisits).where(sConds.length ? and(...sConds) : undefined),
    db.select({ id: s.paymentProofs.id }).from(s.paymentProofs).where(eq(s.paymentProofs.status, "en_attente")),
  ]);
  const salonTotal = salon.reduce((t, v) => t + v.amount, 0);
  const salonByService: Record<string, { clientes: number; montant_fcfa: number }> = {};
  for (const v of salon) {
    const e = (salonByService[v.serviceName] ||= { clientes: 0, montant_fcfa: 0 });
    e.clientes++;
    e.montant_fcfa += v.amount;
  }
  const centreName = new Map(centres.map((c) => [c.id, c.name]));
  const active = enrollments.filter((e) => !e.cancelled);

  // Mouvements de la période
  const requested = active.filter((e) => inPeriod(e.createdAt, period));
  const cancelled = enrollments.filter((e) => e.cancelled && inPeriod(e.updatedAt, period));
  const validated = active.filter((e) => inPeriod(e.validatedAt, period));
  const graduated = active.filter((e) => inPeriod(e.graduatedAt, period));
  const cashed = payments.reduce((t, p) => t + p.amount, 0);

  // Situation au jour d'aujourd'hui (indépendante de la période)
  const inTraining = active.filter((e) => e.validated && !e.graduatedAt);
  const awaitingPayment = active.filter((e) => !e.validated && e.amountPaid <= 0);
  const outstanding = active.filter((e) => !e.graduatedAt).reduce((t, e) => t + Math.max(0, e.totalDue - e.amountPaid), 0);

  const formationTitles = Array.from(new Set(active.map((e) => e.formationTitle)));
  const enrollmentFormation = new Map(enrollments.map((e) => [e.id, e.formationTitle]));
  const byFormation = formationTitles
    .map((title) => ({
      formation: title,
      demandes: requested.filter((e) => e.formationTitle === title).length,
      validees: validated.filter((e) => e.formationTitle === title).length,
      diplomes: graduated.filter((e) => e.formationTitle === title).length,
      en_formation: inTraining.filter((e) => e.formationTitle === title).length,
      encaisse_fcfa: payments.filter((p) => enrollmentFormation.get(p.enrollmentId) === title).reduce((t, p) => t + p.amount, 0),
    }))
    .filter((f) => f.demandes || f.validees || f.diplomes || f.en_formation || f.encaisse_fcfa)
    .sort((a, b) => b.demandes - a.demandes || b.en_formation - a.en_formation);

  const promotions = tally(active.filter((e) => e.graduatedAt), (e) => e.promotion || "Sans promotion");

  return {
    periode: {
      libelle: period.label,
      du: period.from ? period.from.toISOString() : null,
      au: period.to ? period.to.toISOString() : new Date().toISOString(),
    },
    visiteurs: {
      total: visitors.length,
      par_motif: tally(visitors, (v) => v.reason, VISIT_REASONS),
      connus_par: tally(visitors, (v) => v.source, VISIT_SOURCES),
      par_centre: tally(visitors, (v) => (v.centreId ? centreName.get(v.centreId) || "" : "")),
      devenus_inscrits: visitors.filter((v) => v.followUp === "inscrit").length,
      a_rappeler: visitors.filter((v) => v.followUp === "nouveau" && v.reason !== "paiement").length,
    },
    comptes_crees: learners.filter((u) => inPeriod(u.createdAt, period)).length,
    inscriptions: {
      demandes: requested.length,
      validees: validated.length,
      diplomes: graduated.length,
      annulees: cancelled.length,
    },
    finances: {
      encaisse_fcfa: cashed,
      nombre_paiements: payments.length,
    },
    salon: {
      clientes: salon.length,
      encaisse_fcfa: salonTotal,
      panier_moyen_fcfa: salon.length ? Math.round(salonTotal / salon.length) : 0,
      par_prestation: salonByService,
    },
    total_encaisse_formation_et_salon_fcfa: cashed + salonTotal,
    situation_actuelle: {
      apprenants_en_formation: inTraining.length,
      demandes_en_attente_de_paiement: awaitingPayment.length,
      diplomes_au_total: active.filter((e) => e.graduatedAt).length,
      reste_a_percevoir_fcfa: outstanding,
      messages_non_lus: unread.length,
      captures_de_paiement_a_verifier: proofsPending.length,
    },
    taux_visiteurs_vers_inscription_pct: visitors.length ? Math.round((requested.length / visitors.length) * 100) : null,
    par_formation: byFormation,
    diplomes_par_promotion: promotions,
  };
}

/** Rapport rédigé automatiquement en français à partir du récapitulatif (aucun service externe). */
export function writtenReport(r: Recap, siteName = "Herman FASHION") {
  const L: string[] = [];
  const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
  L.push(`RAPPORT D'ACTIVITÉ — ${siteName.toUpperCase()}`);
  L.push(`Période : ${r.periode.libelle}`);
  L.push("");
  L.push("1. Fréquentation");
  L.push(`- ${plural(r.visiteurs.total, "visiteur enregistré", "visiteurs enregistrés")} dans l'établissement.`);
  const motifs = Object.entries(r.visiteurs.par_motif);
  if (motifs.length) L.push(`- Motifs : ${motifs.map(([k, n]) => `${k} (${n})`).join(", ")}.`);
  const sources = Object.entries(r.visiteurs.connus_par).filter(([k]) => k !== "Non renseigné");
  if (sources.length) L.push(`- Ils nous ont connus surtout par : ${sources.slice(0, 3).map(([k, n]) => `${k} (${n})`).join(", ")}.`);
  if (r.visiteurs.a_rappeler) L.push(`- ${plural(r.visiteurs.a_rappeler, "visiteur reste", "visiteurs restent")} à rappeler.`);
  L.push("");
  L.push("2. Inscriptions");
  L.push(`- ${plural(r.inscriptions.demandes, "nouvelle demande d'inscription", "nouvelles demandes d'inscription")}, ${plural(r.inscriptions.validees, "inscription validée", "inscriptions validées")}, ${plural(r.inscriptions.annulees, "annulation", "annulations")}.`);
  L.push(`- ${plural(r.comptes_crees, "compte créé", "comptes créés")} sur le site.`);
  if (r.taux_visiteurs_vers_inscription_pct !== null) L.push(`- Rapport demandes / visiteurs : ${r.taux_visiteurs_vers_inscription_pct} %.`);
  const top = r.par_formation.filter((f) => f.demandes > 0).slice(0, 3);
  if (top.length) L.push(`- Formations les plus demandées : ${top.map((f) => `${f.formation} (${f.demandes})`).join(", ")}.`);
  L.push("");
  L.push("3. Diplômés");
  L.push(`- ${plural(r.inscriptions.diplomes, "apprenant diplômé", "apprenants diplômés")} sur la période, ${r.situation_actuelle.diplomes_au_total} au total depuis le début.`);
  L.push("");
  L.push("4. Finances");
  L.push(`- Encaissé sur la période : ${fcfa(r.finances.encaisse_fcfa)} (${plural(r.finances.nombre_paiements, "paiement", "paiements")}).`);
  L.push(`- Reste à percevoir aujourd'hui : ${fcfa(r.situation_actuelle.reste_a_percevoir_fcfa)}.`);
  L.push("");
  L.push("5. Salon");
  L.push(`- ${plural(r.salon.clientes, "cliente servie", "clientes servies")} au salon, ${fcfa(r.salon.encaisse_fcfa)} encaissés${r.salon.clientes ? ` (panier moyen ${fcfa(r.salon.panier_moyen_fcfa)})` : ""}.`);
  const prest = Object.entries(r.salon.par_prestation).sort((a, b) => b[1].montant_fcfa - a[1].montant_fcfa);
  if (prest.length) L.push(`- Prestations : ${prest.map(([k, v]) => `${k} (${v.clientes}, ${fcfa(v.montant_fcfa)})`).join(", ")}.`);
  L.push(`- Total encaissé formations + salon : ${fcfa(r.total_encaisse_formation_et_salon_fcfa)}.`);
  L.push("");
  L.push("6. Situation aujourd'hui");
  L.push(`- ${plural(r.situation_actuelle.apprenants_en_formation, "apprenant en formation", "apprenants en formation")}.`);
  L.push(`- ${plural(r.situation_actuelle.demandes_en_attente_de_paiement, "demande attend", "demandes attendent")} un premier paiement.`);
  if (r.situation_actuelle.captures_de_paiement_a_verifier) L.push(`- ${plural(r.situation_actuelle.captures_de_paiement_a_verifier, "capture de paiement attend", "captures de paiement attendent")} une vérification.`);
  if (r.situation_actuelle.messages_non_lus) L.push(`- ${plural(r.situation_actuelle.messages_non_lus, "message non lu", "messages non lus")} au service client.`);
  return L.join("\n");
}

/** Texte prêt à coller dans n'importe quelle IA (ChatGPT, Claude, Gemini…) pour obtenir un rapport clair. */
export function promptForAI(r: Recap, siteName = "Herman FASHION") {
  return [
    `Tu es l'assistant de direction du centre de formation professionnelle ${siteName} (métiers de la beauté et du bien-être, avec un salon de beauté, Douala, Cameroun).`,
    `Voici le récapitulatif chiffré de la période « ${r.periode.libelle} », extrait de notre site. Les montants sont en FCFA.`,
    "Rédige en français un rapport clair et court pour la direction : faits marquants, points forts, points d'attention, et 3 actions concrètes à mener. N'invente aucun chiffre qui ne figure pas dans les données.",
    "",
    "DONNÉES :",
    JSON.stringify(r, null, 2),
  ].join("\n");
}
