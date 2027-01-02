export type Form =
  | "bild"     // ein Foto
  | "farbe"    // Fläche in der Vereinsfarbe
  | "flaeche"  // gedämpfte Fläche
  | "karte"    // helle Karte mit Rand
  | "titel"    // grosse Schrift
  | "text"     // Textzeilen, so viele wie hineinpassen
  | "wort"     // Schlagwort in der Vereinsfarbe
  | "linie"    // feine Linie
  | "knopf";   // Knopf

/** Formen auf einer Fläche von 120 × 72: `[art, x, y, breite, höhe]`. */
export type Skizze = [Form, number, number, number, number][];

/** Was die Bausteinleiste zu einem Baustein zeigt: einen Satz und die Skizze. */
export type Eintrag = { kurz: string; skizze: Skizze };
