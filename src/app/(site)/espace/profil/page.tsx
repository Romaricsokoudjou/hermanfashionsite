import { requireUser } from "@/lib/auth";
import { ProfileForm, PasswordForm } from "@/components/forms";
import { InstallAppCard } from "@/components/AppInstall";
import { NotificationSettings } from "@/components/AlertSound";

export const metadata = { title: "Mon profil" };

export default async function Profil() {
  const user = await requireUser();
  return (
    <div className="space-y-6">
      <h1 className="font-display text-4xl">Mon profil</h1>
      <div className="card p-6 md:p-8">
        <h2 className="font-display text-2xl">Informations personnelles</h2>
        <div className="mt-6"><ProfileForm user={{ lastName: user.lastName, firstName: user.firstName, phone: user.phone, country: user.country, city: user.city, email: user.email }} /></div>
      </div>
      <div className="card p-6 md:p-8">
        <h2 className="font-display text-2xl">Sécurité</h2>
        <div className="mt-6"><PasswordForm /></div>
      </div>
      <div id="notifications" className="card p-6 md:p-8">
        <h2 className="font-display text-2xl">Notifications sonores</h2>
        <p className="mt-2 text-sm text-ink-soft">Le téléphone sonne quand votre inscription avance : paiement confirmé, validation, réponse de l&apos;administration.</p>
        <div className="mt-5"><NotificationSettings /></div>
      </div>
      <div id="appli" className="card p-6 md:p-8">
        <h2 className="font-display text-2xl">Application</h2>
        <div className="mt-6"><InstallAppCard /></div>
      </div>
    </div>
  );
}
