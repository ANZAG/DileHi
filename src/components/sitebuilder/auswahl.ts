import { supabase } from "@/integrations/supabase/client";
import { ladeKategorieAuswahl } from "@/daten/kategorien";
import { ladeSeitenKurz } from "@/daten/seiten";
import { ladeBildplaetze, ladeGalerieKategorien } from "@/daten/website";

/*
 * Auswahllisten für die Bausteine, die Puck über `resolveFields` aus der
 * Datenbank lädt. Die Ergebnisse werden gemerkt: `resolveFields` läuft bei
 * jeder Änderung an einem Baustein.
 */

export interface Auswahl {
  label: string;
  value: string;
}

const merker = new Map<string, { zeit: number; werte: Auswahl[] }>();
const HALTBARKEIT = 60_000;

async function gemerkt(schluessel: string, laden: () => Promise<Auswahl[]>): Promise<Auswahl[]> {
  const treffer = merker.get(schluessel);
  if (treffer && Date.now() - treffer.zeit < HALTBARKEIT) return treffer.werte;
  try {
    const werte = await laden();
    merker.set(schluessel, { zeit: Date.now(), werte });
    return werte;
  } catch {
    // Lieber die alte Liste als gar keine – ein leeres Auswahlfeld sieht aus,
    // als gäbe es nichts.
    return treffer?.werte ?? [];
  }
}

/** Nach dem Hochladen eines Bildes muss die gemerkte Liste weg. */
export function leereVorschauMerker() {
  vorschauMerker = null;
}

export function leereAuswahlMerker(schluessel?: string) {
  if (schluessel) merker.delete(schluessel);
  else merker.clear();
}

/**
 * Die Bilder aus der Bilderverwaltung, beschriftet mit Namen und Seite –
 * „Titelbild (Startseite)" statt „hero-startseite".
 */
export function bildAuswahl(): Promise<Auswahl[]> {
  return gemerkt("bilder", async () => {
    return (await ladeBildplaetze()).map((b) => ({
      value: b.slot,
      label: b.page ? `${b.label} (${b.page})` : b.label,
    }));
  });
}

export interface BildVorschau {
  slot: string;
  label: string;
  page: string | null;
  /** Fertige Adresse – aus dem Speicher oder das mitgelieferte Bild. */
  src: string;
}

let vorschauMerker: { zeit: number; werte: BildVorschau[] } | null = null;

/** Dieselben Bilder mit Adresse zum Ansehen – gewählt wird nach dem Bild, nicht nach dem Namen. */
export async function bildVorschauen(): Promise<BildVorschau[]> {
  if (vorschauMerker && Date.now() - vorschauMerker.zeit < HALTBARKEIT) {
    return vorschauMerker.werte;
  }
  const laden = async (): Promise<BildVorschau[]> => {
    return (await ladeBildplaetze()).map((b) => ({
      slot: b.slot,
      label: b.label,
      page: b.page,
      // Ohne hinterlegte Datei keine Vorschau: Es gibt keine mitgelieferten
      // Bilder, und ein fremdes Foto als Platzhalter wäre schlimmer als ein
      // leerer Kasten.
      src: b.storage_path
        ? supabase.storage.from("gallery").getPublicUrl(b.storage_path).data.publicUrl
        : "",
    }));
  };
  const werte = await laden();
  vorschauMerker = { zeit: Date.now(), werte };
  return werte;
}

/** Die Galerien – abgeleitet daraus, welche es tatsächlich gibt. */
export function galerieAuswahl(): Promise<Auswahl[]> {
  return gemerkt("galerien", async () => {
    return (await ladeGalerieKategorien()).map((n) => ({ value: n, label: n }));
  });
}

/**
 * Die Kategorien für Galerien, Quellen und Besucher-Highlights aus
 * site_categories; ist dort nichts gepflegt, die Kategorien aus den Galerien.
 */
export function kategorieAuswahl(): Promise<Auswahl[]> {
  return gemerkt("kategorien", async () => {
    const gepflegt = await ladeKategorieAuswahl();
    if (gepflegt.length > 0) return gepflegt;

    return (await ladeGalerieKategorien()).map((n) => ({ value: n, label: n }));
  });
}

/** Die im Editor gebauten Seiten – für Verweise aus Knöpfen und Karten. */
export function seitenAuswahl(): Promise<Auswahl[]> {
  return gemerkt("seiten", async () => {
    return (await ladeSeitenKurz()).map((s) => ({ value: `/${s.slug}`, label: s.title }));
  });
}

/**
 * Ein Auswahlfeld, das auch dann etwas anzeigt, wenn der gespeicherte Wert
 * nicht mehr in der Liste steht – etwa weil ein Bild umbenannt wurde. Ohne das
 * stünde das Feld leer da und der nächste Klick würde den Wert überschreiben,
 * ohne dass jemand merkt, was verloren geht.
 */
export function mitBestehendem(werte: Auswahl[], aktuell: unknown): Auswahl[] {
  const wert = typeof aktuell === "string" ? aktuell : "";
  if (!wert || werte.some((w) => w.value === wert)) return werte;
  return [{ value: wert, label: `${wert} (nicht mehr vorhanden)` }, ...werte];
}
