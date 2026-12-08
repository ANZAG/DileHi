import type { Wort } from "./pdf";

/**
 * Gegenlesen nach der Texterkennung: Nur die Wörter, bei denen sich die
 * Erkennung unsicher war, kommen zur Durchsicht – auf einer guten Seite eine
 * Handvoll statt dreihundert. Wer eines berichtigt, ändert es im Text der
 * Seite und in der Textebene des PDF.
 */

/** Unter dieser Sicherheit (0…100) gilt ein Wort als zweifelhaft. */
export const ZWEIFEL_GRENZE = 60;

/**
 * Die Stellen (Index in `woerter`) der zweifelhaften Wörter, in Lesefolge.
 * Satzzeichen und Punktreihen zählen nicht: Die liest die Erkennung immer
 * unsicher, auch auf einer tadellosen Seite.
 */
export function zweifelhafteWoerter(woerter: Wort[]): number[] {
  const aus: number[] = [];
  for (const [i, w] of woerter.entries()) {
    if (w.sicher === undefined || w.sicher >= ZWEIFEL_GRENZE) continue;
    if (!/[\p{L}\p{N}]/u.test(w.text)) continue;
    aus.push(i);
  }
  return aus;
}

const maskieren = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Ein Wort berichtigen. Im Text der Seite wird dieselbe Fundstelle ersetzt
 * (das wievielte Vorkommen dieses Wortes es ist, zählt aus `woerter`) –
 * steht es zweimal auf der Seite, bleibt das andere, wie es ist.
 *
 * @param index Stelle in `woerter`.
 * @param neu   Der richtige Text; leer heisst: das Wort war keines (Fleck, Zierrat) und fällt weg.
 */
export function wortKorrigieren<T extends { text: string; woerter: Wort[] }>(seite: T, index: number, neu: string): T {
  const alt = seite.woerter[index];
  if (!alt) return seite;
  const sauber = neu.trim();
  const davor = seite.woerter.slice(0, index).filter((w) => w.text === alt.text).length;
  let gefunden = -1;
  const muster = new RegExp(`(^|\\s)(${maskieren(alt.text)})(?=\\s|$)`, "gu");
  let treffer: RegExpExecArray | null;
  let zaehler = 0;
  while ((treffer = muster.exec(seite.text))) {
    if (zaehler++ === davor) { gefunden = treffer.index + treffer[1].length; break; }
  }
  let text = seite.text;
  if (gefunden >= 0) {
    let davorText = text.slice(0, gefunden);
    const danach = text.slice(gefunden + alt.text.length);
    // Fällt das Wort weg, auch ein Leerzeichen davor – sonst blieben zwei stehen.
    if (!sauber && davorText.endsWith(" ") && (danach === "" || /^\s/.test(danach))) davorText = davorText.slice(0, -1);
    text = davorText + sauber + danach;
  }
  const woerter = sauber
    ? seite.woerter.map((w, i) => (i === index ? { ...w, text: sauber, sicher: 100 } : w))
    : seite.woerter.filter((_, i) => i !== index);
  return { ...seite, text, woerter };
}
