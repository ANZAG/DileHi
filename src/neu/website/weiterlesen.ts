import DOMPurify from "dompurify";

/** So lang muss der Anfang mindestens sein, bevor „Weiterlesen“ kommen darf. */
const ANFANG = 130;
/** So viel muss sich dahinter verbergen, damit sich ein Klick lohnt. */
const REST = 120;

/** Satzende, auf das ein neuer Satz folgt. Tagesdaten („18. Juni“) und „I.“ beenden keinen Satz. */
const SATZENDE = /(?:[\p{Ll}“”»")%]{2}|\d{4})[.!?][“”»"]?\s+(?=[\p{Lu}„“«"])/gu;

/** Teilt einen Absatz hinter dem ersten Satz, der lang genug ist und kein Element zerschneidet. */
function teile(html: string): [string, string] {
  for (const m of html.matchAll(SATZENDE)) {
    const bis = m.index + m[0].length;
    const anfang = html.slice(0, bis);
    const offen = (anfang.match(/<\w/g)?.length ?? 0) - (anfang.match(/<\//g)?.length ?? 0);
    if (bis >= ANFANG && offen === 0) return [anfang.trimEnd(), html.slice(bis)];
  }
  return [html, ""];
}

/** Ein Absatz, eine Liste oder Überschrift aus dem Text, fertig zum Anzeigen. */
export interface Stueck {
  tag: string;
  html: string;
  /** Erst nach „Weiterlesen“ sichtbar. */
  verborgen?: boolean;
}

/** Zerlegt gereinigtes HTML in seine obersten Elemente; loser Text wird zum Absatz. */
export function zerlege(html: string): Stueck[] {
  const feld = document.createElement("template");
  feld.innerHTML = DOMPurify.sanitize(html);
  return [...feld.content.childNodes].flatMap((k) => {
    if (k instanceof Element) return [{ tag: k.tagName.toLowerCase(), html: k.innerHTML }];
    const text = document.createElement("p");
    text.textContent = k.textContent?.trim() ?? "";
    return text.textContent ? [{ tag: "p", html: text.innerHTML }] : [];
  });
}

const laenge = (html: string) => html.replace(/<[^>]*>/g, "").length;

/**
 * Lässt von einem Text nur den Anfang sichtbar. Der Rest bleibt im Dokument,
 * damit Suchmaschinen ihn finden, und trägt die Klasse `rest`.
 *
 * @returns Alle Stücke des Textes; ist keines verborgen, war er kurz genug.
 */
export function kuerze(html: string): { stuecke: Stueck[]; gekuerzt: boolean } {
  const stuecke = zerlege(html);
  const erster = stuecke.find((s) => s.tag === "p");
  if (!erster) return { stuecke, gekuerzt: false };
  const [anfang, rest] = teile(erster.html);
  const weitere = stuecke.filter((s) => s.tag === "p" && s !== erster);
  if (weitere.reduce((n, s) => n + laenge(s.html), rest.length) < REST) return { stuecke, gekuerzt: false };
  return {
    gekuerzt: true,
    stuecke: stuecke.map((s) => {
      if (s === erster) return rest ? { ...s, html: `${anfang}<span class="rest"> ${rest}</span>` } : s;
      return s.tag === "p" ? { ...s, verborgen: true } : s;
    }),
  };
}
