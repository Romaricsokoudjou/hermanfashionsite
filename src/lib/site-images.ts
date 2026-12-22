/**
 * Emplacements d'images et textes de la bannière, modifiables depuis
 * Administration → Images du site, sans toucher au code.
 *
 * Stockage : table `settings`
 *   img_<clé>      → adresse de l'image choisie (vide = photo d'origine)
 *   img_<clé>_alt  → description de l'image (vide = description d'origine)
 *   hero_*         → textes de la bannière d'accueil (vide = texte d'origine)
 */

export type SiteImageSlot = { key: string; label: string; where: string; src: string; alt: string };

export const SITE_IMAGES: SiteImageSlot[] = [
  { key: "home_hero_main", label: "Bannière d'accueil — grande photo", where: "Accueil, en haut", src: "/images/photos/hf-6334.webp", alt: "Apprenantes de Herman FASHION en séance de travaux pratiques" },
  { key: "home_hero_small", label: "Bannière d'accueil — petite photo", where: "Accueil, en haut", src: "/images/photos/hf-6249.webp", alt: "Apprenantes en salle de cours" },
  { key: "home_about", label: "Présentation de l'établissement", where: "Accueil, 2e section", src: "/images/photos/hf-6285.webp", alt: "Une formatrice de Herman FASHION en cours avec ses apprenantes" },
  { key: "etablissement_hero", label: "Page Établissement — bannière", where: "Établissement", src: "/images/photos/hf-6254.webp", alt: "Une salle de cours de Herman FASHION" },
  { key: "formations_hero", label: "Page Formations — bannière", where: "Nos formations", src: "/images/photos/hf-6337.webp", alt: "Séance de travaux pratiques en onglerie" },
  { key: "connexion_side", label: "Page Connexion", where: "Connexion", src: "/images/photos/hf-6240.webp", alt: "Apprenantes de Herman FASHION" },
  { key: "inscription_side", label: "Page Créer un compte", where: "Créer un compte", src: "/images/photos/hf-6338.webp", alt: "Apprenante de Herman FASHION en travaux pratiques" },
  { key: "visite_side", label: "Page Registre des visiteurs", where: "Bienvenue (QR code d'accueil)", src: "/images/photos/hf-6302.webp", alt: "Les apprenantes de Herman FASHION" },
  { key: "share", label: "Image de partage (WhatsApp, Facebook…)", where: "Aperçu quand on partage le lien du site", src: "/images/photos/hf-6334.webp", alt: "Herman FASHION" },
];

export const HERO_TEXTS = {
  hero_eyebrow: { label: "Petit titre au-dessus", value: "Centre de formation professionnelle · Douala" },
  hero_title: { label: "Grand titre (mettez entre *étoiles* le mot en couleur, et passez à la ligne pour une 2e ligne)", value: "Révélez votre *talent*.\nConstruisez votre avenir." },
  hero_text: { label: "Texte sous le titre", value: "Herman FASHION vous accompagne dans l'apprentissage des métiers de la beauté et du bien-être grâce à des formations professionnelles, pratiques et adaptées aux exigences du marché." },
  hero_cta_primary: { label: "Bouton principal", value: "Découvrir nos formations" },
  hero_cta_secondary: { label: "Bouton secondaire", value: "Rejoindre Herman FASHION" },
  hero_badge_title: { label: "Étiquette flottante — titre", value: "Inscription" },
  hero_badge_value: { label: "Étiquette flottante — montant ou info", value: "10 000 FCFA" },
  hero_badge_text: { label: "Étiquette flottante — détail", value: "Frais d'inscription et polo inclus" },
} as const;

export type HeroKey = keyof typeof HERO_TEXTS;

export function siteImage(settings: Record<string, string>, key: string) {
  const slot = SITE_IMAGES.find((s) => s.key === key);
  return {
    src: settings[`img_${key}`] || slot?.src || "",
    alt: settings[`img_${key}_alt`] || slot?.alt || "Herman FASHION",
    custom: Boolean(settings[`img_${key}`]),
  };
}

export function heroText(settings: Record<string, string>, key: HeroKey) {
  return settings[key] || HERO_TEXTS[key].value;
}

/** Découpe « Révélez votre *talent*. » en morceaux pour mettre en couleur le texte entre étoiles. */
export function emphasisParts(line: string) {
  return line.split(/(\*[^*]+\*)/g).filter(Boolean).map((part) => (part.startsWith("*") && part.endsWith("*") ? { text: part.slice(1, -1), em: true } : { text: part, em: false }));
}
