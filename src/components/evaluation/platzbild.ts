import { entferneDateien, ladeKurzadresse, legeDateiAb } from "@/daten/ablage";
import { endungVon } from "@/lib/dateiname";
import { geraetespeicher } from "@/lib/geraetespeicher";
import { convertToWebP } from "@/lib/imageConversion";

/** Wo das Bild vom Platz liegt: beim Verein oder nur auf diesem Gerät. */
export interface Platzbildablage {
  /** Legt das Bild ab und nennt, worunter es wiederzufinden ist. */
  lege(datei: File): Promise<string>;
  entferne(kennung: string): Promise<void>;
  adresse: Bildadresse;
}

/** Die Adresse, unter der der Browser das Bild gerade zeigen kann. */
export type Bildadresse = (kennung: string) => Promise<string>;

export const adresseBeimVerein: Bildadresse = (pfad) => ladeKurzadresse("internal-files", pfad);

/** Das Bild zu einer Veranstaltung; alle sehen es, die ihren Lagerplan sehen. */
export const ablageBeimVerein = (eventId: string, formId: string): Platzbildablage => ({
  async lege(datei) {
    const pfad = `event-maps/${eventId}/${formId}-${Date.now()}.${endungVon(datei.name) || "jpg"}`;
    await legeDateiAb("internal-files", pfad, datei);
    return pfad;
  },
  entferne: (pfad) => entferneDateien("internal-files", [pfad]),
  adresse: adresseBeimVerein,
});

const speicher = geraetespeicher("zeltplaner", 1, ["bilder"], "Mach etwas Platz und versuch es noch einmal.");
// Jede Adresse hält das ganze Bild im Arbeitsspeicher; eine je Bild reicht.
const adressen = new Map<string, string>();

/** Legt ein Bild unverändert auf dem Gerät ab, etwa eines aus einer Plandatei: Dessen Maßstab gilt nur für diese Größe. */
export async function merkeBild(bild: File): Promise<string> {
  const kennung = crypto.randomUUID();
  await speicher.auftrag("bilder", "readwrite", (s) => s.put(bild, kennung));
  return kennung;
}

export const bildVomGeraet = (kennung: string) => speicher.lesen<Blob>("bilder", kennung);

/** Das Bild zum freien Zeltplaner; wie der Plan selbst liegt es nur auf dem Gerät. */
export const ablageAufDemGeraet: Platzbildablage = {
  // Verkleinert passt es in eine Plandatei, und der Aufnahmeort aus dem Foto geht nicht mit auf Reisen.
  lege: async (datei) => merkeBild(await convertToWebP(datei)),
  async entferne(kennung) {
    const adresse = adressen.get(kennung);
    if (adresse) URL.revokeObjectURL(adresse);
    adressen.delete(kennung);
    // Bleibt es liegen, stört es niemanden: Kein Plan verweist mehr darauf.
    await speicher.auftrag("bilder", "readwrite", (s) => s.delete(kennung)).catch(() => undefined);
  },
  async adresse(kennung) {
    const bekannt = adressen.get(kennung);
    if (bekannt) return bekannt;
    const bild = await bildVomGeraet(kennung);
    if (!bild) throw new Error("Das Bild ist auf diesem Gerät nicht mehr da.");
    const adresse = adressen.get(kennung) ?? URL.createObjectURL(bild);
    adressen.set(kennung, adresse);
    return adresse;
  },
};
