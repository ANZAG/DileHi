const FENSTERHOEHE = /(?<![\w.#-])(\d*\.?\d+)(s?vh)\b/g;

/**
 * Ersetzt in einem CSS-Wert die Fensterhöhe durch die festgehaltene, die
 * `src/lib/fensterhoehe.ts` auf Touchgeräten setzt: `210vh` wird zu
 * `calc(210*var(--fest-vh,1vh))`. Ohne gesetzte Variable gilt die Einheit selbst.
 *
 * `dvh` bleibt: Wer es schreibt, will der Adressleiste folgen.
 *
 * @param {string} wert
 * @returns {string}
 */
export function mitFesterFensterhoehe(wert) {
  return wert.replace(FENSTERHOEHE, (_, zahl, einheit) => `calc(${zahl}*var(--fest-${einheit},1${einheit}))`);
}

/** PostCSS-Plugin: wendet `mitFesterFensterhoehe` auf alle Stile an, auch auf die von Tailwind. */
export const festeFensterhoehe = {
  postcssPlugin: "feste-fensterhoehe",
  OnceExit(stil) {
    stil.walkDecls((angabe) => {
      if (angabe.value.includes("vh")) angabe.value = mitFesterFensterhoehe(angabe.value);
    });
  },
};
