/** Libellés du registre des visiteurs (partagés entre le formulaire public, l'administration et les rapports). */
export const VISIT_REASONS: Record<string, string> = {
  information: "Me renseigner sur une formation",
  inscription: "M'inscrire à une formation",
  paiement: "Payer une tranche",
  rendez_vous: "J'ai un rendez-vous",
  prestation: "Client : prestation beauté",
  autre: "Autre",
};

export const VISIT_SOURCES: Record<string, string> = {
  bouche_a_oreille: "Bouche-à-oreille",
  facebook: "Facebook",
  tiktok: "TikTok",
  whatsapp: "WhatsApp",
  passage: "En passant devant le centre",
  site: "Site internet",
  ancien: "Je suis déjà apprenant(e)",
  autre: "Autre",
};

export const FOLLOW_UPS: Record<string, string> = {
  nouveau: "Nouveau",
  rappele: "Rappelé",
  inscrit: "Inscrit",
  sans_suite: "Sans suite",
};

export const VISIT_ORIGINS: Record<string, string> = { qr: "QR code / site", accueil: "Saisi à l'accueil" };
