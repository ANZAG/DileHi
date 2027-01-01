import { maskiereHtml } from "@/lib/html.mjs";
import type { Umriss } from "./lagerflaeche";
import type { TentItem } from "./lagerzelte";

const meter = (n: number) => (Math.round(n * 10) / 10).toString().replace(".", ",");

/** Öffnet den Lagerplan aus `quelle` in einem Druckfenster, A4 quer. */
export function druckeLagerplan(quelle: HTMLElement | null, umriss: Umriss, weg: number, zelte: TentItem[], titel?: string) {
  const plan = quelle?.querySelector("[data-druckplan]");
  if (!plan) return;
  const name = `Lagerplan${titel ? `, ${maskiereHtml(titel)}` : ""}`;
  const legende = zelte.some((z) => z.category === "club") ? " Gelb: Zelte der Teilnehmer, weiß: Zelte des Vereins." : "";
  const freie = zelte.some((z) => z.category === "frei") ? " Gestrichelt: noch frei." : "";
  const html = `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
  <title>${name}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    body { font-family: "Instrument Sans", Arial, sans-serif; margin: 0; color: #121212; }
    h1 { font-size: 20px; font-weight: 600; margin: 0 0 2px; }
    p { font-size: 13px; margin: 0 0 12px; }
    svg { width: 100%; height: auto; max-height: 145mm; }
    ol { columns: 3; margin: 10px 0 0; padding-left: 20px; font-size: 12px; }
  </style>
</head>
<body>
  <h1>${name}</h1>
  <p>${meter(umriss.breite)} × ${meter(umriss.tiefe)} m, ${umriss.flaeche.toFixed(0)} m² von Seil zu Seil. Weg zwischen den Zelten: ${meter(weg)} m.${legende}${freie}</p>
  ${plan.innerHTML}
</body>
</html>`;
  const fenster = window.open("", "_blank", "width=1000,height=700");
  if (!fenster) return;
  fenster.document.write(html);
  fenster.document.close();
  fenster.focus();
  // Das Bild vom Platz braucht einen Moment, sonst druckt es leer.
  setTimeout(() => fenster.print(), 500);
}
