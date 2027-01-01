import { useState, type FormEvent } from "react";
import { nachMuster } from "@/lib/datumsmuster";
import { Minus, Plus, Trash2, TriangleAlert } from "lucide-react";
import type { AllergyNote, CateringDay } from "@/neu/components/evaluation/EvalCatering";
import type { Person } from "@/neu/components/anmeldung/auswertung";
import { Abschnitt } from "@/neu/components/anmeldung/Dashboard";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { Loeschzeile, Zaehler, Zustaendig, kuerzel, type Mitglied } from "@/neu/components/planung/Bausteine";
import { useGerichte } from "./daten";
import Zettel from "@/neu/components/planung/Zettel";
import { allergieHinweise, hochgerechnet, kochbuch, leseZutat, mengeAlsText, ohneEinkauf, portionenVon, type Mahlzeit } from "./kueche";

interface Props {
  alle: Mahlzeit[];
  /** Name der Veranstaltung, für den Ausdruck. */
  titel?: string;
  tage: CateringDay[];
  allergien: AllergyNote[];
  personen: Person[];
  mitglieder: Mitglied[];
  ich?: string;
  /** Ohne Angabe nur Anzeige. */
  onChange?: (m: Mahlzeit) => void;
}

/** Wer an einem Tag anders isst, als Satz für die Köchin oder den Koch. */
function anders(tag: CateringDay | undefined) {
  const teile = Object.entries(tag?.byDiet ?? {}).filter(([k, n]) => n > 0 && k !== "—" && !/keine einschr/i.test(k)).map(([k, n]) => `${n} ${k.toLowerCase()}`);
  return teile.length ? `Davon ${teile.join(", ")}.` : "";
}

/** Was es wann gibt: je Tag die Mahlzeiten, aufgeklappt mit Rezept und Mengen. */
export default function Essensplan({ alle, titel, tage, allergien, personen, mitglieder, ich, onChange }: Props) {
  const [offen, setOffen] = useState<string | null>(null);
  const [neu, setNeu] = useState<{ tag: string; art: string } | null>(null);
  const { data: frueher = [] } = useGerichte();
  const buch = kochbuch(frueher);
  const dazu = (e: FormEvent) => {
    e.preventDefault();
    if (!neu?.art.trim()) return;
    const m: Mahlzeit = { id: crypto.randomUUID(), tag: neu.tag, art: neu.art.trim() };
    onChange?.(m);
    setOffen(m.id);
    setNeu(null);
  };
  const rezepte = alle.filter((m) => m.gericht && (m.zutaten?.length || m.zubereitung));
  return (
    <>
      {rezepte.length > 0 && (
        <Zettel name="Rezepte" titel={titel} hinweis="Mengen für eure Portionen und wie es gekocht wird" abschnitte={rezepte.map((m) => [
          `${nachMuster(m.tag, "EEEE")}, ${m.art}: ${m.gericht} für ${portionenVon(m, tage)}`,
          [
            ...(m.zutaten ?? []).map((z) => [mengeAlsText({ menge: hochgerechnet(z, m.rezeptFuer ?? 10, portionenVon(m, tage)), einheit: z.einheit }), z.name].filter(Boolean).join(" ")),
            ...(m.zubereitung ? [m.zubereitung] : []),
          ],
        ])} />
      )}
      {tage.map((t) => (
        <Abschnitt key={t.day} titel={nachMuster(t.day, "EEEE, d. MMMM")} zusatz={<span className="plan-wann">{t.total} Leute</span>}>
          <ul className="mahlzeiten">
            {alle.filter((m) => m.tag === t.day).map((m) => {
              const auf = offen === m.id;
              const koch = mitglieder.find((x) => x.id === m.koch)?.display_name;
              return (
                <li key={m.id} className={auf ? "offen" : ""}>
                  <button type="button" aria-expanded={auf} onClick={() => setOffen(auf ? null : m.id)}>
                    <span>{m.art}</span>
                    <span>{(!auf || !onChange) && <><b className={m.gericht ? "" : "leer"}>{m.gericht || "Noch nichts geplant"}</b>{m.gericht && <small>{[`${portionenVon(m, tage)} Portionen`, !m.zutaten?.length && !ohneEinkauf(m.gericht) && "Zutaten fehlen"].filter(Boolean).join(", ")}</small>}</>}</span>
                    {koch && !auf && <i className="kopfzeichen" title={koch} aria-label={`Kocht: ${koch}`}>{kuerzel(koch)}</i>}
                    {auf ? <Minus size={20} aria-hidden /> : <Plus size={20} aria-hidden />}
                  </button>
                  {auf && (
                    <Bearbeiten
                      m={m} portionen={portionenVon(m, tage)} hinweis={anders(t)} buch={buch} geplant={alle.map((x) => x.gericht)} mitglieder={mitglieder} ich={ich} onChange={onChange}
                      allergien={allergien.filter((a) => personen.some((p) => p.name === a.name && p.tage.includes(m.tag)))}
                    />
                  )}
                </li>
              );
            })}
          </ul>
          {onChange && (neu?.tag === t.day ? (
            <form className="aufgabe-neu" onSubmit={dazu}>
              <input autoFocus value={neu.art} onChange={(e) => setNeu({ ...neu, art: e.target.value })} aria-label="Name der Mahlzeit" placeholder="z. B. Kaffee und Kuchen" />
              <button type="submit" className="rund" aria-label="Mahlzeit hinzufügen" disabled={!neu.art.trim()}><Plus size={20} /></button>
            </form>
          ) : <button type="button" className="punkt-weg mehr" onClick={() => setNeu({ tag: t.day, art: "" })}><Plus size={18} aria-hidden /> Weitere Mahlzeit</button>)}
        </Abschnitt>
      ))}
    </>
  );
}

function Bearbeiten({ m, portionen, hinweis, buch, geplant, allergien, mitglieder, ich, onChange }: {
  m: Mahlzeit; portionen: number; hinweis: string; buch: Mahlzeit[]; geplant: (string | undefined)[]; allergien: AllergyNote[]; mitglieder: Mitglied[]; ich?: string; onChange?: (m: Mahlzeit) => void;
}) {
  const [gericht, setGericht] = useState(m.gericht ?? "");
  const [zutat, setZutat] = useState("");
  const [faelltAus, setFaelltAus] = useState(false);
  const zutaten = m.zutaten ?? [];
  const rezeptFuer = m.rezeptFuer ?? 10;
  const andersViele = rezeptFuer !== portionen;
  const aendere = (was: Partial<Mahlzeit>) => onChange?.({ ...m, ...was });
  const vorschlaege = zutaten.length > 0 ? [] : buch.filter((b) => (gericht.trim() ? b.gericht!.toLowerCase().includes(gericht.trim().toLowerCase()) : !geplant.includes(b.gericht))).slice(0, 4);
  const warnungen = allergieHinweise(zutaten, allergien);
  const dazu = (e: FormEvent) => {
    e.preventDefault();
    const z = leseZutat(zutat);
    if (!z) return;
    aendere({ gericht: gericht.trim() || undefined, zutaten: [...zutaten, { id: crypto.randomUUID(), ...z }] });
    setZutat("");
  };
  return (
    <div className="mahlzeit">
      {onChange && <input className="gericht" value={gericht} onChange={(e) => setGericht(e.target.value)} onBlur={() => gericht.trim() !== (m.gericht ?? "") && aendere({ gericht: gericht.trim() || undefined })} aria-label={`Gericht: ${m.art}`} placeholder="Was gibt es?" />}
      {onChange && vorschlaege.length > 0 && (
        <div className="schongekocht">
          <span>Schon gekocht:</span>
          {vorschlaege.map((v) => <button key={v.gericht} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setGericht(v.gericht!); aendere({ gericht: v.gericht, rezeptFuer: v.rezeptFuer, zubereitung: v.zubereitung, zutaten: v.zutaten!.map((z) => ({ ...z, id: crypto.randomUUID() })) }); }}>{v.gericht}</button>)}
        </div>
      )}
      <div className="plan-zaehler">
        <Zaehler was="Portionen" wert={portionen} sperre={!onChange} onChange={(n) => aendere({ portionen: n || undefined })} />
        <div className="stufen zaehler"><span>Kocht</span><Zustaendig wer={m.koch} mitglieder={mitglieder} ich={ich} wofuer={m.gericht || m.art} onWahl={onChange && ((koch) => aendere({ koch }))} /></div>
      </div>
      {(hinweis || allergien.length > 0) && <p className="dash-hinweis">{[hinweis, ...allergien.map((a) => `${a.name}: ${a.text}.`)].filter(Boolean).join(" ")}</p>}

      <h3>Zutaten</h3>
      {zutaten.length > 0 && (
        <ul className="zutaten">
          <li className="zutatenkopf" aria-hidden><b /><span>Rezept für {rezeptFuer}</span><strong>{andersViele && `Für ${portionen}`}</strong>{onChange && <i />}</li>
          {zutaten.map((z) => (
            <Loeschzeile key={z.id} was={z.name} onWeg={onChange && (() => aendere({ zutaten: zutaten.filter((x) => x.id !== z.id) }))}>{(papierkorb) => <>
              <b>{z.name}</b><span>{mengeAlsText(z)}</span><strong>{andersViele && mengeAlsText({ menge: hochgerechnet(z, rezeptFuer, portionen), einheit: z.einheit })}</strong>
              {papierkorb}
            </>}</Loeschzeile>
          ))}
        </ul>
      )}
      {warnungen.map((w) => <p key={w.name + w.zutat} className="allergiewarnung"><TriangleAlert size={20} aria-hidden /> {w.zutat} prüfen: {w.name} hat „{w.allergie}“ angegeben.</p>)}
      {!onChange && m.zubereitung && <><h3>Zubereitung</h3><p className="zubereitung">{m.zubereitung}</p></>}
      {onChange && (
        <>
          <form className="aufgabe-neu" onSubmit={dazu}>
            <input value={zutat} onChange={(e) => setZutat(e.target.value)} aria-label="Neue Zutat" placeholder="z. B. 500 g Linsen" />
            <button type="submit" className="rund" aria-label="Zutat hinzufügen" disabled={!zutat.trim()}><Plus size={20} /></button>
          </form>
          <div className="plan-zaehler"><Zaehler was="Die Mengen im Rezept reichen für" wert={rezeptFuer} onChange={(n) => aendere({ rezeptFuer: n || undefined })} /></div>
          <h3>Zubereitung</h3>
          <textarea key={m.gericht} rows={m.zubereitung ? 5 : 2} defaultValue={m.zubereitung} aria-label={`Zubereitung: ${m.gericht || m.art}`} placeholder="Wie wird es gekocht?" onBlur={(e) => e.target.value.trim() !== (m.zubereitung ?? "") && aendere({ zubereitung: e.target.value.trim() || undefined })} />
          {faelltAus
            ? <Rueckfrage frage={`${m.art} streichen?`} hinweis="Gericht und Zutaten sind dann auch weg." bestaetigen="Ja, streichen" onAbbrechen={() => setFaelltAus(false)} onBestaetigen={() => onChange({ id: m.id, tag: m.tag, art: m.art, entfaellt: true })} />
            : <button type="button" className="punkt-weg" onClick={() => setFaelltAus(true)}><Trash2 size={18} aria-hidden /> Diese Mahlzeit fällt aus</button>}
        </>
      )}
    </div>
  );
}
