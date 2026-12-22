import "server-only";
import { headers } from "next/headers";

/** Adresse publique du site : celle configurée, sinon celle par laquelle on consulte la page. */
export async function siteUrl() {
  const fixed = process.env.NEXT_PUBLIC_SITE_URL;
  if (fixed && !fixed.includes("localhost")) return fixed.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
