import { Check, Copy, Printer } from "lucide-react";
import { useKopieren } from "@/hooks/useKopieren";
import { maskiereHtml } from "@/lib/html.mjs";

/** Gibt eine Liste weiter: als Text für den Chat oder als Blatt Papier. */
export default function Zettel({ name, hinweis, titel, abschnitte, kopf = `${name}${titel ? `, ${titel}` : ""}` }: {
  /** Etwa „Küchenzettel“ oder „Einkaufszettel“. */
  name: string;
  hinweis: string;
  /** Name der Veranstaltung. */
  titel?: string;
  /** Überschrift und die Zeilen darunter; leere fallen weg. */
  abschnitte: [string, string[]][];
  /** Erste Zeile des Textes; ohne Angabe Name und Veranstaltung. */
  kopf?: string;
}) {
  const voll = abschnitte.filter(([, zeilen]) => zeilen.length > 0);
  const text = [kopf, ...voll.map(([h, z]) => `\n${h}\n${z.map((x) => `- ${x}`).join("\n")}`)].join("\n");
  const { kopiert, kopiere } = useKopieren();
  const drucke = () => {
    const fenster = window.open("", "_blank", "width=800,height=900");
    if (!fenster) return;
    fenster.document.write(`<!DOCTYPE html><html lang="de"><head><meta charset="UTF-8"><title>${maskiereHtml(kopf)}</title><style>@page{size:A4;margin:18mm}body{font-family:"Instrument Sans",Arial,sans-serif;font-size:16px;line-height:1.5;color:#121212}h1{font-size:24px}h2{margin:24px 0 6px;font-size:18px}ul{margin:0;padding-left:20px}</style></head><body><h1>${maskiereHtml(kopf)}</h1>${voll.map(([h, z]) => `<h2>${maskiereHtml(h)}</h2><ul>${z.map((x) => `<li>${maskiereHtml(x)}</li>`).join("")}</ul>`).join("")}</body></html>`);
    fenster.document.close();
    fenster.focus();
    fenster.print();
  };
  return (
    <div className="kuechenzettel">
      <p><b>{name}</b><small>{hinweis}</small></p>
      <button type="button" className="rund" aria-label={kopiert ? `${name} kopiert` : `${name} kopieren`} title="Kopieren" onClick={() => kopiere(text)}>{kopiert ? <Check size={20} /> : <Copy size={20} />}</button>
      <button type="button" className="rund" aria-label={`${name} drucken`} title="Drucken" onClick={drucke}><Printer size={20} /></button>
    </div>
  );
}
