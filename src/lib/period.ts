/**
 * Périodes de filtrage des statistiques, calculées à l'heure de Douala (UTC+1, sans heure d'été).
 */
const OFFSET_MS = 60 * 60 * 1000;

export const PERIODS: Record<string, string> = {
  jour: "Aujourd'hui",
  semaine: "7 derniers jours",
  mois: "Ce mois-ci",
  mois_precedent: "Le mois dernier",
  annee: "Cette année",
  tout: "Depuis le début",
};

export type Period = { key: string; label: string; from: Date | null; to: Date | null };

/** Date « locale Douala » (année, mois, jour) → instant UTC du début de ce jour à Douala. */
function doualaStart(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m, d) - OFFSET_MS);
}

export function resolvePeriod(key?: string, month?: string): Period {
  const nowLocal = new Date(Date.now() + OFFSET_MS);
  const y = nowLocal.getUTCFullYear();
  const m = nowLocal.getUTCMonth();
  const d = nowLocal.getUTCDate();
  // Mois précis « AAAA-MM »
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const [yy, mm] = month.split("-").map(Number);
    const from = doualaStart(yy, mm - 1, 1);
    const to = doualaStart(yy, mm, 1);
    const label = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(yy, mm - 1, 1)));
    return { key: `mois:${month}`, label: label.charAt(0).toUpperCase() + label.slice(1), from, to };
  }
  const k = key && key in PERIODS ? key : "mois";
  switch (k) {
    case "jour":
      return { key: k, label: PERIODS[k], from: doualaStart(y, m, d), to: null };
    case "semaine":
      return { key: k, label: PERIODS[k], from: doualaStart(y, m, d - 6), to: null };
    case "mois_precedent":
      return { key: k, label: PERIODS[k], from: doualaStart(y, m - 1, 1), to: doualaStart(y, m, 1) };
    case "annee":
      return { key: k, label: PERIODS[k], from: doualaStart(y, 0, 1), to: null };
    case "tout":
      return { key: k, label: PERIODS[k], from: null, to: null };
    default:
      return { key: "mois", label: PERIODS.mois, from: doualaStart(y, m, 1), to: null };
  }
}

/** Les 12 derniers mois au format AAAA-MM, du plus récent au plus ancien. */
export function lastMonths(n = 12) {
  const nowLocal = new Date(Date.now() + OFFSET_MS);
  const out: { value: string; label: string }[] = [];
  for (let i = 0; i < n; i++) {
    const dt = new Date(Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth() - i, 1));
    const value = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    const label = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(dt);
    out.push({ value, label: label.charAt(0).toUpperCase() + label.slice(1) });
  }
  return out;
}

/** Date du jour à Douala, au format AAAA-MM-JJ (pour pré-remplir un champ date). */
export function todayDouala() {
  return new Date(Date.now() + OFFSET_MS).toISOString().slice(0, 10);
}
