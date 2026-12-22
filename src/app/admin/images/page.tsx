import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { media } from "@/db/schema";
import { getSettings } from "@/lib/data";
import { HERO_TEXTS, SITE_IMAGES, siteImage, type HeroKey } from "@/lib/site-images";
import { saveSettingsAction, saveSiteImageAction } from "@/app/actions/admin";
import { AdminHeader, Area, Input, Panel } from "@/components/admin-ui";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Images du site" };

export default async function AdminImages() {
  const db = await getDb();
  const [settings, gallery] = await Promise.all([
    getSettings(),
    db.select({ url: media.url, title: media.title }).from(media).where(eq(media.type, "image")).orderBy(asc(media.sortOrder), desc(media.id)),
  ]);

  return (
    <div>
      <AdminHeader
        title="Images du site"
        text="Chaque emplacement du site est listé ici. Remplacez une photo depuis votre téléphone ou choisissez-la dans la galerie, puis écrivez sa description (elle aide Google et les personnes malvoyantes)."
      />

      <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
        {SITE_IMAGES.map((slot) => {
          const img = siteImage(settings, slot.key);
          return (
            <form key={slot.key} id={slot.key} action={saveSiteImageAction} encType="multipart/form-data" className="scroll-mt-24 overflow-hidden rounded-2xl border border-line bg-white shadow-soft">
              <input type="hidden" name="key" value={slot.key} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.src} alt={img.alt} loading="lazy" className="h-48 w-full object-cover" />
              <div className="space-y-3 p-4">
                <div>
                  <p className="font-bold text-ink">{slot.label}</p>
                  <p className="text-xs text-ink-mute">{slot.where}{img.custom ? " · photo personnalisée" : " · photo d'origine"}</p>
                </div>
                <div>
                  <label className="field-label" htmlFor={`file-${slot.key}`}>Nouvelle photo</label>
                  <input id={`file-${slot.key}`} type="file" name="file" accept="image/*" className="block w-full text-xs file:mr-3 file:rounded-full file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-800" />
                </div>
                <div>
                  <label className="field-label" htmlFor={`pick-${slot.key}`}>ou choisir dans la galerie</label>
                  <select id={`pick-${slot.key}`} name="pick" defaultValue="" className="field !min-h-[2.6rem] !py-1.5 text-sm">
                    <option value="">— garder la photo actuelle —</option>
                    {gallery.map((g, i) => (
                      <option key={`${g.url}-${i}`} value={g.url}>{`${i + 1}. ${g.title || "Photo"}`}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor={`alt-${slot.key}`}>Description de l&apos;image</label>
                  <textarea id={`alt-${slot.key}`} name="alt" rows={2} defaultValue={settings[`img_${slot.key}_alt`] || ""} placeholder={slot.alt} className="field !min-h-0 text-sm" />
                </div>
                <div className="flex flex-wrap gap-2">
                  <SubmitButton className="btn-sm" pendingText="Envoi…">Enregistrer</SubmitButton>
                  {img.custom && (
                    <SubmitButton className="btn-ghost btn-sm" name="op" value="reset" confirm="Remettre la photo et la description d'origine ?">
                      Remettre l&apos;originale
                    </SubmitButton>
                  )}
                </div>
              </div>
            </form>
          );
        })}
      </div>

      <form action={saveSettingsAction} className="mt-8">
        <input type="hidden" name="_back" value="/admin/images#textes" />
        <Panel title="Textes de la bannière d'accueil" className="scroll-mt-24" actions={<SubmitButton className="btn-sm" pendingText="Enregistrement…">Enregistrer</SubmitButton>}>
          <div id="textes" className="grid gap-4 md:grid-cols-2">
            {(Object.keys(HERO_TEXTS) as HeroKey[]).map((k) =>
              k === "hero_title" || k === "hero_text" ? (
                <Area key={k} label={HERO_TEXTS[k].label} name={k} defaultValue={settings[k] || HERO_TEXTS[k].value} rows={3} className="md:col-span-2" />
              ) : (
                <Input key={k} label={HERO_TEXTS[k].label} name={k} defaultValue={settings[k] || HERO_TEXTS[k].value} />
              ),
            )}
          </div>
          <p className="mt-4 text-xs text-ink-mute">Videz un champ et enregistrez pour revenir au texte d&apos;origine.</p>
        </Panel>
      </form>
    </div>
  );
}
