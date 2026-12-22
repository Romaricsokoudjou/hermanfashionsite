import { Download } from "lucide-react";
import { getSettings } from "@/lib/data";
import { fcfa } from "@/lib/format";
import { lastMonths, PERIODS, resolvePeriod } from "@/lib/period";
import { computeRecap, promptForAI, writtenReport } from "@/lib/stats";
import { AdminHeader, Kpi, Panel } from "@/components/admin-ui";
import { CopyButton } from "@/components/CopyButton";

export const metadata = { title: "Rapports" };

export default async function AdminRapports({ searchParams }: { searchParams: Promise<{ p?: string; m?: string; sel?: string }> }) {
  const raw = await searchParams;
  const sp = { p: raw.sel?.startsWith("p:") ? raw.sel.slice(2) : raw.p, m: raw.sel?.startsWith("m:") ? raw.sel.slice(2) : raw.sel ? undefined : raw.m };
  const period = resolvePeriod(sp.p, sp.m);
  const [recap, settings] = await Promise.all([computeRecap(period), getSettings()]);
  const name = settings.site_name || "Herman FASHION";
  const report = writtenReport(recap, name);
  const prompt = promptForAI(recap, name);
  const qs = sp.m ? `m=${encodeURIComponent(sp.m)}` : `p=${encodeURIComponent(period.key)}`;
  const selected = sp.m ? `m:${sp.m}` : `p:${period.key}`;

  return (
    <div>
      <AdminHeader title="Rapports" text="Le récapitulatif chiffré de votre établissement, prêt à lire, à copier ou à confier à une intelligence artificielle pour un rapport détaillé.">
        <a href={`/admin/rapports/donnees?${qs}`} className="btn btn-ghost btn-sm"><Download className="h-4 w-4" /> Données (fichier)</a>
      </AdminHeader>

      <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
        <div>
          <label className="field-label" htmlFor="periode">Période</label>
          <select id="periode" name="sel" defaultValue={selected} className="field !min-h-[2.75rem] !py-2 text-sm">
            <optgroup label="Périodes">
              {Object.entries(PERIODS).map(([k, l]) => <option key={k} value={`p:${k}`}>{l}</option>)}
            </optgroup>
            <optgroup label="Mois précis">
              {lastMonths(12).map((m) => <option key={m.value} value={`m:${m.value}`}>{m.label}</option>)}
            </optgroup>
          </select>
        </div>
        <button type="submit" className="btn btn-dark btn-sm">Afficher</button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Visiteurs" value={String(recap.visiteurs.total)} tone="brand" hint={period.label} />
        <Kpi label="Demandes d'inscription" value={String(recap.inscriptions.demandes)} hint={`${recap.inscriptions.validees} validée(s)`} />
        <Kpi label="Diplômés" value={String(recap.inscriptions.diplomes)} hint={`${recap.situation_actuelle.diplomes_au_total} au total`} />
        <Kpi label="Encaissé" value={fcfa(recap.finances.encaisse_fcfa)} tone="dark" hint={`reste à percevoir : ${fcfa(recap.situation_actuelle.reste_a_percevoir_fcfa)}`} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Panel title={`Rapport — ${period.label}`} actions={<CopyButton text={report} label="Copier le rapport" />}>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink">{report}</pre>
        </Panel>
        <div className="space-y-6">
          <Panel title="Rapport détaillé par une IA">
            <p className="text-sm leading-relaxed text-ink-soft">
              Appuyez sur le bouton, puis collez le texte dans ChatGPT, Claude ou Gemini : l&apos;IA reçoit toutes vos données de la période et rédige un rapport clair avec des actions à mener.
            </p>
            <div className="mt-4"><CopyButton text={prompt} label="Copier pour une IA" className="btn btn-dark btn-sm" /></div>
          </Panel>
          {recap.par_formation.length > 0 && (
            <Panel title="Par formation">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-sm">
                  <thead className="text-left text-xs uppercase tracking-wider text-ink-mute">
                    <tr><th className="pb-2">Formation</th><th className="pb-2">Demandes</th><th className="pb-2">En formation</th><th className="pb-2">Diplômés</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {recap.par_formation.map((f) => (
                      <tr key={f.formation}><td className="py-2 pr-2">{f.formation}</td><td>{f.demandes}</td><td>{f.en_formation}</td><td>{f.diplomes}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
