import { useEffect, useId, useRef, useState } from "react";
import { History, MapPin } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { ladeFruehereOrte, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import { alsText, passt, sucheAdressen, type Vorschlag } from "./adressen";

const AB_ZEICHEN = 3;
const HOECHSTENS = 4;
/** Wartet kurz nach dem Tippen: Der Kartendienst ist für seltene Suchen gedacht, nicht für jeden Buchstaben. */
const PAUSE_MS = 350;

/**
 * Das Feld für den Veranstaltungsort mit Vorschlägen beim Tippen: zuerst Orte,
 * an denen der Verein schon war, danach Adressen. Freier Text bleibt möglich.
 */
export default function OrtFeld({ id, wert, setWert, ...rest }: {
  id: string; wert: string; setWert: (v: string) => void; maxLength?: number; "aria-describedby"?: string;
}) {
  const liste = useId();
  const [getippt, setGetippt] = useState<string | null>(null);
  const [adressen, setAdressen] = useState<Vorschlag[]>([]);
  const [aktiv, setAktiv] = useState(-1);

  const { data: fruehere = [] } = useQuery({ queryKey: veranstaltungSchluessel.orte(), queryFn: ladeFruehereOrte });

  useEffect(() => {
    if (!getippt || getippt.trim().length < AB_ZEICHEN) { setAdressen([]); return; }
    const abbruch = new AbortController();
    const uhr = setTimeout(() => {
      // Ist der Kartendienst nicht erreichbar, bleibt das Feld ein gewöhnliches Textfeld.
      sucheAdressen(getippt, abbruch.signal).then(setAdressen).catch(() => !abbruch.signal.aborted && setAdressen([]));
    }, PAUSE_MS);
    return () => { abbruch.abort(); clearTimeout(uhr); };
  }, [getippt]);

  const bekannte = getippt && getippt.trim().length >= AB_ZEICHEN ? fruehere.filter((o) => passt(o, getippt)).slice(0, 2) : [];
  // Kennt der Kartendienst einen schon genutzten Ort, steht er nur einmal da, mit vollständiger Adresse.
  const zeilen = getippt === null ? [] : [
    ...bekannte.map((o) => {
      const [name, ...r] = o.split(", ");
      const genauer = adressen.find((a) => a.name === name);
      return { text: genauer ? alsText(genauer) : o, name, adresse: genauer?.adresse ?? r.join(", "), bekannt: true };
    }),
    ...adressen.filter((a) => !bekannte.some((o) => o.split(", ")[0] === a.name)).map((a) => ({ text: alsText(a), name: a.name, adresse: a.adresse, bekannt: false })),
  ].slice(0, HOECHSTENS);
  const kasten = useRef<HTMLDivElement>(null);
  useEffect(() => { if (zeilen.length) kasten.current?.scrollIntoView({ block: "nearest" }); }, [zeilen.length]);
  const zu = () => { setGetippt(null); setAktiv(-1); };
  const nimm = (text: string) => { setWert(text); zu(); };

  return (
    <div className="ortfeld">
      <input
        id={id} value={wert} placeholder="Name oder Adresse eintippen" autoComplete="off"
        role="combobox" aria-expanded={zeilen.length > 0} aria-controls={liste} aria-autocomplete="list"
        aria-activedescendant={aktiv >= 0 ? `${liste}-${aktiv}` : undefined}
        onChange={(e) => { setWert(e.target.value); setGetippt(e.target.value); setAktiv(-1); }}
        onBlur={zu}
        onKeyDown={(e) => {
          if (!zeilen.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setAktiv((a) => (a + (e.key === "ArrowDown" ? 1 : a < 0 ? 0 : -1) + zeilen.length) % zeilen.length);
          } else if (e.key === "Enter" && aktiv >= 0) { e.preventDefault(); nimm(zeilen[aktiv].text); }
          else if (e.key === "Escape") zu();
        }}
        {...rest}
      />
      {zeilen.length > 0 && (
        <div className="ort-vorschlaege" ref={kasten}>
          <ul id={liste} role="listbox" aria-label="Vorschläge für den Ort">
            {zeilen.map((z, i) => (
              // Schon beim Drücken übernehmen: Beim Loslassen hätte das Feld den Fokus verloren und die Liste wäre zu.
              <li key={z.text} id={`${liste}-${i}`} role="option" aria-selected={i === aktiv} onPointerDown={(e) => { e.preventDefault(); nimm(z.text); }}>
                {z.bekannt ? <History aria-hidden /> : <MapPin aria-hidden />}
                <span><b>{z.name}</b><small>{z.bekannt ? [z.adresse, "schon genutzt"].filter(Boolean).join(" · ") : z.adresse}</small></span>
              </li>
            ))}
          </ul>
          {adressen.length > 0 && <p>Adressen: © OpenStreetMap-Mitwirkende</p>}
        </div>
      )}
    </div>
  );
}
