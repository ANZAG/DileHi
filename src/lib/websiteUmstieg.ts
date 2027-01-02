/**
 * Die Seiten der jeweils anderen Website liegen unter einer Vorsilbe in
 * `site_pages`: `neu/…`, solange die neue vorbereitet wird, `bisher/…`,
 * sobald sie gilt. Die Datenbank tauscht beim Umschalten die Adressen
 * (`switch_website_design`), die Inhalte bleiben unberührt.
 */
export const VORSILBE_NEU = "neu/";
export const VORSILBE_BISHER = "bisher/";

/** Eines dieser Rechte genügt, um die neue Website zu sehen, bevor sie online ist. */
export const RECHTE_VORSCHAU = ["site.preview", "site.content_edit", "site.layout_edit"];

/** Unter welcher Adresse die vorbereitete Seite zu einer öffentlichen liegt. */
export const vorbereitet = (slug: string) => `${VORSILBE_NEU}${slug}`;

/** Ob eine Seite zu der Website gehört, die Besucher gerade nicht sehen. */
export const istAbgelegt = (slug: string) => slug.startsWith(VORSILBE_NEU) || slug.startsWith(VORSILBE_BISHER);

/** Die öffentliche Adresse einer Seite, auch wenn sie gerade abgelegt ist. */
export const ohneVorsilbe = (slug: string) => slug.replace(/^(neu|bisher)\//, "");
