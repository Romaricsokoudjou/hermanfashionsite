"use server";

import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import { requireAdmin, requireCaisse } from "@/lib/auth";
import { fcfa } from "@/lib/format";
import { resolvePeriod } from "@/lib/period";
import { pushAdmins } from "@/lib/push";
import { PAY_METHODS } from "@/lib/salon";

function str(fd: FormData, k: string, max = 500) {
  return String(fd.get(k) ?? "").trim().slice(0, max);
}
function amount(fd: FormData, k: string) {
  const n = Number(String(fd.get(k) ?? "").replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
function go(path: string, msg: string, kind: "ok" | "error" = "ok"): never {
  revalidatePath(path.split(/[?#]/)[0]);
  const [base, hash] = path.split("#");
  const sep = base.includes("?") ? "&" : "?";
  redirect(`${base}${sep}${kind}=${encodeURIComponent(msg)}${hash ? `#${hash}` : ""}`);
}
function backTo(fd: FormData, fallback: string) {
  const b = str(fd, "_back", 300);
  return b.startsWith("/caisse") || b.startsWith("/admin/salon") ? b : fallback;
}

/* ---------------------------------------------------------------- caisse */
export async function addSalonVisitAction(fd: FormData) {
  const user = await requireCaisse();
  const back = backTo(fd, "/caisse");
  const clientName = str(fd, "clientName", 120);
  const serviceId = Number(str(fd, "serviceId", 10)) || null;
  const price = amount(fd, "amount");
  const method = str(fd, "method", 30);
  if (clientName.length < 2) go(back, "Indiquez le nom de la cliente.", "error");
  if (price <= 0 || price > 10_000_000) go(back, "Indiquez le montant versé.", "error");
  const db = await getDb();
  const [service] = serviceId ? await db.select().from(s.salonServices).where(eq(s.salonServices.id, serviceId)).limit(1) : [];
  const serviceName = service?.name || str(fd, "serviceOther", 80) || "Autre";
  await db.insert(s.salonVisits).values({
    clientName,
    phone: str(fd, "phone", 40),
    serviceId: service?.id ?? null,
    serviceName,
    details: str(fd, "details", 500),
    amount: price,
    method: method in PAY_METHODS ? method : "especes",
    recordedById: user.id,
    recordedByName: `${user.firstName} ${user.lastName}`.trim(),
  });
  if (user.role !== "admin") {
    await pushAdmins({ title: "Salon : nouvelle cliente", body: `${clientName} · ${serviceName} · ${fcfa(price)} (${user.firstName})`, url: "/admin/salon?p=jour", tag: "salon" });
  }
  go(back, `${clientName} enregistrée : ${serviceName}, ${fcfa(price)}.`);
}

/** La caissière peut corriger une erreur du jour ; l'administrateur peut tout supprimer. */
export async function deleteSalonVisitAction(fd: FormData) {
  const user = await requireCaisse();
  const back = backTo(fd, user.role === "admin" ? "/admin/salon" : "/caisse");
  const id = Number(str(fd, "id", 12));
  const db = await getDb();
  const [v] = await db.select().from(s.salonVisits).where(eq(s.salonVisits.id, id)).limit(1);
  if (!v) go(back, "Passage introuvable.", "error");
  if (user.role !== "admin") {
    const today = resolvePeriod("jour").from!;
    if (v.recordedById !== user.id || v.createdAt < today) go(back, "Seuls vos passages du jour peuvent être supprimés. Demandez à l'administration.", "error");
  }
  await db.delete(s.salonVisits).where(eq(s.salonVisits.id, id));
  go(back, "Passage supprimé.");
}

/* ---------------------------------------------------------------- administration du salon */
export async function saveSalonServiceAction(fd: FormData) {
  await requireAdmin();
  const back = backTo(fd, "/admin/salon#prestations");
  const id = Number(str(fd, "id", 12)) || 0;
  const name = str(fd, "name", 80);
  const db = await getDb();
  if (fd.get("_op") === "toggle" && id) {
    const [sv] = await db.select().from(s.salonServices).where(eq(s.salonServices.id, id)).limit(1);
    if (sv) await db.update(s.salonServices).set({ active: !sv.active }).where(eq(s.salonServices.id, id));
    go(back, sv?.active ? "Prestation masquée de la caisse." : "Prestation remise dans la caisse.");
  }
  if (name.length < 2) go(back, "Nom de prestation trop court.", "error");
  const values = { name, defaultPrice: amount(fd, "defaultPrice"), sortOrder: Number(str(fd, "sortOrder", 4)) || 0 };
  if (id) await db.update(s.salonServices).set(values).where(eq(s.salonServices.id, id));
  else await db.insert(s.salonServices).values(values);
  go(back, id ? "Prestation modifiée." : "Prestation ajoutée.");
}

export async function createCashierAction(fd: FormData) {
  await requireAdmin();
  const back = "/admin/salon#equipe";
  const firstName = str(fd, "firstName", 60);
  const lastName = str(fd, "lastName", 60);
  const phone = str(fd, "phone", 30);
  const email = str(fd, "email", 160).toLowerCase();
  if (firstName.length < 2 || lastName.length < 2) go(back, "Indiquez le nom et le prénom.", "error");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) go(back, "Adresse e-mail invalide (elle sert d'identifiant de connexion).", "error");
  const db = await getDb();
  const [exists] = await db.select({ id: s.users.id, role: s.users.role }).from(s.users).where(eq(s.users.email, email)).limit(1);
  if (exists) {
    if (exists.role === "admin") go(back, "Ce compte est administrateur : il a déjà accès à la caisse.", "error");
    await db.update(s.users).set({ role: "caissiere", active: true }).where(eq(s.users.id, exists.id));
    go(back, `Le compte ${email} a maintenant accès à la caisse avec son mot de passe habituel.`);
  }
  const temp = `HF-${crypto.randomBytes(4).toString("hex")}`;
  await db.insert(s.users).values({
    firstName,
    lastName: lastName.toUpperCase(),
    phone: phone || "-",
    email,
    role: "caissiere",
    passwordHash: await bcrypt.hash(temp, 10),
    referralCode: `HF${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
  });
  go(back, `Compte caissière créé. Identifiant : ${email} · mot de passe provisoire : ${temp}. Remettez-le-lui : elle le change dans Mon compte de la caisse.`);
}

export async function updateCashierAction(fd: FormData) {
  await requireAdmin();
  const back = "/admin/salon#equipe";
  const id = Number(str(fd, "id", 12));
  const op = str(fd, "_op", 20);
  const db = await getDb();
  const [u] = await db.select().from(s.users).where(and(eq(s.users.id, id), eq(s.users.role, "caissiere"))).limit(1);
  if (!u) go(back, "Compte introuvable.", "error");
  if (op === "toggle") {
    await db.update(s.users).set({ active: !u.active }).where(eq(s.users.id, id));
    go(back, u.active ? `Accès de ${u.firstName} suspendu.` : `Accès de ${u.firstName} rétabli.`);
  }
  if (op === "reset") {
    const temp = `HF-${crypto.randomBytes(4).toString("hex")}`;
    await db.update(s.users).set({ passwordHash: await bcrypt.hash(temp, 10) }).where(eq(s.users.id, id));
    go(back, `Nouveau mot de passe provisoire pour ${u.firstName} : ${temp}`);
  }
  if (op === "remove") {
    await db.update(s.users).set({ role: "apprenant", active: false }).where(eq(s.users.id, id));
    go(back, `${u.firstName} n'a plus accès à la caisse.`);
  }
  go(back, "Aucune modification.");
}
