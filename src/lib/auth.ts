import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { appSecrets, users, type User } from "@/db/schema";

export const SESSION_COOKIE = "hf_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 jours

/**
 * Clé de signature des sessions.
 * - AUTH_SECRET si elle est définie dans l'hébergeur ;
 * - sinon une clé aléatoire générée une seule fois au premier démarrage et conservée dans la base
 *   (table app_secrets, jamais affichée), pour qu'aucune clé n'ait à être saisie à la main.
 */
const gs = globalThis as unknown as { __hfAuthKey?: Promise<Uint8Array> };
function secret(): Promise<Uint8Array> {
  const env = process.env.AUTH_SECRET;
  if (env && env.length >= 32) return Promise.resolve(new TextEncoder().encode(env));
  gs.__hfAuthKey ??= (async () => {
    const db = await getDb();
    const crypto = await import("node:crypto");
    await db.insert(appSecrets).values({ key: "auth_secret", value: crypto.randomBytes(48).toString("base64url") }).onConflictDoNothing();
    const [row] = await db.select().from(appSecrets).where(eq(appSecrets.key, "auth_secret")).limit(1);
    return new TextEncoder().encode(row.value);
  })().catch((err) => {
    gs.__hfAuthKey = undefined;
    throw err;
  });
  return gs.__hfAuthKey;
}

export type Session = { uid: number; role: string };

export async function createSession(user: Pick<User, "id" | "role">) {
  const token = await new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(await secret());
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, await secret());
    return { uid: Number(payload.sub), role: String(payload.role || "apprenant") };
  } catch {
    return null;
  }
}

/** Utilisateur courant, relu en base (le rôle fait foi depuis la base, pas depuis le jeton). */
export async function getCurrentUser(): Promise<User | null> {
  const session = await getSession();
  if (!session) return null;
  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.id, session.uid)).limit(1);
  return user && user.active ? user : null;
}

export async function requireUser(next = "/espace"): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(`/connexion?next=${encodeURIComponent(next)}`);
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(`/connexion?next=/admin`);
  if (user.role !== "admin") redirect(user.role === "caissiere" ? "/caisse" : "/espace");
  return user;
}

/** Caisse du salon : réservée aux caissières et aux administrateurs. */
export async function requireCaisse(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(`/connexion?next=/caisse`);
  if (user.role !== "caissiere" && user.role !== "admin") redirect("/espace");
  return user;
}

export function homeFor(role: string) {
  return role === "admin" ? "/admin" : role === "caissiere" ? "/caisse" : "/espace";
}
