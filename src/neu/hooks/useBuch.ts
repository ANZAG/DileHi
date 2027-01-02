import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useBilder, useDarstellungen, useTafeln, useThemen } from "@/hooks/useBibliothek";
import { useAnGemerkterStelle } from "@/hooks/useLesestelle";
import { useMerker } from "@/hooks/useMerker";
import { fuerLesende, inReihenfolge, kapitelDer, themenBaum, type Bild, type Darstellung, type Tafel, type Thema } from "@/lib/bibliothek";

const ID = "[A-Z][A-Z0-9]{1,9}";
const IM_BAND = new RegExp(`^/intern/bibliothek/(?:(?:thema|karte|tafel|spiel)/)?(${ID})(?:[-/].*)?$`);

/** Die Kennung des Bandes, zu dem eine Adresse gehört; `null` im Regal und im Quellenregister. */
export const bandAusPfad = (pfad: string): string | null => pfad.match(IM_BAND)?.[1] ?? null;

/** Eine Bildtafel mit dem Pfad ihres Bildes. */
export interface Bildstelle {
  tafel: Tafel;
  pfad: string;
}

/** Zu jeder Tafel ihr Bild, soweit es eines gibt, das die Person sehen darf. */
export function bildstellen(tafeln: Tafel[], bilder: ReadonlyMap<string, Bild>): Bildstelle[] {
  return tafeln.flatMap((tafel) => {
    if (!tafel.file) return [];
    const pfad = tafel.file.includes("/") ? tafel.file : `${tafel.presentation_id}/${tafel.file}`;
    return bilder.has(pfad) ? [{ tafel, pfad }] : [];
  });
}

/** Die Tafeln einer Themenseite: erst die genannten, dann die, die auf die Seite zeigen. */
export function tafelnVon(thema: Thema, tafeln: Tafel[]): Tafel[] {
  const genannt = thema.plates.map((id) => tafeln.find((t) => t.id === id)).filter((t): t is Tafel => !!t);
  return [...new Set([...genannt, ...tafeln.filter((t) => t.shows.some((z) => z.thema === thema.id))])];
}

const OHNE_KLAMMERN = / ?\([^)]*\)/g;
/** Länger soll ein Kurztitel nicht sein, wenn sich der Titel an einem Komma kürzen lässt. */
const KURZTITEL = 30;

/** „Schachbrett: Felder, Farben, Größe“ wird zu „Schachbrett“. */
function kurztitel(titel: string): string {
  const name = titel.split(": ")[0];
  const teile = (name.length > KURZTITEL ? name.replace(OHNE_KLAMMERN, "") : name).split(", ");
  while (teile.length > 1 && teile.join(", ").length > KURZTITEL) teile.pop();
  return teile.join(", ");
}

/**
 * Kurze Titel für Seiten, die nebeneinander zur Wahl stehen. Beginnen zwei
 * gleich, kommt das erste Wort nach dem Doppelpunkt dazu.
 */
export function kurztitelAller(titel: string[]): string[] {
  const kurz = titel.map(kurztitel);
  return kurz.map((k, i) => {
    if (kurz.indexOf(k) === kurz.lastIndexOf(k)) return k;
    const zusatz = titel[i].split(": ")[1]?.split(", ")[0];
    return zusatz ? `${k.replace(OHNE_KLAMMERN, "")}: ${zusatz}` : titel[i];
  });
}

/** Das oberste Bild jeder dieser Themenseiten, soweit sie eines haben. */
export const aufmacher = (themen: Thema[], tafeln: Tafel[], bilder: ReadonlyMap<string, Bild>): string[] =>
  themen.flatMap((t) => bildstellen(tafelnVon(t, tafeln), bilder).slice(0, 1).map((b) => b.pfad));

/** Ein Kapitel, wie es im Buch steht. */
export interface Buchkapitel {
  nr: number;
  titel: string;
  status?: string;
  text?: string;
  themen: Thema[];
}

/** Die Kapitel eines Bandes mit ihren Themenseiten in Lesereihenfolge. */
export function buchkapitel(band: Darstellung, themen: Thema[]): Buchkapitel[] {
  const eigene = themen.filter((t) => t.presentation_id === band.id);
  return kapitelDer(band.chapters).map((k) => ({ ...k, themen: inReihenfolge(themenBaum(eigene, k.nr)) }));
}

/**
 * Sucht jedem Kapitel ein Bild: das erste einer seiner Themenseiten, das noch
 * kein anderes Kapitel zeigt.
 *
 * @param vergeben Bilder, die schon woanders auf der Seite stehen.
 */
export function kapitelbilder(kapitel: Buchkapitel[], tafeln: Tafel[], bilder: ReadonlyMap<string, Bild>, vergeben: string[]): Map<number, Bildstelle> {
  const gezeigt = new Set(vergeben);
  const ergebnis = new Map<number, Bildstelle>();
  for (const k of kapitel) {
    const bild = bildstellen(k.themen.flatMap((t) => tafelnVon(t, tafeln)), bilder).find((b) => !gezeigt.has(b.pfad));
    if (!bild) continue;
    gezeigt.add(bild.pfad);
    ergebnis.set(k.nr, bild);
  }
  return ergebnis;
}

/** Ein Band mit seinen Kapiteln und deren Bildern. */
export function useBuch(id: string | null | undefined) {
  const { data: baende = [], isLoading } = useDarstellungen();
  const { data: themen = [] } = useThemen();
  const { data: tafeln = [] } = useTafeln();
  const { data: bilder } = useBilder();
  const band = baende.find((b) => b.id === id);
  const kapitel = useMemo(() => (band ? buchkapitel(band, themen) : []), [band, themen]);
  const bildJeKapitel = useMemo(
    () => (band && bilder ? kapitelbilder(kapitel, tafeln, bilder, band.image ? [band.image] : []) : new Map<number, Bildstelle>()),
    [band, kapitel, tafeln, bilder],
  );
  return { band, kapitel, bilder: bildJeKapitel, laedt: isLoading };
}

/** Das Lesezeichen eines Bandes: die zuletzt gelesene Themenseite, gemerkt auf diesem Gerät. */
export const useLesezeichen = (band: string | undefined) => useMerker(band && `bibliothek-lesezeichen-${band}`);

/** Das erste Jahr eines Zeitraums, für den Buchrücken. */
export const erstesJahr = (zeitraum: string | null): number | null => {
  const jahr = zeitraum?.match(/\b(1\d{3}|20\d{2})\b/)?.[1];
  return jahr ? Number(jahr) : null;
};

/** Eine offene Frage ohne Auszeichnung und Arbeitsvermerke. */
export const alsFrage = (text: string) => fuerLesende(text).replace(/[*_`]/g, "");

/** So lange hält die Seite nach einem Sprung ihr Ziel fest, während darüber noch Bilder laden. */
const NACHHALTEN = 3000;

/**
 * Springt zu der Stelle hinter dem `#`, sobald die Seite ihre Daten hat. Wächst
 * oder schrumpft danach etwas darüber, rückt sie nach, bis jemand selbst rollt.
 * Wer zurückgeht, kommt stattdessen an seine Lesestelle.
 */
export function useSprungziel(bereit: boolean) {
  // `key` ändert sich auch, wenn jemand denselben Weg noch einmal antippt.
  const { hash, key } = useLocation();
  const anStelle = useAnGemerkterStelle();
  useEffect(() => {
    if (!hash || !bereit || anStelle) return;
    const springe = () => document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ behavior: "instant" });
    const beobachter = new ResizeObserver(springe);
    const ende = () => {
      beobachter.disconnect();
      clearTimeout(frist);
      SELBST.forEach((art) => window.removeEventListener(art, ende));
    };
    const frist = setTimeout(ende, NACHHALTEN);
    beobachter.observe(document.body);
    SELBST.forEach((art) => window.addEventListener(art, ende, { passive: true }));
    return ende;
  }, [hash, key, bereit, anStelle]);
}

/** Woran zu merken ist, dass jemand die Seite selbst bewegt. */
const SELBST = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
