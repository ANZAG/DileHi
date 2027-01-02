import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Antrag, Stand, Vorgang } from "@/daten/werkstatt";
import { WERKSTATT, istEigen, lage, liegtStill, offene, type Betrachter } from "@/lib/werkstatt";
import { useAntworten, useWecken, useWeiter } from "@/neu/hooks/useWerkstatt";
import { Objektmodell } from "./Objektmodell";
import { Textfeld } from "./Textfeld";

interface Props {
  vorgang: Vorgang;
  /** Fehlt, wenn die Person nicht beteiligt ist. */
  antrag: Antrag | null;
  ich: Betrachter;
}

/** Was bei einem Antrag jetzt ansteht, für die Person, die gerade hinsieht. */
export function Jetzt(props: Props) {
  const inhalt = useInhalt(props);
  if (!inhalt) return null;
  const { vorgang, ich } = props;
  const gold = lage(vorgang, ich).dran || (vorgang.status === "published" && istEigen(vorgang, ich));
  return <section className={`jetzt-dran ${gold ? "gold" : ""}`} aria-live="polite">{inhalt}</section>;
}

const meldung = (titel: string, satz?: ReactNode, tat?: ReactNode) => <><h2>{titel}</h2>{satz && <p>{satz}</p>}{tat && <div>{tat}</div>}</>;

function useInhalt({ vorgang: v, antrag, ich }: Props): ReactNode {
  const weiter = useWeiter();
  const eigen = istEigen(v, ich);
  const buch = v.kind === "book";
  const wer = v.requester_name ?? "Ein früheres Mitglied";
  const leser = v.reader_name ?? "Ein früheres Mitglied";
  const lesen = `${WERKSTATT}/${v.id}/lesen`;
  const frage = eigen ? antrag?.rueckfragen.find((f) => f.answer === null) : undefined;
  const anstossen = ich.leitet && antrag && liegtStill(antrag) && <Anstossen id={v.id} />;
  const zu = (stand: Stand) => weiter.mutate({ id: v.id, zu: stand });

  switch (v.status) {
    case "requested":
      if (ich.leitet && antrag) return <Entscheidung v={antrag} wer={wer} />;
      if (frage) return <Antwort antrag={v.id} frage={frage} />;
      return eigen
        ? meldung("Dein Antrag ist da", "Wir sehen ihn uns an. Bescheid bekommst du über die Glocke.", <Link className="leise-knopf" to={`${WERKSTATT}/${v.id}/antrag`}>Etwas ergänzen</Link>)
        : meldung("Wartet auf die Freigabe", `Beantragt von ${wer}.`);
    case "postponed":
      return ich.leitet && antrag ? <Entscheidung v={antrag} wer={wer} /> : meldung("Zurückgestellt", antrag?.decision_note);
    case "declined": return meldung("Nicht angenommen", antrag?.decision_note);
    case "waiting":
      if (frage) return <Antwort antrag={v.id} frage={frage} />;
      return meldung("Freigegeben", buch ? `Wir bauen ein Buch nach dem anderen. Sobald ${eigen ? "deines" : "dieses"} an der Reihe ist, füllt sich der Einband.` : "Das kommt als Nächstes an die Reihe.", anstossen);
    case "building":
      if (frage) return <Antwort antrag={v.id} frage={frage} />;
      return meldung(
        !buch ? "Wir bauen gerade daran" : v.chapters_done ? `${v.chapters_done} von ${v.chapters_total} Kapiteln sind fertig` : "Wir recherchieren und schreiben",
        eigen && `${antrag?.rueckfragen.length ? "Danke für deine Antwort. " : ""}Wenn du ${buch ? "lesen" : "etwas ansehen"} kannst, meldet sich die Glocke.`,
        anstossen,
      );
    case "review": {
      if (!eigen || !antrag) return meldung(`${wer} prüft`, buch && "Danach liest eine zweite Person gegen.");
      if (!buch) return <Modellpruefung v={antrag} />;
      const angefangen = v.chapters_passed + offene(antrag.anmerkungen).length > 0;
      return meldung(
        "Dein Buch ist zum Prüfen da",
        angefangen ? `${v.chapters_passed} von ${v.chapters_done} Kapiteln passen schon.` : `${v.chapters_done} Kapitel. Lies in Ruhe und schreib dazu, was nicht stimmt oder fehlt.`,
        <Link className="knopf" to={lesen}>{angefangen ? "Weiterlesen" : "Jetzt lesen"}</Link>,
      );
    }
    case "revising": {
      if (frage) return <Antwort antrag={v.id} frage={frage} />;
      const offen = antrag ? offene(antrag.anmerkungen).length : 0;
      return meldung(
        "Anmerkungen sind abgeschickt",
        `${offen > 1 ? `${offen} Anmerkungen werden` : offen === 1 ? "Eine Anmerkung wird" : "Sie werden"} eingearbeitet.${eigen ? " Danach meldet sich die Glocke." : ""}`,
        anstossen,
      );
    }
    case "second_reading":
      if (v.second_reader === ich.id) return meldung(`${wer} bittet dich ums Gegenlesen`, "Stimmt, was da steht? Mit deinem Ja kann das Buch in die Bibliothek.", <Link className="knopf" to={lesen}>Jetzt lesen</Link>);
      return meldung(
        `${leser} liest gegen`,
        eigen && "Danach kannst du veröffentlichen.",
        eigen && <button type="button" className="leise-knopf" disabled={weiter.isPending} onClick={() => zu("review")}>Jemand anderen fragen</button>,
      );
    case "approved":
      return eigen
        ? meldung(`${leser} gibt das Buch frei`, "Mit dem nächsten Tipp steht es für alle Mitglieder in der Bibliothek.", <button type="button" className="knopf" disabled={weiter.isPending} onClick={() => zu("published")}>Veröffentlichen</button>)
        : meldung("Gegengelesen", `${wer} veröffentlicht das Buch.`);
    case "published":
      return buch
        ? meldung(eigen ? "Dein Buch steht im Regal" : "Steht im Regal", "Alle Mitglieder können es jetzt lesen.", v.presentation_id && <Link className="knopf" to={`/intern/bibliothek/${v.presentation_id}`}>Aufschlagen</Link>)
        : meldung("Steht in der Bibliothek", "Alle Mitglieder können es ansehen und drehen.", v.plate_id && <Link className="knopf" to={`/intern/bibliothek/tafel/${v.plate_id}`}>Ansehen</Link>);
    default: return null;
  }
}

/** Startet Claude noch einmal, wenn ein Lauf abgebrochen ist. Sonst ginge es erst mit dem täglichen Lauf weiter. */
function Anstossen({ id }: { id: string }) {
  const wecken = useWecken();
  if (wecken.isSuccess) return <p>Claude ist gestartet.</p>;
  return <button type="button" className="knopf" disabled={wecken.isPending} onClick={() => wecken.mutate(id)}>Jetzt daran arbeiten lassen</button>;
}

function Antwort({ antrag, frage }: { antrag: string; frage: Antrag["rueckfragen"][number] }) {
  const [text, setText] = useState("");
  const antworten = useAntworten();
  return (
    <>
      <h2>Eine Frage an dich</h2>
      <p>{frage.question}</p>
      <Textfeld aria-label="Deine Antwort" value={text} onText={setText} placeholder="Deine Antwort" />
      <div><button type="button" className="knopf" disabled={!text.trim() || antworten.isPending} onClick={() => antworten.mutate({ id: antrag, frage: frage.id, antwort: text.trim() }, { onSuccess: () => setText("") })}>Antworten</button></div>
    </>
  );
}

/** Was nur aus 3D-Modellen besteht, prüft das Mitglied gleich hier; gegenlesen muss es niemand. */
function Modellpruefung({ v }: { v: Antrag }) {
  const [text, setText] = useState<string | null>(null);
  const weiter = useWeiter();
  return (
    <>
      <h2>Fertig zum Ansehen</h2>
      <p>Drehen geht mit dem Finger oder der Maus. Stimmen Form, Größe und Farbe?</p>
      {v.plate_id && <Objektmodell tafel={v.plate_id} />}
      {text !== null && <Textfeld aria-label="Was stimmt nicht?" hoechstens={2000} autoFocus value={text} onText={setText} placeholder="Was stimmt nicht?" />}
      <div>
        {text === null ? (
          <>
            <button type="button" className="knopf" disabled={weiter.isPending} onClick={() => weiter.mutate({ id: v.id, zu: "published" })}>Passt, veröffentlichen</button>
            <button type="button" className="leise-knopf" onClick={() => setText("")}>Etwas stimmt nicht</button>
          </>
        ) : (
          <>
            <button type="button" className="knopf" disabled={!text.trim() || weiter.isPending} onClick={() => weiter.mutate({ id: v.id, zu: "revising", notiz: text.trim() })}>Abschicken</button>
            <button type="button" className="leise-knopf" onClick={() => setText(null)}>Abbrechen</button>
          </>
        )}
      </div>
    </>
  );
}

const anzahl = (n: number, eins: string, viele: string) => n > 0 && `${n} ${n === 1 ? eins : viele}`;

const beigelegt = (v: Antrag) => [
  anzahl(v.source_ids.length, "aus der Sammlung", "aus der Sammlung"),
  anzahl(v.links.length, "Internetseite", "Internetseiten"),
  anzahl(v.dateien.length, "eigene Datei", "eigene Dateien"),
].filter(Boolean).join(", ") || "Keine angegeben";

/** Was vor dem Ja zu bedenken ist. Die Einschätzung schreibt Claude; freigeben kann nur ein Mensch. */
function Entscheidung({ v, wer }: { v: Antrag; wer: string }) {
  const [grund, setGrund] = useState("");
  const [nein, setNein] = useState<"postponed" | "declined" | null>(null);
  const weiter = useWeiter();
  const zurueckgestellt = v.status === "postponed";
  return (
    <>
      <h2>Soll {v.kind === "book" ? "dieses Buch" : "dieser Wunsch"} gebaut werden?</h2>
      <dl>
        {v.assessment && <div><dt>Einschätzung</dt><dd>{v.assessment}</dd></div>}
        {zurueckgestellt && v.decision_note && <div><dt>Zurückgestellt</dt><dd>{v.decision_note}</dd></div>}
        {v.kind === "book" && <div><dt>Quellen</dt><dd>{beigelegt(v)}</dd></div>}
        {v.models.length > 0 && <div><dt>In 3D</dt><dd>{v.models.join(", ")}</dd></div>}
      </dl>
      {nein ? (
        <>
          <Textfeld aria-label={`Nachricht an ${wer}`} hoechstens={2000} autoFocus value={grund} onText={setGrund} placeholder={`Ein Satz an ${wer}, warum`} />
          <div>
            <button type="button" className="knopf" disabled={!grund.trim() || weiter.isPending} onClick={() => weiter.mutate({ id: v.id, zu: nein, notiz: grund.trim() })}>{nein === "postponed" ? "Zurückstellen" : "Ablehnen"}</button>
            <button type="button" className="leise-knopf" onClick={() => setNein(null)}>Abbrechen</button>
          </div>
        </>
      ) : (
        <div>
          <button type="button" className="knopf" disabled={weiter.isPending} onClick={() => weiter.mutate({ id: v.id, zu: "waiting" })}>Freigeben</button>
          {!zurueckgestellt && <button type="button" className="leise-knopf" onClick={() => setNein("postponed")}>Später</button>}
          <button type="button" className="leise-knopf" onClick={() => setNein("declined")}>Ablehnen</button>
        </div>
      )}
    </>
  );
}
