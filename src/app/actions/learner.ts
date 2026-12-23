"use server";

import { and, eq, isNull, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { nextReference, notify } from "@/lib/enrollments";
import { pushAdmins } from "@/lib/push";
import type { FormState } from "./auth";

export async function createEnrollmentAction(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const formationId = Number(formData.get("formationId"));
  const planId = Number(formData.get("planId"));
  const centreId = Number(formData.get("centreId")) || null;
  const paymentMode = formData.get("paymentMode") === "unique" ? "unique" : "tranches";
  const message = String(formData.get("message") || "").slice(0, 1000);
  if (!formationId) return { error: "Veuillez choisir une formation." };
  if (!planId) return { error: "Veuillez choisir une durée de formation." };
  if (formData.get("accept") !== "on") return { error: "Veuillez confirmer avoir pris connaissance des modalités de paiement." };

  const db = await getDb();
  const [formation] = await db.select().from(s.formations).where(and(eq(s.formations.id, formationId), eq(s.formations.published, true))).limit(1);
  const [plan] = await db.select().from(s.plans).where(and(eq(s.plans.id, planId), eq(s.plans.active, true))).limit(1);
  if (!formation || !plan) return { error: "Formation ou durée indisponible." };

  const links = await db.select().from(s.formationPlans).where(eq(s.formationPlans.formationId, formationId));
  const confirmed = links.length > 0;
  if (confirmed && !links.some((l) => l.planId === planId)) return { error: "Cette durée n'est pas proposée pour cette formation." };

  const dup = await db
    .select({ id: s.enrollments.id })
    .from(s.enrollments)
    .where(and(eq(s.enrollments.userId, user.id), eq(s.enrollments.formationId, formationId), ne(s.enrollments.status, "annulee")))
    .limit(1);
  if (dup.length) return { error: "Vous avez déjà une demande d'inscription en cours pour cette formation." };

  const reference = await nextReference(db);
  const [enrollment] = await db
    .insert(s.enrollments)
    .values({
      reference,
      userId: user.id,
      formationId,
      planId,
      centreId,
      formationTitle: formation.title,
      planLabel: plan.label,
      diploma: plan.diploma,
      price: plan.price,
      registrationFee: plan.registrationFee,
      totalDue: plan.price + plan.registrationFee,
      installments: plan.installments,
      paymentMode,
      durationConfirmed: confirmed,
      message,
    })
    .returning();

  await notify(
    db,
    user.id,
    `Demande d'inscription reçue — ${reference}`,
    `${formation.title} · ${plan.label}. Réglez à la direction, ou par Orange Money / MTN Mobile Money puis envoyez la capture depuis votre espace.`,
    `/espace/inscriptions/${enrollment.id}`,
  );
  await pushAdmins({ title: "Nouvelle inscription", body: `${user.firstName} ${user.lastName} · ${formation.title} (${reference})`, url: `/admin/inscriptions/${enrollment.id}`, tag: "inscription" });
  revalidatePath("/espace");
  redirect(`/espace/inscriptions/${enrollment.id}?nouveau=1`);
}

export async function startConversationAction(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser("/contact");
  const subject = String(formData.get("subject") || "").trim().slice(0, 140);
  const body = String(formData.get("body") || "").trim().slice(0, 4000);
  if (subject.length < 3) return { error: "Veuillez indiquer l'objet de votre message." };
  if (body.length < 5) return { error: "Votre message est trop court." };
  const db = await getDb();
  const [conv] = await db.insert(s.conversations).values({ userId: user.id, subject }).returning();
  await db.insert(s.messages).values({ conversationId: conv.id, senderRole: "apprenant", senderId: user.id, body });
  await pushAdmins({ title: "Nouveau message", body: `${user.firstName} ${user.lastName} : ${subject}`, url: `/admin/messages/${conv.id}`, tag: "message" });
  redirect(`/espace/messages/${conv.id}?envoye=1`);
}

export async function replyConversationAction(formData: FormData) {
  const user = await requireUser();
  const id = Number(formData.get("conversationId"));
  const body = String(formData.get("body") || "").trim().slice(0, 4000);
  const db = await getDb();
  const [conv] = await db.select().from(s.conversations).where(and(eq(s.conversations.id, id), eq(s.conversations.userId, user.id))).limit(1);
  if (!conv || !body) redirect(`/espace/messages/${id}`);
  await db.insert(s.messages).values({ conversationId: id, senderRole: "apprenant", senderId: user.id, body });
  await db.update(s.conversations).set({ unreadForAdmin: true, status: "ouverte", lastMessageAt: new Date() }).where(eq(s.conversations.id, id));
  await pushAdmins({ title: "Nouveau message", body: `${user.firstName} ${user.lastName} : ${body.slice(0, 80)}`, url: `/admin/messages/${id}`, tag: "message" });
  revalidatePath(`/espace/messages/${id}`);
}

export async function markAllNotificationsReadAction() {
  const user = await requireUser();
  const db = await getDb();
  await db.update(s.notifications).set({ readAt: new Date() }).where(and(eq(s.notifications.userId, user.id), isNull(s.notifications.readAt)));
  revalidatePath("/espace", "layout");
}

/** L'apprenante envoie la capture de son paiement Mobile Money (vérifiée ensuite par l'administration). */
export async function submitPaymentProofAction(formData: FormData) {
  const user = await requireUser();
  const enrollmentId = Number(formData.get("enrollmentId"));
  const back = `/espace/inscriptions/${enrollmentId}`;
  const fail = (m: string): never => redirect(`${back}?error=${encodeURIComponent(m)}#capture`);
  const db = await getDb();
  const [e] = await db.select().from(s.enrollments).where(and(eq(s.enrollments.id, enrollmentId), eq(s.enrollments.userId, user.id))).limit(1);
  if (!e) redirect("/espace/inscriptions");
  if (e.cancelled) fail("Cette inscription est annulée.");
  const amount = Number(String(formData.get("amount") || "").replace(/[^\d]/g, ""));
  if (!amount || amount < 100 || amount > 5_000_000) fail("Indiquez le montant que vous avez envoyé.");
  const method = String(formData.get("method") || "");
  const file = formData.get("capture");
  if (!(file instanceof File) || file.size === 0) fail("Ajoutez la capture d'écran de votre paiement.");
  const f = file as File;
  if (!f.type.startsWith("image/")) fail("La capture doit être une image (photo ou capture d'écran).");
  const pending = await db.select({ id: s.paymentProofs.id }).from(s.paymentProofs).where(and(eq(s.paymentProofs.enrollmentId, e.id), eq(s.paymentProofs.status, "en_attente")));
  if (pending.length >= 3) fail("Vous avez déjà 3 captures en attente de vérification. Patientez, l'administration les vérifie.");
  let imageUrl = "";
  try {
    const { saveUpload } = await import("@/lib/storage");
    imageUrl = await saveUpload(f);
  } catch (err) {
    fail((err as Error).message || "Impossible d'enregistrer la capture.");
  }
  await db.insert(s.paymentProofs).values({
    enrollmentId: e.id,
    userId: user.id,
    amount,
    method: ["orange_money", "mtn_momo", "virement", "autre"].includes(method) ? method : "autre",
    reference: String(formData.get("reference") || "").trim().slice(0, 80),
    note: String(formData.get("note") || "").trim().slice(0, 500),
    imageUrl,
  });
  await notify(db, user.id, "Capture de paiement reçue", `Votre capture pour ${e.reference} est en cours de vérification. Vous serez prévenue dès sa confirmation.`, back);
  await pushAdmins({ title: "Nouvelle capture de paiement", body: `${user.firstName} ${user.lastName} · ${amount.toLocaleString("fr-FR")} FCFA · ${e.reference}`, url: `/admin/inscriptions/${e.id}#captures`, tag: "capture" });
  revalidatePath(back);
  redirect(`${back}?ok=${encodeURIComponent("Capture envoyée ! L'administration la vérifie et vous prévient.")}#capture`);
}
