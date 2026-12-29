/** Kleinbuchstaben ohne Umlaute und Akzente: „Café Größe“ wird „cafe groesse“. */
export function ausgeschrieben(text: string): string {
  // Dateinamen vom Mac kommen zerlegt an: „ä“ ist dort „a“ und ein eigenes Zeichen für die Punkte.
  return text.normalize("NFC").toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/\p{M}/gu, "");
}

interface Form {
  trenner?: "-" | "_";
  laenge?: number;
  /** Schrägstriche bleiben stehen, etwa in „epochen/1815“. */
  mitPfad?: boolean;
}

/**
 * Macht aus einem Namen einen lesbaren Schlüssel oder Adressteil.
 *
 * @returns Leer, wenn der Name keinen Buchstaben und keine Ziffer enthält.
 */
export function kurzname(name: string, { trenner = "-", laenge = 40, mitPfad = false }: Form = {}): string {
  const rand = new RegExp(`^${trenner}+|${trenner}+$`, "g");
  return ausgeschrieben(name)
    .replace(mitPfad ? /[^a-z0-9/]+/g : /[^a-z0-9]+/g, trenner)
    .replace(rand, "")
    .slice(0, laenge)
    .replace(rand, "");
}
