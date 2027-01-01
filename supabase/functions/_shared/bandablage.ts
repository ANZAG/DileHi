// Wohin die Bücherwerkstatt schreiben darf. Ohne Deno-Importe, damit die Tests es direkt laden.

const BILD = "[A-Za-z0-9][A-Za-z0-9_-]*\\.(?:jpe?g|png|webp|gif|glb)";
const QUELLE = "[a-z0-9][a-z0-9-]*";

/** Zu welchem Antrag abgelegt wird: ein Band oder eine einzelne Bildtafel mit ihrem 3D-Modell. */
export interface Ablageziel {
  /** Kurzname des Bandes, „ZEB“. */
  band: string;
  /** Kennung der Tafel, „ZEB-T45“, wenn der Antrag nur ein 3D-Objekt ist. */
  tafel?: string;
}

/** @returns Das Ziel zur Kennung eines Antrags. */
export function zielVon(kennung: string): Ablageziel {
  const [band, tafel] = kennung.split("-");
  return tafel ? { band, tafel: kennung } : { band };
}

/**
 * Ob eine Datei zu diesem Antrag gehört. Alles andere im Ordner der Bibliothek
 * ist fremd: Ein Band darf keinen anderen überschreiben.
 *
 * @param pfad Ab dem Ordner der Bibliothek, `karten/ZEB/ZEB-0001.md`.
 * @returns `null`, wenn nicht; mit `quelle`, wenn die Datei zum gemeinsamen Quellenregister gehört.
 */
export function gehoertDazu(pfad: string, { band, tafel }: Ablageziel): { quelle?: string } | null {
  const passt = (muster: string) => new RegExp(`^${muster}$`).test(pfad);
  if (tafel) {
    const nummer = tafel.slice(band.length + 1);
    return passt(`bilder/${band}/(?:${tafel}\\.md|${nummer}(?:_[A-Za-z0-9]+)?\\.(?:jpe?g|png|webp|gif|glb))`) ? {} : null;
  }
  const eigen = [
    `darstellungen/${band}\\.md`,
    `themen/${band}/${band}-[a-z0-9-]+\\.md`,
    `karten/${band}/${band}-\\d{4}\\.md`,
    `kapitel/${band}/${band}-kapitel-(?:\\d|10)\\.md`,
    `bilder/${band}/(?:${band}-T\\d+\\.md|${BILD})`,
  ];
  if (eigen.some(passt)) return {};
  const quelle = new RegExp(`^(?:quellen/(${QUELLE})\\.md|bilder/(${QUELLE})/${BILD})$`).exec(pfad);
  return quelle ? { quelle: quelle[1] ?? quelle[2] } : null;
}
