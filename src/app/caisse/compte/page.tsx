import { requireCaisse } from "@/lib/auth";
import { PasswordForm } from "@/components/forms";
import { InstallAppCard } from "@/components/AppInstall";

export const metadata = { title: "Mon compte" };

export default async function CaisseCompte() {
  const user = await requireCaisse();
  return (
    <div className="space-y-6">
      <h1 className="font-display text-4xl">Mon compte</h1>
      <div className="card p-6">
        <p className="text-sm text-ink-soft">Identifiant de connexion : <strong>{user.email}</strong></p>
      </div>
      <div className="card p-6">
        <h2 className="font-display text-2xl">Changer mon mot de passe</h2>
        <div className="mt-5"><PasswordForm /></div>
      </div>
      <div className="card p-6">
        <h2 className="font-display text-2xl">Application</h2>
        <div className="mt-5"><InstallAppCard /></div>
      </div>
    </div>
  );
}
