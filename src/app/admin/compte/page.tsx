import { KeyRound, Mail, Smartphone } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { EmailForm, PasswordForm } from "@/components/forms";
import { InstallAppCard } from "@/components/AppInstall";
import { NotificationSettings } from "@/components/AlertSound";

export const metadata = { title: "Mon compte" };

export default async function MonCompte() {
  const admin = await requireAdmin();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">Mon compte</p>
        <h1 className="mt-1 font-display text-4xl">E-mail et mot de passe</h1>
        <p className="mt-2 text-sm text-ink-soft">Changez ici l&apos;adresse e-mail et le mot de passe avec lesquels vous vous connectez à l&apos;administration.</p>
      </div>
      <div className="card p-6 md:p-8">
        <h2 className="flex items-center gap-2 font-display text-2xl"><Mail className="h-5 w-5 text-brand-600" /> Adresse e-mail</h2>
        <div className="mt-6"><EmailForm email={admin.email} /></div>
      </div>
      <div className="card p-6 md:p-8">
        <h2 className="flex items-center gap-2 font-display text-2xl"><KeyRound className="h-5 w-5 text-brand-600" /> Mot de passe</h2>
        <div className="mt-6"><PasswordForm /></div>
      </div>
      <div id="notifications" className="card p-6 md:p-8">
        <h2 className="font-display text-2xl">Notifications sonores</h2>
        <p className="mt-2 text-sm text-ink-soft">Le téléphone sonne à chaque nouvelle inscription, capture de paiement, cliente du salon, visiteur ou message.</p>
        <div className="mt-5"><NotificationSettings /></div>
      </div>
      <div id="appli" className="card p-6 md:p-8">
        <h2 className="flex items-center gap-2 font-display text-2xl"><Smartphone className="h-5 w-5 text-brand-600" /> Application</h2>
        <div className="mt-6"><InstallAppCard variant="admin" /></div>
      </div>
    </div>
  );
}
