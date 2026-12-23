import type { MetadataRoute } from "next";

/** Rend le site installable comme une application (Android : « Installer l'appli »). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Herman Fashion",
    short_name: "Herman Fashion",
    description: "Centre de formation aux métiers de la beauté à Douala : formations, inscriptions, paiements et salon.",
    lang: "fr",
    start_url: "/?source=appli",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#f47a20",
    categories: ["education", "lifestyle", "beauty"],
    icons: [
      { src: "/app/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Formations", url: "/formations", icons: [{ src: "/app/icon-192.png", sizes: "192x192" }] },
      { name: "Mon espace", url: "/espace", icons: [{ src: "/app/icon-192.png", sizes: "192x192" }] },
      { name: "Caisse du salon", url: "/caisse", icons: [{ src: "/app/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
