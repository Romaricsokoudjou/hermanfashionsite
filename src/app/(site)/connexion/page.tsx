import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AuthShell } from "@/components/AuthShell";
import { getSettings } from "@/lib/data";
import { siteImage } from "@/lib/site-images";
import { LoginForm } from "@/components/forms";

export const metadata: Metadata = { title: "Connexion", robots: { index: false } };

export default async function ConnexionPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(next && next.startsWith("/") ? next : user.role === "admin" ? "/admin" : "/espace");
  const context = next?.includes("inscriptions/nouvelle") ? "Connectez-vous pour poursuivre votre inscription à la formation choisie." : "Accédez à votre espace personnel : inscriptions, paiements et messages.";
  const settings = await getSettings();
  return (
    <AuthShell title={<>Bon retour <em className="text-brand-600">parmi nous</em></>} text={context} image={siteImage(settings, "connexion_side").src} imageAlt={siteImage(settings, "connexion_side").alt}>
      <LoginForm next={next} />
    </AuthShell>
  );
}
