import { Extension, InputRule, Mark, mergeAttributes } from "@tiptap/core";

/**
 * Farbwörter und Smileys, die beim Tippen entstehen. Ein Strg+Z direkt danach
 * nimmt es zurück – die Regeln legen dafür einen eigenen Schritt in den Verlauf.
 */

/**
 * Farbwörter und ihre Farbe. Eine feste Liste statt freier Farbwahl: Im Beitrag
 * steht nur `data-farbe="rot"` statt CSS, das durch die Säuberung müsste; den
 * Farbton für hellen und dunklen Modus bestimmt das Stylesheet.
 */
export const FARBWOERTER: Record<string, string> = {
  rot: "rot",
  rote: "rot",
  roter: "rot",
  rotes: "rot",
  blau: "blau",
  blaue: "blau",
  blauer: "blau",
  blaues: "blau",
  grün: "gruen",
  grüne: "gruen",
  grüner: "gruen",
  grünes: "gruen",
  gelb: "gelb",
  gelbe: "gelb",
  gelber: "gelb",
  gelbes: "gelb",
  orange: "orange",
  lila: "lila",
  violett: "lila",
  rosa: "rosa",
  pink: "rosa",
  braun: "braun",
  braune: "braun",
  brauner: "braun",
  braunes: "braun",
  grau: "grau",
  graue: "grau",
  grauer: "grau",
  graues: "grau",
  schwarz: "schwarz",
  schwarze: "schwarz",
  schwarzer: "schwarz",
  schwarzes: "schwarz",
  weiß: "weiss",
  weiße: "weiss",
  weißer: "weiss",
  weißes: "weiss",
  türkis: "tuerkis",
  gold: "gold",
  goldene: "gold",
  goldener: "gold",
  silber: "silber",
  silberne: "silber",
  silberner: "silber",
};

/** Die Farben, die es gibt – so heissen sie im Knopf und in der CSS-Datei. */
export const FARBPALETTE: { wert: string; name: string }[] = [
  { wert: "rot", name: "Rot" },
  { wert: "orange", name: "Orange" },
  { wert: "gelb", name: "Gelb" },
  { wert: "gruen", name: "Grün" },
  { wert: "tuerkis", name: "Türkis" },
  { wert: "blau", name: "Blau" },
  { wert: "lila", name: "Lila" },
  { wert: "rosa", name: "Rosa" },
  { wert: "braun", name: "Braun" },
  { wert: "grau", name: "Grau" },
  { wert: "schwarz", name: "Schwarz" },
  { wert: "weiss", name: "Weiß" },
  { wert: "gold", name: "Gold" },
  { wert: "silber", name: "Silber" },
];

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    textfarbe: {
      setTextfarbe: (farbe: string) => ReturnType;
      unsetTextfarbe: () => ReturnType;
    };
  }
}

/**
 * Farbiger Text – automatisch beim Tippen eines Farbworts oder über den Knopf
 * in der Werkzeugleiste.
 *
 * Eigene Mark statt der Textfarbe aus @tiptap/extension-text-style: Die schriebe
 * `style="color: …"`, und ein erlaubtes style-Attribut in der Säuberung wäre ein
 * unnötiges Einfallstor.
 */
export const Textfarbe = Mark.create({
  name: "textfarbe",

  addAttributes() {
    return {
      farbe: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-farbe"),
        renderHTML: (attrs) => (attrs.farbe ? { "data-farbe": attrs.farbe as string } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-farbe]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setTextfarbe:
        (farbe: string) =>
        ({ commands }) =>
          commands.setMark(this.name, { farbe }),
      unsetTextfarbe:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },

  addInputRules() {
    const type = this.type;
    return [
      new InputRule({
        // Das Wort muss abgeschlossen sein – sonst faerbt sich „rot“, waehrend
        // gerade „rotieren“ entsteht. Das Satzzeichen dahinter bleibt stehen;
        // die fertigen Hilfsfunktionen von Tiptap wuerden es mitloeschen.
        find: /(^|[\s("„'])([A-Za-zÄÖÜäöüß]+)([\s.,;:!?)““'-])$/,
        handler: ({ state, range, match }) => {
          const wort = match[2];
          const farbe = FARBWOERTER[wort.toLowerCase()];
          if (!farbe) return null;

          const start = range.from + match[0].indexOf(wort);
          const { tr } = state;

          // Greift eine Regel, unterbleibt das Einfügen des getippten Zeichens.
          // Es wird deshalb selbst gesetzt, und zwar VOR dem Einfärben – sonst
          // erbt es die Farbe.
          tr.insertText(match[3], range.to, range.to);
          tr.addMark(start, range.to, type.create({ farbe }));
          // Ohne das färbt sich auch alles, was danach getippt wird.
          tr.removeStoredMark(type);
          return undefined;
        },
      }),
    ];
  },
});

/**
 * Zeichenfolgen, die beim Tippen zum Smiley werden – nur eindeutige. „:/“ fehlt
 * wegen „https://“, „8)“ wegen „siehe Punkt 8)“.
 */
export const SMILEYS: Record<string, string> = {
  ":)": "🙂",
  ":-)": "🙂",
  ":(": "🙁",
  ":-(": "🙁",
  ":d": "😃",
  ":-d": "😃",
  ";)": "😉",
  ";-)": "😉",
  ":p": "😛",
  ":-p": "😛",
  ":o": "😮",
  ":-o": "😮",
  ":'(": "😢",
  "<3": "❤️",
  ":*": "😘",
};

export const Smileys = Extension.create({
  name: "smileys",

  addInputRules() {
    return [
      new InputRule({
        find: /(^|\s)(:-?[)(dpo*]|;-?\)|:'\(|<3)$/i,
        handler: ({ state, range, match }) => {
          const token = match[2];
          const emoji = SMILEYS[token.toLowerCase()];
          if (!emoji) return null;

          // Das zuletzt getippte Zeichen steht noch nicht im Dokument; die Folge
          // reicht dort nur bis range.to, und das Zeichen geht im Smiley auf.
          const start = range.from + match[0].indexOf(token);
          state.tr.insertText(emoji, start, range.to);
          return undefined;
        },
      }),
    ];
  },
});
