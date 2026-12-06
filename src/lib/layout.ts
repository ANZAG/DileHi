/**
 * Rahmen einer Seite im Mitgliederbereich, gleich breit für alle Seiten.
 *
 * Eine Breite für alle, damit der Inhalt beim Seitenwechsel nicht springt.
 * Genommen ist die breiteste, weil der Formularbauer sie braucht: Eine Tabelle
 * lässt sich nicht schmaler machen, ein Formular schon. Lange Fliesstexte
 * begrenzt `LESEBREITE` am Text selbst.
 */
export const SEITE = "container py-8 sm:py-12 max-w-6xl px-4";

/** Lesebreite für lange Fliesstexte. Rund 68 Zeichen je Zeile. */
export const LESEBREITE = "max-w-[68ch]";

/**
 * Zwei Spalten ab dem grossen Bildschirm, für Seiten aus mehreren Kästen.
 *
 * `columns` statt Raster, damit sich die Spalten von selbst ausgleichen. Der
 * Abstand für schmale Bildschirme gilt nur unterhalb von `lg`: Ein
 * `lg:space-y-0` setzte in Tailwind auch den unteren Rand auf null und gewönne
 * mit seinem längeren Selektor gegen `[&>*]:mb-6`.
 */
export const ZWEISPALTIG = "max-lg:space-y-6 lg:columns-2 lg:gap-6 lg:[&>*]:mb-6 lg:[&>*]:break-inside-avoid";
