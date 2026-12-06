import DOMPurify from "dompurify";

/**
 * Säuberung der Beitragsinhalte.
 *
 * Selbst rohes HTML, das jemand über die API in die Datenbank schreibt, kommt so
 * nicht ausführbar in den Browser. Erlaubt ist nur, was der Editor erzeugen
 * kann – wer den Editor erweitert, muss diese Liste mitziehen, sonst
 * verschwindet die neue Formatierung beim Anzeigen.
 */
export const ALLOWED_TAGS = [
  "p", "br", "strong", "em", "u", "s", "code",
  "ul", "ol", "li", "blockquote",
  "h1", "h2", "h3", "a", "span",
  // Aufgabenlisten
  "label", "input", "div",
  // Bilder und Tabellen
  "img", "table", "thead", "tbody", "tr", "th", "td", "colgroup", "col",
];

export const ALLOWED_ATTR = [
  "href", "target", "rel",
  "src", "alt", "title",
  "colspan", "rowspan", "colwidth", "width",
  "type", "checked", "disabled",
  // data-Attribute lässt DOMPurify ohnehin durch. Sie sind wirkungslos – hier
  // tragen sie den Zitat-Urheber, den Aufgaben-Haken, die Erwähnung, das
  // Farbwort und den Ablageort des Bildes.
];

/**
 * Attribute, deren Wert keine Adresse ist. DOMPurify prüft sonst jeden Wert
 * gegen ALLOWED_URI_REGEXP, und mit unserem strengen Ausdruck fielen auch
 * `type="checkbox"` oder `colspan="2"` heraus.
 */
const NON_URI_ATTR = [
  "type", "checked", "disabled", "colspan", "rowspan", "colwidth", "width", "rel", "target",
];

export function sanitizePostHtml(html: string): string {
  return DOMPurify.sanitize(html || "", {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ADD_URI_SAFE_ATTR: NON_URI_ATTR,
    // javascript: bleibt damit außen vor.
    ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
  });
}
