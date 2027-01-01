import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { Ladekreis } from "@/components/ui/ladekreis";
import { useBibliotheksrechte, useBildAdresse, useDarstellungen, useKarten, useQuellen, useThemen, useVerweise } from "@/hooks/useBibliothek";
import { useMerker } from "@/hooks/useMerker";
import type { Darstellung } from "@/lib/bibliothek";
import { unveroeffentlicht } from "@/lib/werkstatt";
import { erstesJahr, useLesezeichen } from "@/neu/hooks/useBuch";
import { useVorgaenge } from "@/neu/hooks/useWerkstatt";

const DUNKLE_SCHRIFT = "#22201b";

/** Farben eines Einbands: Leinen, Schrift und das Band am Kopf. */
const EINBAENDE = [
  ["#d9d3c6", DUNKLE_SCHRIFT, "#2c4a8a"], ["#9c5436", "#fbf3e8", "#e9cfa6"], ["#6e2a33", "#fbf3e8", "#ffc124"], ["#1f4a37", "#f4f0e6", "#ffc124"],
  ["#5b6459", "#f4f0e6", "#c8362b"], ["#2c4a8a", "#f4f0e6", "#ffc124"], ["#8a6a2c", "#fbf3e8", "#f0e2bd"], ["#4b4036", "#f4f0e6", "#d9a33a"],
] as const;
const QUELLENFARBEN = ["#3d4640", "#7a2c2c", "#9c5436", "#2c4a8a", "#5f5446", "#2b2b2b", "#8a6a2c", "#6f8089", "#1f4a37", "#b9b2a2", "#4f6f92", "#58243a"];

/** So viele Quellen passen nebeneinander, ohne dass die Rücken unlesbar schmal werden. */
const QUELLEN_IM_REGAL = 16;

const streuung = (text: string, faktor = 31, start = 7) => [...text].reduce((n, z) => (n * faktor + z.charCodeAt(0)) % 9973, start);

/** Faktor und Startwert, mit denen die Einbände zur Zeit ihrer Bände passen, etwa Feldgrau zum Ersten Weltkrieg. */
const EINBANDSTREUUNG = [25, 14] as const;

/**
 * Gibt jedem Band einen Einband. Er hängt an der Kennung, damit ein neuer Band
 * die übrigen nicht umfärbt; ist die Farbe schon vergeben, gilt die nächste freie.
 */
export function einbaende(kennungen: string[]): Map<string, readonly [string, string, string]> {
  const belegt = new Set<number>();
  return new Map([...kennungen].sort().map((id) => {
    let n = streuung(id, ...EINBANDSTREUUNG) % EINBAENDE.length;
    for (let i = 0; i < EINBAENDE.length && belegt.has(n); i++) n = (n + 1) % EINBAENDE.length;
    belegt.add(n);
    return [id, EINBAENDE[n]];
  }));
}

/** Die Farbe des Einbands, wenn weiße Schrift darauf zu lesen ist. */
export function hausfarbe(kennungen: string[], band: string): string | undefined {
  const [leinen, schrift] = einbaende(kennungen).get(band) ?? [];
  return schrift === DUNKLE_SCHRIFT ? undefined : leinen;
}

/** Die Bände nach Zeit geordnet; was in dieselbe Epoche gehört, steht zusammen. */
export function nachEpochen(baende: Darstellung[]): { epoche: string; baende: Darstellung[] }[] {
  const sortiert = [...baende].sort((a, b) => (erstesJahr(a.period) ?? 9999) - (erstesJahr(b.period) ?? 9999) || a.title.localeCompare(b.title, "de"));
  const gruppen: { epoche: string; baende: Darstellung[] }[] = [];
  for (const band of sortiert) {
    const epoche = band.epoch ?? "";
    const gruppe = gruppen.find((g) => g.epoche === epoche);
    if (gruppe) gruppe.baende.push(band);
    else gruppen.push({ epoche, baende: [band] });
  }
  return gruppen;
}

/** Was auf den Rücken passt: der Titel bis zum ersten Komma oder Doppelpunkt; Zusätze stehen auf dem Einband. */
const rueckentitel = (titel: string) => titel.split(/[,:(]/)[0].trim();

const masse = (werte: Record<string, string | number>) => werte as CSSProperties;

/** Ein Band im Regal. Der gewählte dreht sich zum Betrachter und zeigt seinen Einband. */
function Ruecken({ band, farben, dicke, gewaehlt, onWahl }: {
  band: Darstellung;
  farben: readonly [string, string, string];
  dicke: number;
  gewaehlt: boolean;
  onWahl: () => void;
}) {
  const adresse = useBildAdresse(band.image || null, "vorschau");
  const bild = adresse?.preview ?? adresse?.full;
  return (
    <button
      type="button"
      className="band"
      aria-expanded={gewaehlt}
      aria-label={band.title}
      onClick={onWahl}
      style={masse({ "--breite": `${dicke}px`, "--hoehe": `${322 + (streuung(band.id) % 5) * 7}px`, "--f": farben[0], "--t": farben[1], "--a": farben[2] })}
    >
      <span className="koerper">
        <span className="ruecken"><i /><b>{rueckentitel(band.title)}</b><small>{erstesJahr(band.period)}</small></span>
        <span className="deckel">{bild && <img src={bild} alt="" decoding="async" />}<span>{band.title}</span></span>
      </span>
    </button>
  );
}

/** Was unter dem Regal zum gewählten Band steht: Titel, Zeit, Umfang und die Wege hinein. */
function Wege({ band, themen, karten }: { band: Darstellung; themen: number; karten: number }) {
  const { data: alleThemen = [] } = useThemen();
  const [zeichen] = useLesezeichen(band.id);
  const gelesen = alleThemen.find((t) => t.id === zeichen && t.presentation_id === band.id);
  const ziel = `/intern/bibliothek/${band.id}`;
  return (
    <div className="unter-dem-regal" aria-live="polite">
      <h2>{band.title}</h2>
      <p>{[[band.epoch, band.period].filter(Boolean).join(", "), `${themen} ${themen === 1 ? "Thema" : "Themen"}, ${karten} ${karten === 1 ? "Beleg" : "Belege"}`].filter(Boolean).join(". ")}.</p>
      <div>
        {gelesen && <Link className="knopf" to={`/intern/bibliothek/thema/${gelesen.id}`}>Weiterlesen: {gelesen.title}</Link>}
        <Link className={`knopf ${gelesen ? "still" : ""}`} to={ziel}>{gelesen ? "Von vorn" : "Aufschlagen"}</Link>
        <Link className="knopf still" to={`${ziel}?reiter=belege`}>Belege</Link>
        {band.roles.length > 0 && <Link className="knopf still" to={`${ziel}/pruefliste`}>Ausrüstung prüfen</Link>}
      </div>
    </div>
  );
}

/** So lange dreht sich ein Buch; vorher steht seine Stelle im Regal nicht fest. */
const DREHUNG_MS = 720;

/** Rückt auf schmalen Bildschirmen das gewählte Buch ins Bild, wenn es außerhalb steht. */
function useInsBild(gewaehlt: string | undefined) {
  const boden = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!gewaehlt) return;
    const t = setTimeout(() => {
      const regal = boden.current;
      const buch = regal?.querySelector('[aria-expanded="true"]');
      if (!regal || !buch) return;
      const { left, right } = buch.getBoundingClientRect();
      const rahmen = regal.getBoundingClientRect();
      if (left < rahmen.left || right > rahmen.right) regal.scrollBy({ left: (left + right - rahmen.left - rahmen.right) / 2, behavior: "smooth" });
    }, DREHUNG_MS);
    return () => clearTimeout(t);
  }, [gewaehlt]);
  return boden;
}

/** Die Bände für das Regal. Wer an einem Buch der Werkstatt beteiligt ist, darf es schon lesen; ins Regal kommt es erst mit dem Veröffentlichen. */
function useRegalbaende() {
  const { gast } = useBibliotheksrechte();
  const { data: alle = [], isLoading } = useDarstellungen();
  const { data: vorgaenge = [], isLoading: wartet } = useVorgaenge({ enabled: !gast });
  const baende = useMemo(() => {
    const verborgen = unveroeffentlicht(vorgaenge);
    return alle.filter((b) => !verborgen.has(b.id));
  }, [alle, vorgaenge]);
  return { baende, laedt: isLoading || wartet };
}

/** Das Bücherregal: jeder Band ein Buch, so dick wie die Zahl seiner Belege. */
export function Regal() {
  const { baende, laedt } = useRegalbaende();
  const { data: themen = [] } = useThemen();
  const { data: karten = [] } = useKarten();
  const { pflegen } = useBibliotheksrechte();
  const [gemerkt, merke] = useMerker("bibliothek-band");
  const epochen = useMemo(() => nachEpochen(baende), [baende]);
  const farben = useMemo(() => einbaende(baende.map((b) => b.id)), [baende]);
  const gewaehlt = baende.find((b) => b.id === gemerkt) ?? epochen.flatMap((e) => e.baende).sort((a, b) => Number(!!b.image) - Number(!!a.image))[0];

  const boden = useInsBild(gewaehlt?.id);

  if (laedt) return <Ladekreis />;
  if (!gewaehlt) {
    return (
      <p className="leise">
        Noch kein Band angelegt.{pflegen && " Unter Verwaltung → „Wissensbibliothek“ lässt sich der Ordner der Bibliothek aus SharePoint einlesen."}
      </p>
    );
  }
  const anzahl = (liste: { presentation_id: string }[], id: string) => liste.filter((e) => e.presentation_id === id).length;
  return (
    <section aria-label="Bände">
      <div className="regalboden" ref={boden}>
        <div className="regal">
          {epochen.map((e) => (
            <div key={e.epoche} role="group" aria-label={e.epoche || "Ohne Epoche"} className="epoche">
              {e.baende.map((b) => (
                <Ruecken
                  key={b.id}
                  band={b}
                  farben={farben.get(b.id)!}
                  dicke={Math.round(Math.min(92, 58 + anzahl(karten, b.id) / 15))}
                  gewaehlt={b === gewaehlt}
                  onWahl={() => merke(b.id)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <Wege band={gewaehlt} themen={anzahl(themen, gewaehlt.id)} karten={anzahl(karten, gewaehlt.id)} />
    </section>
  );
}

/** Die meistgenutzten Quellen als zweites Regal: Je öfter zitiert, desto dicker der Rücken. */
export function Quellenregal() {
  const { data: quellen = [] } = useQuellen();
  const { data: verweise = [] } = useVerweise();
  const [gewaehlt, setGewaehlt] = useState(0);
  const meist = useMemo(() => {
    const stellen = new Map<string, number>();
    for (const v of verweise) if (v.source_id) stellen.set(v.source_id, (stellen.get(v.source_id) ?? 0) + 1);
    return quellen
      .filter((q) => stellen.has(q.id))
      .map((quelle) => ({ quelle, stellen: stellen.get(quelle.id)! }))
      .sort((a, b) => b.stellen - a.stellen)
      .slice(0, QUELLEN_IM_REGAL);
  }, [quellen, verweise]);
  if (meist.length < 2) return null;
  const { quelle, stellen } = meist[gewaehlt] ?? meist[0];
  return (
    <section>
      <h2>Woher wir das wissen</h2>
      <p className="leise">Je dicker der Rücken, desto öfter belegen wir etwas mit dieser Quelle.</p>
      <div className="regalboden klein">
        <div className="regal">
          {meist.map(({ quelle: q, stellen: n }, i) => {
            const farbe = QUELLENFARBEN[streuung(q.id) % QUELLENFARBEN.length];
            return (
              <button
                key={q.id}
                type="button"
                className="band"
                aria-pressed={i === gewaehlt}
                aria-label={`${q.title}, ${n} Belegstellen`}
                onClick={() => setGewaehlt(i)}
                style={masse({ "--breite": `${Math.round(34 + 46 * (n / meist[0].stellen))}px`, "--hoehe": `${196 + (streuung(q.id) % 34)}px`, "--f": farbe, "--t": farbe === "#b9b2a2" ? "#22201b" : "#f4f0e6" })}
              >
                <span className="koerper"><span className="ruecken"><b>{rueckentitel(q.title)}</b><small>{n}</small></span></span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="zur-quelle">
        <Link to={`/intern/bibliothek/quelle/${quelle.id}`}>{quelle.title}</Link>
        <span>{[quelle.year, `an ${stellen} ${stellen === 1 ? "Stelle" : "Stellen"} als Beleg genutzt`].filter(Boolean).join(", ")}</span>
      </p>
    </section>
  );
}
