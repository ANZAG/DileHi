import { useMutation } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { entferneDateien } from "@/daten/ablage";
import { aufCent, euro, euroKurz, zahlAus } from "@/lib/geld";
import type { Auslage } from "@/lib/auslagen";
import type { Person } from "@/neu/components/anmeldung/auswertung";
import Aufklapper from "@/neu/components/anmeldung/Aufklapper";
import { Abschnitt, zahlwort } from "@/neu/components/anmeldung/Dashboard";
import { Haken, type Mitglied } from "@/neu/components/planung/Bausteine";
import Zettel from "@/neu/components/planung/Zettel";
import Ausgaben, { Eintragen } from "./Ausgaben";
import { useLetztesEssensgeld } from "./daten";
import { eingesammelt as eingesammeltes, gleicheAus, schaetze, type Ausgleich, type Essensgeld, type Schaetzung, type Vorschuss } from "./essensgeld";
import type { Mahlzeit } from "./kueche";

const STAND: Record<Auslage["status"], string> = { submitted: "bei der Kasse", approved: "genehmigt", paid: "erstattet", rejected: "abgelehnt" };

/** Liest auch „12 €“, wie das Feld einen Betrag selbst anzeigt. */
const betragAus = (text: string) => aufCent(zahlAus(text.replace("€", "")));

/** Eurobetrag, der erst beim Verlassen des Felds gespeichert wird. */
function Betrag({ was, wert, onChange, platzhalter = "0 €" }: { was: string; wert?: number; onChange?: (n: number | undefined) => void; platzhalter?: string }) {
  return <input key={wert ?? "leer"} className="betragfeld" inputMode="decimal" aria-label={was} disabled={!onChange} defaultValue={wert ? euroKurz(wert) : ""} placeholder={platzhalter}
    onFocus={(e) => e.target.select()} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
    onBlur={(e) => { const n = betragAus(e.target.value) || undefined; if (n !== wert) onChange?.(n); }} />;
}

interface Teil { geld: Essensgeld; schaetzung: Schaetzung; aendere?: (patch: Partial<Essensgeld>) => void }

/** Preise je Portion; daraus entsteht, was das Essen kosten wird. */
function Preise({ geld, schaetzung, aendere }: Teil) {
  const { data: letztes } = useLetztesEssensgeld();
  const leer = schaetzung.kosten === 0;
  return (
    <>
      <ul className="preise">
        {schaetzung.arten.map(({ art, portionen }) => (
          <li key={art}><p><b>{art}</b><small>{zahlwort(portionen, "Portion", "Portionen")}</small></p>
            <Betrag was={`${art}, Euro je Portion`} wert={geld.saetze?.[art]} onChange={aendere && ((n) => aendere({ saetze: { ...geld.saetze, [art]: n ?? 0 } }))} />
            <strong>{euroKurz(aufCent((geld.saetze?.[art] ?? 0) * portionen))}</strong></li>
        ))}
        <li><p><b>Außerdem</b><small>Holzkohle, Getränke, Spülmittel</small></p>
          <Betrag was="Außerdem, Euro zusammen" wert={geld.dazu} onChange={aendere && ((dazu) => aendere({ dazu }))} />
          <strong>{euroKurz(geld.dazu ?? 0)}</strong></li>
      </ul>
      {leer && letztes?.saetze && aendere
        ? <button type="button" className="punkt-dazu" onClick={() => aendere({ saetze: letztes.saetze, dazu: letztes.dazu })}>Preise vom letzten Mal übernehmen</button>
        : <p className="dash-hinweis">Links der Preis für eine Portion, rechts alles zusammen.{letztes?.wirklich ? ` Beim letzten Mal waren es am Ende ${euro(letztes.wirklich)} je Person und Tag, hier sind es ${euro(schaetzung.kosten / Math.max(1, schaetzung.personentage))}.` : ""}</p>}
    </>
  );
}

const tageText = (v: Vorschuss) => zahlwort(v.person.tage.length, "Tag", "Tage");

/** Pool verlinken, Beträge verschicken und abhaken, wer eingezahlt hat. */
function Einsammeln({ geld, schaetzung, aendere, titel }: Teil & { titel?: string }) {
  const { vorschuss, soll } = schaetzung;
  const adresse = geld.link && !/^https?:\/\//i.test(geld.link) ? `https://${geld.link}` : geld.link;
  const zahle = (v: Vorschuss, betrag: number | undefined) => {
    const gezahlt = { ...geld.gezahlt };
    if (betrag) gezahlt[v.person.id] = { betrag, name: v.person.name, userId: v.person.userId ?? undefined }; else delete gezahlt[v.person.id];
    aendere?.({ gezahlt });
  };
  const betraege = [...new Set(vorschuss.map((v) => v.betrag))].sort((a, b) => b - a);
  return (
    <>
      <div className="poollink">
        <input key={geld.link ?? "leer"} type="url" inputMode="url" aria-label="Link zum PayPal-Pool" placeholder="Link zum PayPal-Pool" defaultValue={geld.link} disabled={!aendere}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={(e) => { const link = e.target.value.trim() || undefined; if (link !== geld.link) aendere?.({ link }); }} />
        {adresse && <a className="rund" href={adresse} target="_blank" rel="noopener noreferrer" aria-label="Pool öffnen" title="Pool öffnen"><ExternalLink size={19} /></a>}
      </div>
      {!geld.link && <p className="dash-hinweis pooltipp">In PayPal unter „Geld sammeln“ einen Pool anlegen, als Ziel {euroKurz(soll)} eintragen und den Link hier einfügen.</p>}
      <Zettel name="Nachricht an alle" kopf={`Essensgeld${titel ? `, ${titel}` : ""}`} hinweis={geld.link ? "Mit allen Beträgen und dem Link" : "Mit allen Beträgen, der Link fehlt noch"}
        abschnitte={[
          ["So viel gibt jeder vorher", betraege.map((b) => `${euroKurz(b)}: ${vorschuss.filter((v) => v.betrag === b).map((v) => v.person.name).join(", ")}`)],
          ["Hier einzahlen", adresse ? [adresse] : []],
          ["Am Ende", ["Was übrig bleibt, bekommt ihr zurück. Reicht es nicht, legen alle noch etwas nach."]],
        ]} />
      <ul className="zahler">
        {vorschuss.map((v) => {
          const da = geld.gezahlt?.[v.person.id]?.betrag;
          return (
            <li key={v.person.id} className={da !== undefined && da >= v.betrag ? "fertig" : ""}>
              {aendere && <Haken an={da !== undefined && da >= v.betrag} was={`${v.person.name} hat eingezahlt`} onTipp={() => zahle(v, da !== undefined && da >= v.betrag ? undefined : v.betrag)} />}
              <p><b>{v.person.name}</b><small>{da !== undefined && da < v.betrag ? `${tageText(v)}, es fehlen noch ${euroKurz(v.betrag - da)}` : tageText(v)}</small></p>
              {da === undefined ? <strong>{euroKurz(v.betrag)}</strong> : <Betrag was={`Von ${v.person.name} eingezahlt`} wert={da} onChange={aendere && ((n) => zahle(v, n))} />}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Wer nach dem Lager etwas zurückbekommt und wer noch etwas dazugibt. */
function Ausgleichen({ zeilen, geld, aendere, titel }: { zeilen: Ausgleich[]; geld: Essensgeld; aendere?: Teil["aendere"]; titel?: string }) {
  const zurueck = zeilen.filter((z) => z.saldo > 0);
  const nach = zeilen.filter((z) => z.saldo < 0);
  const ueberweise = (z: Ausgleich) => {
    const beglichen = { ...geld.beglichen };
    if (z.offen === 0) delete beglichen[z.id]; else beglichen[z.id] = z.saldo;
    aendere?.({ beglichen });
  };
  const liste = (ueberschrift: string, wer: Ausgleich[]) => wer.length > 0 && (
    <Abschnitt titel={ueberschrift}>
      <ul className="zahler">
        {wer.map((z) => (
          <li key={z.id} className={z.offen === 0 ? "fertig" : ""}>
            {aendere && <Haken an={z.offen === 0} was={`${z.name}: erledigt`} onTipp={() => ueberweise(z)} />}
            <p><b>{z.name}</b><small>{z.gegeben > 0 ? `${euro(z.gegeben)} gegeben, ${euro(z.anteil)} verbraucht` : "noch nichts gegeben"}</small></p>
            <strong>{euro(Math.abs(z.offen || z.saldo))}</strong>
          </li>
        ))}
      </ul>
    </Abschnitt>
  );
  const text = (wer: Ausgleich[]) => wer.map((z) => `${z.name}: ${euro(Math.abs(z.saldo))}`);
  return (
    <>
      {zurueck.length + nach.length > 0 && <Zettel name="Nachricht an alle" kopf={`Essensgeld, Ausgleich${titel ? `, ${titel}` : ""}`} hinweis="Wer etwas zurückbekommt und wer noch etwas gibt" abschnitte={[["Bekommt zurück", text(zurueck)], ["Gibt noch dazu", text(nach)]]} />}
      {liste("Bekommt zurück", zurueck)}
      {liste("Gibt noch dazu", nach)}
    </>
  );
}

/** Balken unter der großen Zahl; schwarz, wenn mehr ausgegeben als geplant ist. */
function Balken({ da, von }: { da: number; von: number }) {
  return von > 0 ? <span className={`kostenbalken${da > von ? " drueber" : ""}`} aria-hidden><i style={{ width: `${Math.min(100, (da / von) * 100)}%` }} /></span> : null;
}

/**
 * Das Geld für das Essen: vorher schätzen, einsammeln, Ausgaben eintragen und am
 * Ende ausgleichen. Zahlt der Verein, bleiben Schätzung und Ausgaben, und jede
 * Ausgabe geht als Auslage an die Kasse.
 */
export default function Essensgeldseite({ eventId, titel, plan, personen, geld, auslagen, siehtAlle, mitglieder, ich, onChange }: {
  eventId: string;
  titel?: string;
  plan: Mahlzeit[];
  personen: Person[];
  geld: Essensgeld;
  /** Fehlt, wenn der Verein keine Auslagen führt; dann können nur alle zusammenlegen. */
  auslagen?: Auslage[];
  /** Ob jemand sehen darf, was andere ausgelegt haben. */
  siehtAlle: boolean;
  mitglieder: Mitglied[];
  ich?: string;
  /** Ohne Angabe nur Anzeige, und vom Geld der anderen ist nichts zu sehen. */
  onChange?: (geld: Essensgeld) => void;
}) {
  const nameVon = (id: string) => mitglieder.find((m) => m.id === id)?.display_name;
  const schaetzung = schaetze(plan, personen, geld);
  const aendere = onChange && ((patch: Partial<Essensgeld>) => onChange({ ...geld, ...patch }));
  const verein = geld.zahlt === "verein" && !!auslagen;
  const { kosten, soll, ganz, vorschuss, personentage } = schaetzung;
  const ausgegeben = verein ? auslagen!.reduce((s, a) => s + Number(a.amount), 0) : (geld.ausgaben ?? []).reduce((s, a) => s + a.betrag, 0);
  const eingesammelt = eingesammeltes(geld);
  const jeTag = personentage > 0 && ausgegeben > 0 ? `, ${euro(ausgegeben / personentage)} je Person und Tag` : "";
  const preise = <Preise geld={geld} schaetzung={schaetzung} aendere={aendere} />;
  const meins = vorschuss.find((v) => v.person.userId === ich);
  const zeilen = geld.fertig ? gleicheAus(schaetzung, geld, nameVon) : [];
  const meinAusgleich = zeilen.find((z) => z.id === meins?.person.id);

  const nimmHeraus = useMutation({
    mutationFn: async (id: string) => {
      const beleg = geld.ausgaben?.find((a) => a.id === id)?.beleg;
      // Zuerst die Datei: Ohne den Eintrag dürfte sie niemand mehr löschen.
      if (beleg) await entferneDateien("receipts", [beleg]);
      aendere?.({ ausgaben: geld.ausgaben?.filter((a) => a.id !== id) });
    },
    meta: { fehler: "Nicht gelöscht" },
  });

  const kopf = verein || geld.fertig
    ? { zahl: euro(ausgegeben), satz: verein ? `ausgegeben${jeTag}.${kosten > 0 ? ` Geschätzt waren ${euro(kosten)}.` : ""}` : `ausgegeben${jeTag}. Eingesammelt waren ${euro(eingesammelt)}.`, da: ausgegeben, von: verein ? kosten : 0 }
    : { zahl: euroKurz(ganz), satz: `gibt jeder vorher, der die ganze Zeit da ist. Wer kürzer bleibt, gibt weniger. ${euroKurz(eingesammelt)} von ${euroKurz(soll)} sind eingezahlt.`, da: eingesammelt, von: soll };

  return (
    <>
      {auslagen && aendere && !geld.fertig && (
        <div className="umschalter wer-zahlt" role="group" aria-label="Wer zahlt das Essen">
          <button type="button" aria-pressed={!verein} onClick={() => aendere({ zahlt: undefined })}>Alle legen zusammen</button>
          <button type="button" aria-pressed={verein} onClick={() => aendere({ zahlt: "verein" })}>Der Verein zahlt</button>
        </div>
      )}
      {(kosten > 0 || ausgegeben > 0) && (siehtAlle || !verein) && (
        <div className="kostenstand">
          <p><b>{kopf.zahl}</b><small>{kopf.satz}</small></p>
          <Balken da={kopf.da} von={kopf.von} />
        </div>
      )}
      {!onChange && !verein && meins && kosten > 0 && (
        <p className="dash-satz">{meinAusgleich
          ? meinAusgleich.saldo === 0 ? "Bei dir passt es genau." : meinAusgleich.saldo > 0 ? `Du bekommst ${euro(meinAusgleich.saldo)} zurück.` : `Du gibst noch ${euro(-meinAusgleich.saldo)} dazu.`
          : `Dein Betrag: ${euroKurz(meins.betrag)}${geld.gezahlt?.[meins.person.id] ? ", schon eingezahlt." : "."}`}
          {geld.link && !geld.fertig && <> <a href={geld.link} target="_blank" rel="noopener noreferrer">Zum PayPal-Pool</a></>}</p>
      )}
      {geld.fertig && !verein && onChange && <Ausgleichen zeilen={zeilen} geld={geld} aendere={aendere} titel={titel} />}
      {!geld.fertig && onChange && (eingesammelt > 0 && !verein
        ? <Aufklapper titel="Was es kosten wird" inhalt={`${euro(kosten)}, ${euro(kosten / Math.max(1, personentage))} je Person und Tag`}>{preise}</Aufklapper>
        : <Abschnitt titel="Was es kosten wird">{preise}</Abschnitt>)}
      {!geld.fertig && !verein && onChange && kosten > 0 && <Abschnitt titel="Einsammeln"><Einsammeln geld={geld} schaetzung={schaetzung} aendere={aendere} titel={titel} /></Abschnitt>}
      {verein
        ? <Ausgaben titel={siehtAlle ? undefined : "Deine Ausgaben"} zeilen={auslagen!.map((a) => ({ id: a.id, was: a.title, betrag: Number(a.amount), am: a.spent_on, beleg: a.receipt_path, zusatz: [siehtAlle && nameVon(a.user_id ?? ""), STAND[a.status]].filter(Boolean).join(", ") }))}
            eintragen={(zu) => <Eintragen eventId={eventId} onFertig={zu} />} />
        : <Ausgaben zeilen={(geld.ausgaben ?? []).map((a) => ({ ...a, zusatz: !onChange ? (a.wer ? "von dir ausgelegt" : undefined) : a.wer ? `ausgelegt von ${nameVon(a.wer) ?? "einem Mitglied"}` : "aus dem Pool" }))}
            onWeg={aendere && !geld.fertig ? nimmHeraus.mutate : undefined}
            eintragen={aendere && !geld.fertig ? (zu) => <Eintragen eventId={eventId} onFertig={zu} topf={{ mitglieder, onDazu: (a) => aendere({ ausgaben: [...(geld.ausgaben ?? []), a] }) }} /> : undefined} />}
      {!verein && aendere && !geld.fertig && ausgegeben > 0 && (
        <Abschnitt titel="Am Ende">
          <p className="dash-satz">Sind alle Ausgaben eingetragen, siehst du hier, wer etwas zurückbekommt und wer noch etwas gibt.</p>
          <button type="button" className="knopf" onClick={() => { aendere({ fertig: true, wirklichJeTag: ausgegeben / Math.max(1, personentage) }); window.scrollTo(0, 0); }}>Jetzt ausgleichen</button>
        </Abschnitt>
      )}
      {!verein && aendere && geld.fertig && (
        <>
          <Aufklapper titel="Schätzung" inhalt={euro(kosten)}>{preise}</Aufklapper>
          <button type="button" className="punkt-weg mehr" onClick={() => { aendere({ fertig: undefined }); window.scrollTo(0, 0); }}>Zurück zum Einsammeln, es fehlt noch etwas</button>
        </>
      )}
    </>
  );
}
