"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { computeStatus, notify, recomputeEnrollment, statusNotification } from "@/lib/enrollments";
import { fcfa, slugify } from "@/lib/format";
import { saveUpload } from "@/lib/storage";
import { SITE_IMAGES } from "@/lib/site-images";

/* ---------------------------------------------------------------- helpers */
function str(fd: FormData, k: string, max = 20000) {
  return String(fd.get(k) ?? "").trim().slice(0, max);
}
function int(fd: FormData, k: string) {
  const n = Number(String(fd.get(k) ?? "").replace(/[^\d-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
function bool(fd: FormData, k: string) {
  return fd.get(k) === "on" || fd.get(k) === "true";
}
function back(fd: FormData, fallback: string) {
  const b = String(fd.get("_back") || "");
  return b.startsWith("/admin") ? b : fallback;
}
function done(path: string, msg: string, kind: "ok" | "error" = "ok"): never {
  revalidatePath("/", "layout");
  const [base, hash] = path.split("#");
  const sep = base.includes("?") ? "&" : "?";
  redirect(`${base}${sep}${kind}=${encodeURIComponent(msg)}${hash ? `#${hash}` : ""}`);
}
async function imageFrom(fd: FormData, field = "image") {
  const file = fd.get(`${field}File`);
  if (file instanceof File && file.size > 0) return saveUpload(file);
  return str(fd, field, 1000);
}

/* ---------------------------------------------------------------- inscriptions & paiements */
export async function recordPaymentAction(fd: FormData) {
  const admin = await requireAdmin();
  const enrollmentId = int(fd, "enrollmentId");
  const amount = int(fd, "amount");
  const path = `/admin/inscriptions/${enrollmentId}`;
  if (amount <= 0) done(path, "Montant invalide.", "error");
  const db = await getDb();
  const [e] = await db.select().from(s.enrollments).where(eq(s.enrollments.id, enrollmentId)).limit(1);
  if (!e) done("/admin/inscriptions", "Inscription introuvable.", "error");
  if (e.cancelled) done(path, "Cette inscription est annulée.", "error");
  const receivedAt = str(fd, "receivedAt") ? new Date(str(fd, "receivedAt")) : new Date();
  await db.insert(s.payments).values({
    enrollmentId,
    amount,
    method: str(fd, "method") || "especes",
    label: str(fd, "label", 200),
    reference: str(fd, "reference", 120),
    note: str(fd, "note", 1000),
    receivedAt,
    recordedById: admin.id,
  });
  const r = await recomputeEnrollment(db, enrollmentId);
  if (r) {
    const remaining = Math.max(0, r.after.totalDue - r.after.amountPaid);
    await notify(
      db,
      e.userId,
      `Paiement enregistré — ${fcfa(amount)}`,
      `Votre paiement en espèces pour ${e.reference} a été confirmé par la direction.${remaining > 0 ? ` Reste à régler : ${fcfa(remaining)}.` : " Votre formation est entièrement réglée."}`,
      `/espace/inscriptions/${enrollmentId}`,
    );
  }
  done(path, `Paiement de ${fcfa(amount)} enregistré.`);
}

export async function deletePaymentAction(fd: FormData) {
  await requireAdmin();
  const id = int(fd, "paymentId");
  const db = await getDb();
  const [p] = await db.delete(s.payments).where(eq(s.payments.id, id)).returning();
  if (p) await recomputeEnrollment(db, p.enrollmentId);
  done(`/admin/inscriptions/${p?.enrollmentId ?? ""}`, "Paiement supprimé et montants recalculés.");
}

export async function setEnrollmentStateAction(fd: FormData) {
  await requireAdmin();
  const id = int(fd, "enrollmentId");
  const op = str(fd, "op");
  const db = await getDb();
  const [e] = await db.select().from(s.enrollments).where(eq(s.enrollments.id, id)).limit(1);
  if (!e) done("/admin/inscriptions", "Inscription introuvable.", "error");
  const patch: Partial<s.Enrollment> = {};
  if (op === "validate") Object.assign(patch, { validated: true, validatedAt: new Date(), cancelled: false });
  if (op === "unvalidate") Object.assign(patch, { validated: false, validatedAt: null, graduatedAt: null });
  if (op === "graduate") {
    if (!e.validated || e.cancelled) done(`/admin/inscriptions/${id}`, "Validez d'abord l'inscription avant de marquer l'apprenant diplômé.", "error");
    const day = str(fd, "graduatedAt", 10);
    Object.assign(patch, { graduatedAt: /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00+01:00`) : new Date(), promotion: str(fd, "promotion", 80) });
  }
  if (op === "ungraduate") Object.assign(patch, { graduatedAt: null });
  if (op === "cancel") Object.assign(patch, { cancelled: true, validated: false });
  if (op === "restore") Object.assign(patch, { cancelled: false });
  const next = { ...e, ...patch };
  const status = computeStatus(next);
  await db.update(s.enrollments).set({ ...patch, status, updatedAt: new Date() }).where(eq(s.enrollments.id, id));
  if (op === "graduate") {
    await notify(db, e.userId, `${e.reference} — Félicitations, vous êtes diplômé(e) !`, `Herman FASHION vous félicite pour l'obtention de votre ${e.diploma || "diplôme"} en ${e.formationTitle}.`, `/espace/inscriptions/${id}`);
  } else if (op !== "ungraduate") {
    const n = statusNotification(status, e.reference, Math.max(0, e.totalDue - e.amountPaid));
    await notify(db, e.userId, n.title, n.body, `/espace/inscriptions/${id}`);
  }
  done(`/admin/inscriptions/${id}`, op === "graduate" ? "Apprenant marqué diplômé." : "Statut mis à jour.");
}

export async function saveEnrollmentNoteAction(fd: FormData) {
  await requireAdmin();
  const id = int(fd, "enrollmentId");
  const db = await getDb();
  const patch: Partial<s.Enrollment> = { adminNote: str(fd, "adminNote", 4000), updatedAt: new Date() };
  const centreId = int(fd, "centreId");
  patch.centreId = centreId || null;
  if (fd.has("durationConfirmed")) patch.durationConfirmed = fd.getAll("durationConfirmed").includes("on");
  await db.update(s.enrollments).set(patch).where(eq(s.enrollments.id, id));
  done(`/admin/inscriptions/${id}`, "Dossier mis à jour.");
}

/* ---------------------------------------------------------------- utilisateurs */
export async function setUserRoleAction(fd: FormData) {
  const admin = await requireAdmin();
  const id = int(fd, "userId");
  const role = str(fd, "role") === "admin" ? "admin" : "apprenant";
  if (id === admin.id && role !== "admin") done("/admin/utilisateurs", "Vous ne pouvez pas retirer vos propres droits.", "error");
  const db = await getDb();
  await db.update(s.users).set({ role }).where(eq(s.users.id, id));
  done(back(fd, "/admin/utilisateurs"), "Rôle mis à jour.");
}

/* ---------------------------------------------------------------- formations & tarifs */
export async function saveFormationAction(fd: FormData) {
  await requireAdmin();
  const id = int(fd, "id");
  const title = str(fd, "title", 140);
  if (title.length < 2) done(back(fd, "/admin/formations"), "Le titre est obligatoire.", "error");
  const db = await getDb();
  const slug = slugify(str(fd, "slug") || title);
  const values = {
    title,
    slug,
    tagline: str(fd, "tagline", 200),
    presentation: str(fd, "presentation"),
    objectives: str(fd, "objectives"),
    skills: str(fd, "skills"),
    content: str(fd, "content"),
    outcomes: str(fd, "outcomes"),
    admission: str(fd, "admission"),
    image: await imageFrom(fd),
    sortOrder: int(fd, "sortOrder"),
    published: bool(fd, "published"),
    featured: bool(fd, "featured"),
    updatedAt: new Date(),
  };
  const clash = await db.select({ id: s.formations.id }).from(s.formations).where(eq(s.formations.slug, slug)).limit(1);
  if (clash.length && clash[0].id !== id) done(back(fd, "/admin/formations"), "Une autre formation utilise déjà cette adresse (slug).", "error");
  let formationId = id;
  if (id) await db.update(s.formations).set(values).where(eq(s.formations.id, id));
  else formationId = (await db.insert(s.formations).values(values).returning())[0].id;
  const planIds = fd.getAll("planIds").map(Number).filter(Boolean);
  await db.delete(s.formationPlans).where(eq(s.formationPlans.formationId, formationId));
  if (planIds.length) await db.insert(s.formationPlans).values(planIds.map((planId) => ({ formationId, planId })));
  done(`/admin/formations/${formationId}`, "Formation enregistrée.");
}

export async function deleteFormationAction(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  await db.delete(s.formations).where(eq(s.formations.id, int(fd, "id")));
  done("/admin/formations", "Formation supprimée.");
}

export async function savePlanAction(fd: FormData) {
  await requireAdmin();
  const id = int(fd, "id");
  const db = await getDb();
  const installments = str(fd, "installments")
    .split(/[+,;]/)
    .map((x) => Number(x.replace(/[^\d]/g, "")))
    .filter((x) => x > 0);
  const price = int(fd, "price");
  const sum = installments.reduce((a, b) => a + b, 0);
  if (installments.length && sum !== price) done("/admin/tarifs", `La somme des tranches (${fcfa(sum)}) doit être égale au prix de la formation (${fcfa(price)}).`, "error");
  const label = str(fd, "label", 120);
  const values = {
    label,
    code: slugify(str(fd, "code") || label),
    durationMonths: int(fd, "durationMonths"),
    price,
    registrationFee: int(fd, "registrationFee"),
    diploma: str(fd, "diploma", 60),
    installments,
    description: str(fd, "description", 2000),
    sortOrder: int(fd, "sortOrder"),
    active: bool(fd, "active"),
  };
  if (!label || price <= 0) done("/admin/tarifs", "Libellé et prix obligatoires.", "error");
  if (id) await db.update(s.plans).set(values).where(eq(s.plans.id, id));
  else await db.insert(s.plans).values(values);
  done("/admin/tarifs", "Grille tarifaire enregistrée. Les inscriptions existantes conservent leur tarif d'origine.");
}

/* ---------------------------------------------------------------- centres */
export async function saveCentreAction(fd: FormData) {
  await requireAdmin();
  const id = int(fd, "id");
  const name = str(fd, "name", 140);
  if (!name) done("/admin/centres", "Le nom est obligatoire.", "error");
  const db = await getDb();
  const values = {
    name,
    slug: slugify(str(fd, "slug") || name),
    address: str(fd, "address", 300),
    city: str(fd, "city", 120),
    description: str(fd, "description", 3000),
    mapQuery: str(fd, "mapQuery", 300),
    image: await imageFrom(fd),
    phone: str(fd, "phone", 60),
    hours: str(fd, "hours", 200),
    sortOrder: int(fd, "sortOrder"),
    published: bool(fd, "published"),
  };
  if (id) await db.update(s.centres).set(values).where(eq(s.centres.id, id));
  else await db.insert(s.centres).values(values);
  done("/admin/centres", "Centre enregistré.");
}

export async function deleteCentreAction(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  await db.delete(s.centres).where(eq(s.centres.id, int(fd, "id")));
  done("/admin/centres", "Centre supprimé.");
}

/* ---------------------------------------------------------------- médias */
export async function uploadMediaAction(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  const category = str(fd, "category", 80) || "Formations";
  const title = str(fd, "title", 200);
  const description = str(fd, "description", 1000);
  if (!files.length) done("/admin/galerie", "Sélectionnez au moins un fichier.", "error");
  try {
    for (const file of files) {
      const url = await saveUpload(file);
      const type = file.type.startsWith("video/") ? "video" : "image";
      await db.insert(s.media).values({ type, url, title, description, category, slot: type === "video" ? str(fd, "slot") || "immersion" : "" });
    }
  } catch (e) {
    done("/admin/galerie", (e as Error).message, "error");
  }
  done("/admin/galerie", `${files.length} média(s) ajouté(s).`);
}

export async function addVideoLinkAction(fd: FormData) {
  await requireAdmin();
  const url = str(fd, "url", 1000);
  if (!/^https?:\/\//.test(url)) done("/admin/galerie", "Lien vidéo invalide.", "error");
  const db = await getDb();
  await db.insert(s.media).values({ type: "video", url, title: str(fd, "title", 200), slot: str(fd, "slot") || "immersion", category: "Vidéos" });
  done("/admin/galerie", "Vidéo ajoutée.");
}

export async function updateMediaAction(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  const id = int(fd, "id");
  if (str(fd, "op") === "delete") {
    await db.delete(s.media).where(eq(s.media.id, id));
    done("/admin/galerie", "Média supprimé.");
  }
  const patch: Partial<s.Media> = { title: str(fd, "title", 200), description: str(fd, "description", 1000), category: str(fd, "category", 80), slot: str(fd, "slot", 40), sortOrder: int(fd, "sortOrder"), published: bool(fd, "published") };
  const file = fd.get("file");
  if (file instanceof File && file.size > 0) {
    try {
      patch.url = await saveUpload(file);
    } catch (e) {
      done("/admin/galerie", (e as Error).message, "error");
    }
  }
  await db.update(s.media).set(patch).where(eq(s.media.id, id));
  done("/admin/galerie", patch.url ? "Photo remplacée." : "Média mis à jour.");
}

/* ---------------------------------------------------------------- contenus simples */
export async function saveTestimonialAction(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  const id = int(fd, "id");
  if (str(fd, "op") === "delete") {
    await db.delete(s.testimonials).where(eq(s.testimonials.id, id));
    done("/admin/temoignages", "Témoignage supprimé.");
  }
  const values = { name: str(fd, "name", 120), role: str(fd, "role", 160), quote: str(fd, "quote", 3000), photo: await imageFrom(fd, "photo"), sortOrder: int(fd, "sortOrder"), published: bool(fd, "published") };
  if (!values.name || !values.quote) done("/admin/temoignages", "Nom et témoignage obligatoires.", "error");
  if (id) await db.update(s.testimonials).set(values).where(eq(s.testimonials.id, id));
  else await db.insert(s.testimonials).values(values);
  done("/admin/temoignages", "Témoignage enregistré.");
}

export async function saveNewsAction(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  const id = int(fd, "id");
  if (str(fd, "op") === "delete") {
    await db.delete(s.news).where(eq(s.news.id, id));
    done("/admin/actualites", "Actualité supprimée.");
  }
  const title = str(fd, "title", 200);
  if (!title) done("/admin/actualites", "Le titre est obligatoire.", "error");
  let slug = slugify(str(fd, "slug") || title);
  const clash = await db.select({ id: s.news.id }).from(s.news).where(eq(s.news.slug, slug)).limit(1);
  if (clash.length && clash[0].id !== id) slug = `${slug}-${Date.now().toString().slice(-4)}`;
  const values = {
    title,
    slug,
    excerpt: str(fd, "excerpt", 500),
    body: str(fd, "body"),
    image: await imageFrom(fd),
    published: bool(fd, "published"),
    publishedAt: str(fd, "publishedAt") ? new Date(str(fd, "publishedAt")) : new Date(),
  };
  if (id) await db.update(s.news).set(values).where(eq(s.news.id, id));
  else await db.insert(s.news).values(values);
  done("/admin/actualites", "Actualité enregistrée.");
}

export async function saveFaqAction(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  const id = int(fd, "id");
  if (str(fd, "op") === "delete") {
    await db.delete(s.faqs).where(eq(s.faqs.id, id));
    done("/admin/faq", "Question supprimée.");
  }
  const values = { question: str(fd, "question", 300), answer: str(fd, "answer", 5000), category: str(fd, "category", 80) || "Général", sortOrder: int(fd, "sortOrder"), published: bool(fd, "published") };
  if (!values.question || !values.answer) done("/admin/faq", "Question et réponse obligatoires.", "error");
  if (id) await db.update(s.faqs).set(values).where(eq(s.faqs.id, id));
  else await db.insert(s.faqs).values(values);
  done("/admin/faq", "Question enregistrée.");
}

/* ---------------------------------------------------------------- messagerie */
export async function adminReplyAction(fd: FormData) {
  const admin = await requireAdmin();
  const id = int(fd, "conversationId");
  const body = str(fd, "body", 4000);
  const db = await getDb();
  const [conv] = await db.select().from(s.conversations).where(eq(s.conversations.id, id)).limit(1);
  if (!conv) done("/admin/messages", "Conversation introuvable.", "error");
  if (body) {
    await db.insert(s.messages).values({ conversationId: id, senderRole: "admin", senderId: admin.id, body });
    await db.update(s.conversations).set({ unreadForUser: true, unreadForAdmin: false, lastMessageAt: new Date() }).where(eq(s.conversations.id, id));
    await notify(db, conv.userId, "Nouvelle réponse du service client", `Objet : ${conv.subject}`, `/espace/messages/${id}`);
  }
  if (str(fd, "op") === "close") await db.update(s.conversations).set({ status: "fermee", unreadForAdmin: false }).where(eq(s.conversations.id, id));
  if (str(fd, "op") === "reopen") await db.update(s.conversations).set({ status: "ouverte" }).where(eq(s.conversations.id, id));
  done(`/admin/messages/${id}`, body ? "Réponse envoyée." : "Conversation mise à jour.");
}

/* ---------------------------------------------------------------- registre des visiteurs */
export async function addVisitorAction(fd: FormData) {
  await requireAdmin();
  const fullName = str(fd, "fullName", 120);
  if (fullName.length < 2) done("/admin/visiteurs", "Indiquez le nom du visiteur.", "error");
  const day = str(fd, "visitedAt", 10);
  const db = await getDb();
  await db.insert(s.visitors).values({
    fullName,
    phone: str(fd, "phone", 40),
    email: str(fd, "email", 160),
    reason: str(fd, "reason", 40) || "information",
    formationInterest: str(fd, "formationInterest", 160),
    centreId: int(fd, "centreId") || null,
    source: str(fd, "source", 40),
    note: str(fd, "note", 1000),
    origin: "accueil",
    visitedAt: /^\d{4}-\d{2}-\d{2}$/.test(day) && day !== new Date().toISOString().slice(0, 10) ? new Date(`${day}T09:00:00+01:00`) : new Date(),
  });
  done(back(fd, "/admin/visiteurs"), "Visite enregistrée.");
}

export async function updateVisitorAction(fd: FormData) {
  await requireAdmin();
  const id = int(fd, "id");
  const db = await getDb();
  if (str(fd, "op") === "delete") {
    await db.delete(s.visitors).where(eq(s.visitors.id, id));
    done(back(fd, "/admin/visiteurs"), "Visite supprimée.");
  }
  await db.update(s.visitors).set({ followUp: str(fd, "followUp", 20) || "nouveau", note: str(fd, "note", 1000) }).where(eq(s.visitors.id, id));
  done(back(fd, "/admin/visiteurs"), "Suivi mis à jour.");
}

/* ---------------------------------------------------------------- images du site */
async function setSetting(key: string, value: string) {
  const db = await getDb();
  await db.insert(s.settings).values({ key, value }).onConflictDoUpdate({ target: s.settings.key, set: { value } });
}

export async function saveSiteImageAction(fd: FormData) {
  await requireAdmin();
  const key = str(fd, "key", 80);
  const slot = SITE_IMAGES.find((x) => x.key === key);
  if (!slot) done("/admin/images", "Emplacement inconnu.", "error");
  if (str(fd, "op") === "reset") {
    await setSetting(`img_${key}`, "");
    await setSetting(`img_${key}_alt`, "");
    done(`/admin/images#${key}`, "Photo d'origine remise en place.");
  }
  let url = "";
  const file = fd.get("file");
  if (file instanceof File && file.size > 0) {
    if (!file.type.startsWith("image/")) done(`/admin/images#${key}`, "Choisissez une image (JPG, PNG, WebP…).", "error");
    try {
      url = await saveUpload(file);
    } catch (e) {
      done(`/admin/images#${key}`, (e as Error).message, "error");
    }
  } else {
    const pick = str(fd, "pick", 1000);
    if (pick && (pick.startsWith("/") || /^https:\/\//.test(pick))) url = pick;
  }
  if (url) await setSetting(`img_${key}`, url);
  await setSetting(`img_${key}_alt`, str(fd, "alt", 300));
  done(`/admin/images#${key}`, url ? "Image remplacée." : "Description enregistrée.");
}

/* ---------------------------------------------------------------- paramètres */
export async function saveSettingsAction(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  const logo = fd.get("logo_urlFile");
  if (logo instanceof File && logo.size > 0) {
    try {
      fd.set("logo_url", await saveUpload(logo));
    } catch (e) {
      done("/admin/contenus", (e as Error).message, "error");
    }
  }
  for (const [key, value] of fd.entries()) {
    if (key.startsWith("$") || key.startsWith("_") || typeof value !== "string") continue;
    await db
      .insert(s.settings)
      .values({ key, value: value.trim() })
      .onConflictDoUpdate({ target: s.settings.key, set: { value: value.trim() } });
  }
  done(back(fd, "/admin/contenus"), "Contenus enregistrés.");
}

export async function resetPasswordAction(fd: FormData) {
  await requireAdmin();
  const id = int(fd, "userId");
  const bcrypt = (await import("bcryptjs")).default;
  const crypto = await import("node:crypto");
  const temp = `HF-${crypto.randomBytes(4).toString("hex")}`;
  const db = await getDb();
  await db.update(s.users).set({ passwordHash: await bcrypt.hash(temp, 10) }).where(eq(s.users.id, id));
  done("/admin/utilisateurs", `Mot de passe provisoire : ${temp} — communiquez-le à l'utilisateur, qui pourra le modifier dans son profil.`);
}

/* ---------------------------------------------------------------- captures de paiement */
export async function reviewPaymentProofAction(fd: FormData) {
  const admin = await requireAdmin();
  const id = int(fd, "proofId");
  const op = str(fd, "op");
  const db = await getDb();
  const [p] = await db.select().from(s.paymentProofs).where(eq(s.paymentProofs.id, id)).limit(1);
  if (!p) done("/admin/inscriptions", "Capture introuvable.", "error");
  const path = `/admin/inscriptions/${p.enrollmentId}#captures`;
  if (p.status !== "en_attente") done(path, "Cette capture a déjà été traitée.", "error");
  const [e] = await db.select().from(s.enrollments).where(eq(s.enrollments.id, p.enrollmentId)).limit(1);
  if (!e) done("/admin/inscriptions", "Inscription introuvable.", "error");
  if (op === "refuse") {
    const why = str(fd, "adminNote", 500);
    await db.update(s.paymentProofs).set({ status: "refusee", adminNote: why, reviewedById: admin.id, reviewedAt: new Date() }).where(eq(s.paymentProofs.id, id));
    await notify(db, e.userId, "Capture de paiement non validée", `Votre capture de ${fcfa(p.amount)} pour ${e.reference} n'a pas pu être validée.${why ? ` Motif : ${why}` : ""} Contactez l'administration ou envoyez une nouvelle capture.`, `/espace/inscriptions/${e.id}`);
    done(path, "Capture refusée, l'apprenante est prévenue.");
  }
  const amount = int(fd, "amount") || p.amount;
  if (amount <= 0) done(path, "Montant invalide.", "error");
  const [pay] = await db
    .insert(s.payments)
    .values({ enrollmentId: e.id, amount, method: p.method === "mtn_momo" || p.method === "orange_money" ? p.method : "especes", label: str(fd, "label", 200) || "Paiement Mobile Money", reference: p.reference, note: `Capture n° ${p.id}`, receivedAt: p.createdAt, recordedById: admin.id })
    .returning();
  await db.update(s.paymentProofs).set({ status: "acceptee", amount, paymentId: pay.id, reviewedById: admin.id, reviewedAt: new Date() }).where(eq(s.paymentProofs.id, id));
  const r = await recomputeEnrollment(db, e.id);
  const remaining = r ? Math.max(0, r.after.totalDue - r.after.amountPaid) : 0;
  await notify(db, e.userId, `Paiement confirmé — ${fcfa(amount)}`, `Votre paiement Mobile Money pour ${e.reference} est confirmé.${remaining > 0 ? ` Reste à régler : ${fcfa(remaining)}.` : " Votre formation est entièrement réglée."}`, `/espace/inscriptions/${e.id}`);
  done(path, `Capture acceptée : paiement de ${fcfa(amount)} enregistré.`);
}
