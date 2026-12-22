import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AuthShell } from "@/components/AuthShell";
import { getSettings } from "@/lib/data";
import { siteImage } from "@/lib/site-images";
import { RegisterForm } from "@/components/forms";

export const metadata: Metadata = { title: "Créer mon compte", description: "Créez gratuitement votre compte Herman FASHION pour vous inscrire à une formation." };

export default async function InscriptionPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(next && next.startsWith("/") ? next : "/espace");
  const settings = await getSettings();
  return (
    <AuthShell title={<>Rejoignez <em className="text-brand-600">Herman FASHION</em></>} text="Création de compte gratuite. Vous pourrez ensuite choisir votre formation et soumettre votre demande d'inscription." image={siteImage(settings, "inscription_side").src} imageAlt={siteImage(settings, "inscription_side").alt}>
      <RegisterForm next={next || "/espace/inscriptions/nouvelle"} />
    </AuthShell>
  );
}
