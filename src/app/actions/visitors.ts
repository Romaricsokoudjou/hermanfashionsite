"use server";

import { pushAdmins } from "@/lib/push";
import { and, eq, gte } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import { VISIT_REASONS, VISIT_SOURCES } from "@/lib/visitors";

function str(fd: FormData, k: string, max = 500) {
  return String(fd.get(k) ?? "").trim().slice(0, max);
}

/** Enregistrement public d'un visiteur (QR code à l'accueil ou lien du site). Aucun compte n'est nécessaire. */
export async function registerVisitAction(fd: FormData) {
  // Champ piège invisible : rempli uniquement par les robots
  if (str(fd, "website")) redirect("/visite?merci=1");
  const fullName = str(fd, "fullName", 120);
  const phone = str(fd, "phone", 40);
  const reason = str(fd, "reason", 40);
  const source = str(fd, "source", 40);
  if (fullName.length < 2 || phone.replace(/\D/g, "").length < 8) {
    redirect(`/visite?erreur=${encodeURIComponent("Merci d'indiquer votre nom et un numéro de téléphone valide.")}`);
  }
  const db = await getDb();
  // Anti-doublon : un même numéro enregistré il y a moins de 30 minutes n'est pas compté deux fois
  const since = new Date(Date.now() - 30 * 60 * 1000);
  const [recent] = await db.select({ id: s.visitors.id }).from(s.visitors).where(and(eq(s.visitors.phone, phone), gte(s.visitors.visitedAt, since))).limit(1);
  if (!recent) {
    const centreId = Number(str(fd, "centreId", 10)) || null;
    await db.insert(s.visitors).values({
      fullName,
      phone,
      email: str(fd, "email", 160),
      reason: reason in VISIT_REASONS ? reason : "autre",
      formationInterest: str(fd, "formationInterest", 160),
      centreId,
      source: source in VISIT_SOURCES ? source : "",
      note: str(fd, "note", 1000),
      origin: "qr",
    });
    await pushAdmins({ title: "Nouveau visiteur à l'accueil", body: `${fullName} · ${VISIT_REASONS[reason] || "Visite"}`, url: "/admin/visiteurs?p=jour", tag: "visiteur" });
  }
  redirect(`/visite?merci=${encodeURIComponent(fullName.split(" ")[0] || "1")}`);
}
