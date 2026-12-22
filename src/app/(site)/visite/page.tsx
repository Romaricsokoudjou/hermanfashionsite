import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheckBig } from "lucide-react";
import { getCentres, getFormations, getSettings } from "@/lib/data";
import { siteImage } from "@/lib/site-images";
import { VISIT_REASONS, VISIT_SOURCES } from "@/lib/visitors";
import { registerVisitAction } from "@/app/actions/visitors";
import { AuthShell } from "@/components/AuthShell";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata: Metadata = {
  title: "Bienvenue — registre des visiteurs",
  description: "Enregistrez votre visite chez Herman FASHION en quelques secondes, sans créer de compte.",
  robots: { index: false },
};

export default async function VisitePage({ searchParams }: { searchParams: Promise<{ merci?: string; erreur?: string; centre?: string }> }) {
  const { merci, erreur, centre } = await searchParams;
  const [settings, centres, formations] = await Promise.all([getSettings(), getCentres(), getFormations()]);
  const img = siteImage(settings, "visite_side");

  if (merci) {
    const name = merci !== "1" ? merci.slice(0, 40) : "";
    return (
      <AuthShell title={<>Merci{name ? ` ${name}` : ""}, <em className="text-brand-600">bienvenue</em> !</>} text="Votre visite est enregistrée. Un membre de l'équipe Herman FASHION va vous recevoir." image={img.src} imageAlt={img.alt}>
        <div className="text-center">
          <CircleCheckBig className="mx-auto h-12 w-12 text-emerald-600" aria-hidden />
          <p className="mt-4 text-ink-soft">En attendant, découvrez nos formations et nos tarifs.</p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/formations" className="btn btn-primary">Voir les formations</Link>
            <Link href="/tarifs" className="btn btn-ghost">Tarifs et modalités</Link>
          </div>
        </div>
      </AuthShell>
    );
  }

  const field = "field !min-h-[3rem]";
  return (
    <AuthShell title={<>Bienvenue chez <em className="text-brand-600">Herman FASHION</em></>} text="Enregistrez votre visite en 20 secondes, sans créer de compte. Vos coordonnées servent uniquement à vous recontacter." image={img.src} imageAlt={img.alt}>
      <form action={registerVisitAction} className="space-y-5">
        {erreur && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{erreur}</p>}
        <div className="hidden" aria-hidden>
          <label htmlFor="website">Ne pas remplir</label>
          <input id="website" name="website" tabIndex={-1} autoComplete="off" />
        </div>
        <div>
          <label className="field-label" htmlFor="fullName">Nom et prénom *</label>
          <input id="fullName" name="fullName" required minLength={2} autoComplete="name" className={field} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="phone">Téléphone *</label>
            <input id="phone" name="phone" type="tel" required inputMode="tel" autoComplete="tel" placeholder="6XX XX XX XX" className={field} />
          </div>
          <div>
            <label className="field-label" htmlFor="email">E-mail (facultatif)</label>
            <input id="email" name="email" type="email" autoComplete="email" className={field} />
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="reason">Motif de votre visite *</label>
          <select id="reason" name="reason" required defaultValue="information" className={field}>
            {Object.entries(VISIT_REASONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="formationInterest">Formation qui vous intéresse</label>
            <select id="formationInterest" name="formationInterest" defaultValue="" className={field}>
              <option value="">— Pas encore décidé —</option>
              {formations.map((f) => <option key={f.id} value={f.title}>{f.title}</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="centreId">Centre</label>
            <select id="centreId" name="centreId" defaultValue={centres.find((c) => c.slug === centre)?.id ?? ""} className={field}>
              <option value="">— Choisir —</option>
              {centres.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="source">Comment nous avez-vous connus ?</label>
          <select id="source" name="source" defaultValue="" className={field}>
            <option value="">— Choisir —</option>
            {Object.entries(VISIT_SOURCES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <SubmitButton className="w-full" pendingText="Enregistrement…">J&apos;enregistre ma visite</SubmitButton>
      </form>
    </AuthShell>
  );
}
