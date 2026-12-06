/*
 * Farben, Breiten und Abstände für die Bausteine.
 *
 * Bewusst eine feste Liste statt eines Farbwählers: Wer frei wählen darf,
 * wählt irgendwann Gelb auf Weiss. Die Farben greifen auf die der Installation
 * zurück (`--primary` aus den Vereinsdaten) und passen so zu jeder
 * Vereinsfarbe, im hellen wie im dunklen Modus.
 */

export type Textfarbe = "standard" | "gedaempft" | "akzent" | "hell" | "weiss";
export type Hintergrund = "keine" | "karte" | "gedaempft" | "akzent_zart" | "akzent";

export const TEXTFARBEN: { label: string; value: Textfarbe }[] = [
  { label: "Standard", value: "standard" },
  { label: "Gedämpft (grau)", value: "gedaempft" },
  { label: "Eure Farbe", value: "akzent" },
  { label: "Hell (auf dunklem Grund)", value: "hell" },
  // "Hell" ist `--primary-foreground` und kann je nach Verein dunkel sein;
  // wer wirklich Weiss braucht, waehlt das hier.
  { label: "Weiß", value: "weiss" },
];

export const HINTERGRUENDE: { label: string; value: Hintergrund }[] = [
  { label: "Ohne", value: "keine" },
  { label: "Kasten", value: "karte" },
  { label: "Gedämpft", value: "gedaempft" },
  { label: "Eure Farbe, zart", value: "akzent_zart" },
  { label: "Eure Farbe, kräftig", value: "akzent" },
];

const TEXT_KLASSEN: Record<Textfarbe, string> = {
  standard: "text-foreground",
  gedaempft: "text-muted-foreground",
  akzent: "text-primary",
  hell: "text-primary-foreground",
  weiss: "text-white",
};

const GRUND_KLASSEN: Record<Hintergrund, string> = {
  keine: "",
  karte: "bg-card border rounded-lg",
  gedaempft: "bg-muted rounded-lg",
  akzent_zart: "bg-primary/10 border border-primary/20 rounded-lg",
  akzent: "bg-primary text-primary-foreground rounded-lg",
};

export function textKlasse(farbe?: Textfarbe): string {
  return TEXT_KLASSEN[farbe ?? "standard"] ?? TEXT_KLASSEN.standard;
}

export function grundKlasse(grund?: Hintergrund): string {
  return GRUND_KLASSEN[grund ?? "keine"] ?? "";
}

/** Ein Hintergrund ohne Polsterung sieht aus wie ein Fehler. */
export function polsterung(grund?: Hintergrund): string {
  return !grund || grund === "keine" ? "" : "p-6";
}

/**
 * Derselbe Hintergrund als Streifen über die ganze Seitenbreite – ohne Rahmen
 * und runde Ecken, die ein solcher Streifen nicht hat.
 */
const FLAECHEN_KLASSEN: Record<Hintergrund, string> = {
  keine: "",
  karte: "bg-card",
  gedaempft: "bg-muted",
  akzent_zart: "bg-primary/10",
  akzent: "bg-primary text-primary-foreground",
};

export function flaechenKlasse(grund?: Hintergrund): string {
  return FLAECHEN_KLASSEN[grund ?? "keine"] ?? "";
}

/**
 * Der Grund eines Kopfbereichs, solange kein Bild hinterlegt ist: ein Verlauf
 * aus der Vereinsfarbe statt eines Ersatzbildes, das immer das Bild eines
 * fremden Vereins waere.
 */
export const FARBGRUND = "bg-gradient-to-br from-primary/25 via-background to-primary/10";

export type Flaeche = "inhalt" | "voll";

export const FLAECHEN: { label: string; value: Flaeche }[] = [
  { label: "Nur um den Inhalt", value: "inhalt" },
  { label: "Über die ganze Breite", value: "voll" },
];

export type Breite = "schmal" | "mittel" | "breit" | "sehr_breit" | "voll";

export const BREITEN: { label: string; value: Breite }[] = [
  { label: "Schmal (gut lesbar)", value: "schmal" },
  { label: "Mittel, wächst mit dem Fenster", value: "mittel" },
  { label: "Breit", value: "breit" },
  { label: "Sehr breit, wächst mit dem Fenster", value: "sehr_breit" },
  { label: "Ganze Seite", value: "voll" },
];

/**
 * Wie weit es vom Rand des Schirms bis zum Textanfang ist, als CSS-Ausdruck.
 *
 * Wird gebraucht, wo ein Baustein etwas randlos aus der Inhaltsspalte
 * herausziehen muss, etwa ein Foto. Muss zu `breitenKlasse` passen.
 */
export function randAbstand(breite?: Breite): string {
  switch (breite) {
    case "voll": return "0px";
    // Die mitwachsenden Stufen haben keine Polsterung: Links bleibt die Hälfte
    // des Rests, bis die Spalte an ihre Höchstbreite stösst.
    case "sehr_breit": return "max(10vw, calc((100vw - 1080px) / 2))";
    case "mittel": return "max(21.5vw, calc((100vw - 1080px) / 2))";
    case "breit": return "max(2rem, calc((100vw - 64rem) / 2 + 2rem))";
    default: return "max(2rem, calc((100vw - 48rem) / 2 + 2rem))";
  }
}

/**
 * Die Klassen für die Breite eines Bausteins.
 *
 * `container` zentriert sich selbst, `max-w-*` darin aber nicht – ohne
 * `mx-auto` klebte der Inhalt am linken Rand.
 */
export function breitenKlasse(breite?: Breite): string {
  if (breite === "voll") return "w-full";
  // Die mitwachsenden Stufen folgen dem Raster der meisten Baukasten-Themes:
  // Eine Zeile ist ein fester Anteil des Fensters, gedeckelt bei 1080 px.
  if (breite === "sehr_breit") return "mx-auto w-[80%] max-w-[1080px]";
  if (breite === "mittel") return "mx-auto w-[57%] max-w-[1080px]";
  return `container mx-auto ${breite === "breit" ? "max-w-5xl" : "max-w-3xl"}`;
}

export type Abstand = "keiner" | "eng" | "klein" | "normal" | "gross" | "weit" | "riesig";

export const ABSTAENDE: { label: string; value: Abstand }[] = [
  { label: "Kein Abstand", value: "keiner" },
  { label: "Sehr klein", value: "eng" },
  { label: "Klein", value: "klein" },
  { label: "Normal", value: "normal" },
  { label: "Groß", value: "gross" },
  { label: "Sehr groß", value: "weit" },
  { label: "Riesig", value: "riesig" },
];

const OBEN: Record<Abstand, string> = {
  keiner: "pt-0",
  eng: "pt-2",
  klein: "pt-6",
  normal: "pt-8 md:pt-12",
  gross: "pt-12 md:pt-20",
  weit: "pt-16 md:pt-24",
  // Der Fuss einer Seite: Abschnittsabstand plus Innenabstand des Containers.
  riesig: "pt-24 md:pt-32",
};

const UNTEN: Record<Abstand, string> = {
  keiner: "pb-0",
  eng: "pb-2",
  klein: "pb-6",
  normal: "pb-8 md:pb-12",
  gross: "pb-12 md:pb-20",
  weit: "pb-16 md:pb-24",
  riesig: "pb-24 md:pb-32",
};

/**
 * Die Klassen für den Abstand oben und unten – getrennt, damit ein Block als
 * Ganzes Luft haben kann, ohne dass seine Teile auseinanderrücken.
 *
 * @param beide Rückfall für ältere Seiten, die nur einen Wert für beides kennen.
 */
export function abstandKlasse(oben?: Abstand, unten?: Abstand, beide?: Abstand): string {
  const o = oben ?? beide ?? "normal";
  const u = unten ?? beide ?? "normal";
  return `${OBEN[o] ?? OBEN.normal} ${UNTEN[u] ?? UNTEN.normal}`;
}
