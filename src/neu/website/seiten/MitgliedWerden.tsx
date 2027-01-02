import { useEffect } from "react";
import { Check } from "lucide-react";
import { Link } from "react-router-dom";
import SEO from "@/components/SEO";
import { MitSatzungslink } from "@/components/MitSatzungslink";
import FormFieldRenderer from "@/components/event-forms/FormFieldRenderer";
import { ZWECK, type Mitgliedsantrag } from "@/hooks/useMitgliedsantrag";
import type { Antragsfeld } from "@/hooks/useAntragsfelder";
import { euro } from "@/lib/geld";
import "./mitgliedWerden.css";

/** Was nach dem Absenden geschieht. */
const ABLAUF = [
  ["Der Vorstand liest deinen Antrag", "Fehlt etwas, meldet er sich bei dir."],
  ["Die Mitglieder beraten", "Alle Mitglieder haben sieben Tage Zeit, sich zu äußern und abzustimmen."],
  ["Du bekommst Bescheid", "Bei einer Aufnahme kommt die Einladung zum Mitgliederbereich per E-Mail."],
];

interface Teil { titel: string; hinweis: string | null; felder: Antragsfeld[] }

/** Jede Zwischenüberschrift aus der Verwaltung beginnt einen eigenen Teil. */
const inTeile = (felder: Antragsfeld[]) => felder.reduce<Teil[]>((alle, f) => {
  if (f.type === "section") alle.push({ titel: f.label, hinweis: f.description, felder: [] });
  else if (alle.length) alle[alle.length - 1].felder.push(f);
  else alle.push({ titel: "Deine Angaben", hinweis: null, felder: [f] });
  return alle;
}, []);

/** Der Mitgliedsantrag in der Gestaltung der neuen Website. */
export default function MitgliedWerden({ antrag }: { antrag: Mitgliedsantrag }) {
  const {
    form, set, felder, feldWert, setzeFeld, arten, modell, betrag,
    erklaerung, zustimmungen, datenschutz, statutes_link, website, setWebsite,
    fehlende, handleSubmit, submitting, submitted, error, org_name, org_short_name,
  } = antrag;

  // Die Bestätigung ist kürzer als das Formular; ohne den Sprung stünde man im Fuß der Seite.
  useEffect(() => {
    if (submitted) window.scrollTo(0, 0);
  }, [submitted]);

  if (submitted) {
    return (
      <div className="mw" role="status">
        <header><h1>Danke, {form.first_name}</h1><p>Dein Antrag ist bei uns eingegangen. So geht es jetzt weiter.</p></header>
        <Ablauf />
        <Link to="/verein" className="mw-link">Mehr über unseren Verein</Link>
      </div>
    );
  }

  return (
    <>
      <SEO
        title={`Mitglied werden bei ${org_short_name}`}
        description={`Aufnahmeantrag für ${org_name}: Angaben ausfüllen, absenden, fertig. Der Vorstand meldet sich anschließend bei dir.`}
      />
      <form className="mw" noValidate onSubmit={(e) => { e.preventDefault(); if (!submitting) void handleSubmit(); }}>
        <header>
          <h1>Mitglied werden</h1>
          <p>Füll den Antrag aus und schick ihn ab. Alles Weitere läuft per E-Mail.</p>
        </header>

        {inTeile(felder).map((teil) => (
          <section key={teil.titel}>
            <div><h2>{teil.titel}</h2>{teil.hinweis && <p>{teil.hinweis}</p>}</div>
            <div className="mw-felder">
              {teil.felder.map((feld) => (
                <div key={feld.id} data-feld={feld.id} data-spalte={feld.column_name ?? "extra"}>
                  <FormFieldRenderer
                    field={feld}
                    value={feldWert(feld)}
                    onChange={(v) => setzeFeld(feld, v)}
                    zweck={feld.column_name ? ZWECK[feld.column_name] : undefined}
                  />
                </div>
              ))}
            </div>
          </section>
        ))}

        <section>
          <div><h2>Mitgliedschaft</h2></div>
          <div>
            {arten.length > 1 && (
              <Wahl
                name="membership_type"
                frage="Art der Mitgliedschaft"
                wert={form.membership_type}
                onWechsel={(v) => set("membership_type", v)}
                antworten={arten.map((a) => ({
                  wert: a.key,
                  text: a.label,
                  zusatz: modell === "fest" && a.amount !== null ? `${euro(a.amount)} im Jahr` : a.description ?? undefined,
                }))}
              />
            )}
            {modell === "fest" && (
              <>
                <Wahl
                  name="contribution_interval"
                  frage="Jahresbeitrag"
                  wert={form.contribution_interval}
                  onWechsel={(v) => set("contribution_interval", v)}
                  antworten={[
                    { wert: "jaehrlich", text: "Jährlich", zusatz: euro(betrag) },
                    { wert: "halbjaehrlich", text: "Halbjährlich", zusatz: `2 × ${euro(betrag / 2)}` },
                  ]}
                />
                <p className="mw-leise">Wohin du überweist, schreiben wir dir nach der Aufnahme.</p>
              </>
            )}
            {modell === "umlage" && <p>Ein fester Beitrag wird nicht erhoben. Die Mitglieder beteiligen sich anteilig an den Unkosten des Jahres.</p>}
            {modell === "keiner" && <p>Ein Mitgliedsbeitrag wird nicht erhoben.</p>}
          </div>
        </section>

        <section>
          <div><h2>Einverständnis</h2></div>
          <div>
            {erklaerung.map((zeile, i) => <p key={zeile} className={i ? undefined : "mw-satz"}>{zeile}</p>)}
            <Zustimmung
              feld="satzung" text={zustimmungen[0] ?? ""} verlinken={statutes_link}
              gegeben={form.statutes_accepted} onWechsel={(gegeben) => set("statutes_accepted", gegeben)}
            />
            <Zustimmung
              feld="datenverarbeitung" text={zustimmungen[1] ?? ""} verlinken={statutes_link}
              gegeben={form.data_processing_accepted} onWechsel={(gegeben) => set("data_processing_accepted", gegeben)}
            />
            {datenschutz && <p className="mw-leise">{datenschutz}</p>}
          </div>
        </section>

        {/* Für Menschen unsichtbar; Programme, die Formulare füllen, tragen hier etwas ein. */}
        <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
          <label htmlFor="website">Website (bitte freilassen)</label>
          <input id="website" type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </div>

        <section>
          <div><h2>So geht es weiter</h2></div>
          <div>
            <Ablauf />
            {error && <p role="alert" className="mw-fehlt">{error}</p>}
            {fehlende.length > 0 && (
              <p role="alert" className="mw-fehlt"><b>Es fehlt noch:</b> {fehlende.map((f) => f.label).join(", ")}</p>
            )}
            <button type="submit" className="mw-senden" disabled={submitting}>{submitting ? "Wird gesendet …" : "Antrag absenden"}</button>
            <p className="mw-leise">Mit dem Absenden bestätigst du die Erklärungen. Als Eintrittsdatum gilt das Datum des Antrags. Felder mit * brauchen wir.</p>
          </div>
        </section>
      </form>
    </>
  );
}

function Ablauf() {
  return (
    <ol className="mw-ablauf">
      {ABLAUF.map(([titel, text]) => <li key={titel}><b>{titel}</b><span>{text}</span></li>)}
    </ol>
  );
}

/** Eine Frage mit runden Antwortknöpfen; mit den Pfeiltasten bedienbar, weil es echte Auswahlfelder sind. */
function Wahl({ name, frage, wert, antworten, onWechsel }: {
  name: string;
  frage: string;
  wert: string;
  antworten: { wert: string; text: string; zusatz?: string }[];
  onWechsel: (wert: string) => void;
}) {
  return (
    <fieldset className="mw-wahl">
      <legend>{frage}</legend>
      <div>
        {antworten.map((a) => (
          <label key={a.wert}>
            <input type="radio" name={name} value={a.wert} checked={wert === a.wert} onChange={() => onWechsel(a.wert)} />
            <span><b>{a.text}</b>{a.zusatz && <small>{a.zusatz}</small>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Zustimmung({ feld, text, verlinken, gegeben, onWechsel }: {
  /** Name, unter dem die Prüfung das Feld findet und anspringt. */
  feld: string;
  text: string;
  verlinken: boolean;
  gegeben: boolean;
  onWechsel: (gegeben: boolean) => void;
}) {
  return (
    <label data-feld={feld} className="mw-ja">
      <input type="checkbox" aria-required="true" checked={gegeben} onChange={(e) => onWechsel(e.target.checked)} />
      <i aria-hidden="true"><Check size={18} strokeWidth={2.6} /></i>
      <span><MitSatzungslink text={text} verlinken={verlinken} /> *</span>
    </label>
  );
}
