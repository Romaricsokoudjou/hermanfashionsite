import { whatsappLink } from "@/lib/format";
import { Monogram } from "./Logo";

/**
 * Bouton WhatsApp flottant aux couleurs de Herman FASHION : l'emblème de l'établissement
 * avec une pastille WhatsApp. Il n'apparaît qu'une fois le numéro saisi dans
 * Administration → Contenus & coordonnées.
 */
export function WhatsAppButton({ number, logo }: { number: string; logo?: string }) {
  const href = whatsappLink(number, "Bonjour Herman FASHION, je souhaite avoir des informations sur vos formations.");
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Écrire à Herman FASHION sur WhatsApp"
      className="group fixed bottom-24 right-4 z-40 flex items-center gap-3 md:bottom-7 md:right-7"
    >
      <span className="pointer-events-none hidden whitespace-nowrap rounded-full bg-night px-4 py-2 text-xs font-semibold text-white shadow-lift transition-opacity sm:block sm:opacity-0 sm:group-hover:opacity-100">
        Écrivez-nous sur WhatsApp
      </span>
      <span className="relative flex h-[60px] w-[60px] items-center justify-center rounded-full bg-white shadow-[0_16px_34px_-12px_rgba(37,211,102,.75)] ring-2 ring-[#25D366] transition-transform duration-300 group-hover:-translate-y-1">
        <span className="absolute inset-0 rounded-full ring-2 ring-[#25D366]/50 motion-safe:animate-ping" aria-hidden />
        <Monogram src={logo} className="h-10 w-10" />
        <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#25D366] text-white ring-2 ring-white" aria-hidden>
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15l-1.3 4.8 5-1.3A10 10 0 1 0 12 2zm4.5 12.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z" /></svg>
        </span>
      </span>
    </a>
  );
}
