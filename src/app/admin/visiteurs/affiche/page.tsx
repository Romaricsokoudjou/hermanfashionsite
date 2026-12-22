import Link from "next/link";
import QRCode from "qrcode";
import { ArrowLeft } from "lucide-react";
import { getCentres, getSettings } from "@/lib/data";
import { siteUrl } from "@/lib/site-url";
import { FullLogo } from "@/components/Logo";
import { PrintButton } from "@/components/PrintButton";

export const metadata = { title: "Affiche QR code" };

export default async function AfficheVisite({ searchParams }: { searchParams: Promise<{ centre?: string }> }) {
  const { centre } = await searchParams;
  const [settings, centres] = await Promise.all([getSettings(), getCentres()]);
  const c = centres.find((x) => x.slug === centre);
  const url = `${await siteUrl()}/visite${c ? `?centre=${c.slug}` : ""}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#24201D", light: "#FFFFFF" } });

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/admin/visiteurs" className="inline-flex items-center gap-2 text-sm text-ink-soft hover:text-brand-700"><ArrowLeft className="h-4 w-4" /> Registre des visiteurs</Link>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/visiteurs/affiche" className={`btn btn-sm ${!c ? "btn-dark" : "btn-ghost"}`}>Tous les centres</Link>
          {centres.map((x) => (
            <Link key={x.id} href={`/admin/visiteurs/affiche?centre=${x.slug}`} className={`btn btn-sm ${c?.id === x.id ? "btn-dark" : "btn-ghost"}`}>{x.name}</Link>
          ))}
          <PrintButton />
        </div>
      </div>

      <div className="mx-auto max-w-[680px] rounded-[2rem] border border-line bg-white p-10 text-center shadow-soft print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <FullLogo className="mx-auto w-28" />
        <h1 className="mt-6 font-display text-5xl leading-tight text-ink">Bienvenue chez Herman FASHION</h1>
        <p className="mt-3 text-lg text-ink-soft">Scannez ce code avec l&apos;appareil photo de votre téléphone pour enregistrer votre visite.</p>
        <div className="mx-auto mt-8 w-full max-w-[360px] [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="mt-6 break-all text-sm font-semibold text-brand-700">{url}</p>
        {c && <p className="mt-2 text-sm text-ink-mute">{c.name}</p>}
        <p className="mt-6 text-sm text-ink-mute">Sans création de compte · 20 secondes{settings.whatsapp ? ` · WhatsApp ${settings.whatsapp}` : ""}</p>
      </div>
    </div>
  );
}
