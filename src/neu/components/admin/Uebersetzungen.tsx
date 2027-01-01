import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Languages } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useBranding } from "@/hooks/useBranding";
import { useToast } from "@/hooks/use-toast";
import { ladeSeiten } from "@/daten/seiten";
import { websiteSchluessel } from "@/daten/website";
import {
  ladeRahmenVerwaltung, ladeSprachstaende, loescheRahmentext, sichereRahmentext, sprachSchluessel, sprachstand, SPRACHSTAND_WORTE,
} from "@/daten/sprachen";
import { invokeFunction } from "@/lib/functionError";
import { RAHMENARTEN, rahmentexteSammeln, type Rahmenart, type Rahmenzeile } from "@/lib/rahmentexte";
import { ZUSATZSPRACHEN, type Zusatzsprache } from "@/lib/sprachen.mjs";
import Aufklapper from "@/neu/components/anmeldung/Aufklapper";

const SPRACHWORT: Record<Zusatzsprache, string> = { en: "Englisch", fr: "Französisch" };

/** So zusammengefasst, wie jemand sucht, nicht wie die Texte abgelegt sind. */
const GRUPPEN: { titel: string; arten: Rahmenart[] }[] = [
  { titel: "Menü und Fußzeile", arten: ["menu", "settings"] },
  { titel: "Bildbeschreibungen", arten: ["image", "gallery"] },
  { titel: "Besucher-Highlights", arten: ["visitor"] },
  { titel: "Quellen", arten: ["source"] },
];

type Offenes = { fehlt: number; veraltet: number };

/** „2 fehlen, 1 veraltet“ – oder, wenn nichts offen ist, dass alles steht. */
function Stand({ fehlt, veraltet, fertig }: Offenes & { fertig: string }) {
  if (fehlt + veraltet === 0) return <>{fertig}</>;
  return (
    <><i aria-hidden />{[fehlt && `${fehlt} ${fehlt === 1 ? "fehlt" : "fehlen"}`, veraltet && `${veraltet} veraltet`].filter(Boolean).join(", ")}</>
  );
}

/**
 * Alle Übersetzungen der öffentlichen Website an einer Stelle: oben die Seiten,
 * darunter die kurzen Texte, die zu keiner Seite gehören.
 *
 * Gezeigt wird immer eine Sprache, damit Deutsch und Übersetzung nebeneinander
 * Platz haben.
 */
export default function Uebersetzungen() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const marke = useBranding();
  const [sprache, setSprache] = useState<Zusatzsprache>("en");
  const [neu, setNeu] = useState<Record<string, string>>({});

  const darfSeiten = hasPermission("site.content_edit") || hasPermission("site.layout_edit");
  const arten = RAHMENARTEN.filter((a) => hasPermission("site.layout_edit") || (a.recht !== null && hasPermission(a.recht))).map((a) => a.art);

  const { data: seiten = [] } = useQuery({ queryKey: websiteSchluessel.seiten(), queryFn: ladeSeiten, enabled: darfSeiten });
  const { data: staende } = useQuery({ queryKey: sprachSchluessel.staende(), queryFn: ladeSprachstaende, enabled: darfSeiten, retry: false });
  const { data: rahmen, error } = useQuery({
    queryKey: sprachSchluessel.rahmenVerwaltungVon(arten), queryFn: () => ladeRahmenVerwaltung(arten), enabled: arten.length > 0, retry: false,
  });

  useEffect(() => setNeu({}), [sprache]);

  const zeilen = useMemo(
    () => (rahmen ? rahmentexteSammeln({ ...rahmen.stand, marke }) : []).filter((z) => arten.includes(z.art)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- arten ist bei jedem Zeichnen eine neue Liste
    [rahmen, marke, arten.join()],
  );
  const vorhanden = useMemo(
    () => new Map((rahmen?.texte ?? []).filter((t) => t.lang === sprache).map((t) => [`${t.kind}:${t.ref}`, t])),
    [rahmen, sprache],
  );

  const seitenstand = seiten.map((s) => ({ ...s, stand: sprachstand(staende?.find((z) => z.page_id === s.id && z.lang === sprache)) }));
  const offeneTexte = (gruppe: Rahmenzeile[]): Offenes => ({
    // Literaturangaben bleiben im Original; sie als fehlend zu zählen, würde nie auf null kommen.
    fehlt: gruppe.filter((z) => z.maschinell && !vorhanden.has(z.schluessel)).length,
    veraltet: gruppe.filter((z) => vorhanden.get(z.schluessel)?.is_stale).length,
  });
  const alleTexte = offeneTexte(zeilen);

  const frisch = () => {
    setNeu({});
    queryClient.invalidateQueries({ queryKey: sprachSchluessel.rahmenVerwaltung() });
    queryClient.invalidateQueries({ queryKey: sprachSchluessel.rahmentexte() });
  };

  const sichern = useMutation({
    mutationFn: async () => {
      for (const z of zeilen) {
        const wert = neu[z.schluessel]?.trim();
        if (wert === undefined) continue;
        if (wert) await sichereRahmentext(z.art, z.ref, sprache, wert);
        else if (vorhanden.has(z.schluessel)) await loescheRahmentext(z.art, z.ref, sprache);
      }
    },
    onSuccess: () => { toast({ variant: "erfolg", title: "Gespeichert" }); frisch(); },
    meta: { fehler: "Nicht gespeichert" },
  });

  const maschine = useMutation({
    mutationFn: () => invokeFunction("translate-page", { body: { art: "rahmen", arten } }),
    onSuccess: () => {
      toast({ variant: "erfolg", title: "Übersetzt", description: "Lies die neuen Texte am besten einmal gegen." });
      frisch();
    },
    meta: { fehler: "Nicht übersetzt" },
  });

  const geaendert = Object.keys(neu).length;

  return (
    <div className="uebersetzungen">
      <div className="kopf-reihe">
        <div className="umschalter" role="group" aria-label="Sprache">
          {ZUSATZSPRACHEN.map((s) => (
            <button key={s} type="button" aria-pressed={sprache === s} onClick={() => setSprache(s)}>{SPRACHWORT[s]}</button>
          ))}
        </div>
        {alleTexte.fehlt + alleTexte.veraltet > 0 && (
          <button type="button" className="knopf" disabled={maschine.isPending || geaendert > 0} onClick={() => maschine.mutate()}>
            <Languages size={18} aria-hidden />{maschine.isPending ? "Übersetzt …" : "Offene Texte übersetzen"}
          </button>
        )}
      </div>

      {error ? (
        <p className="erklaert">Die Übersetzungen lassen sich gerade nicht laden ({error.message}).</p>
      ) : (
        <div className="aufklapperliste">
          {darfSeiten && staende && (
            <Aufklapper offen titel="Seiten" inhalt={<Stand
              fehlt={seitenstand.filter((s) => s.stand === "fehlt").length}
              veraltet={seitenstand.filter((s) => s.stand === "veraltet").length}
              fertig={`${seitenstand.length} Seiten, alle übersetzt`} />}>
              <ul className="sprachseiten">
                {seitenstand.map((s) => (
                  <li key={s.id}>
                    <Link to={`/intern/seiten/${s.id}/${sprache}`}>
                      <b>{s.title}</b>
                      <small className={s.stand}>{SPRACHSTAND_WORTE[s.stand]}</small>
                      <ChevronRight size={18} aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </Aufklapper>
          )}
          {GRUPPEN.map(({ titel, arten: teil }) => {
            const gruppe = zeilen.filter((z) => teil.includes(z.art));
            if (gruppe.length === 0) return null;
            const uebersetzbar = gruppe.filter((z) => z.maschinell || vorhanden.has(z.schluessel) || neu[z.schluessel] !== undefined);
            return (
              <Aufklapper key={titel} titel={titel} inhalt={<Stand {...offeneTexte(gruppe)} fertig={`${uebersetzbar.length} Texte, alle übersetzt`} />}>
                <Textpaare
                  zeilen={gruppe}
                  sprache={sprache}
                  wert={(z) => neu[z.schluessel] ?? vorhanden.get(z.schluessel)?.value ?? ""}
                  hinweis={(z) => {
                    const t = vorhanden.get(z.schluessel);
                    if (neu[z.schluessel] !== undefined) return null;
                    if (!t) return z.maschinell ? "Fehlt, Besucher sehen den deutschen Text" : null;
                    if (t.is_stale) return "Veraltet, das Deutsche wurde geändert";
                    return t.is_machine ? "Maschinell" : null;
                  }}
                  aendere={(z, text) => setNeu((n) => ({ ...n, [z.schluessel]: text }))}
                />
              </Aufklapper>
            );
          })}
        </div>
      )}

      {geaendert > 0 && (
        <div className="speicherleiste" role="status">
          <span>{geaendert === 1 ? "1 Text geändert" : `${geaendert} Texte geändert`}</span>
          <button type="button" onClick={() => setNeu({})}>Verwerfen</button>
          <button type="button" className="schwarz" disabled={sichern.isPending} onClick={() => sichern.mutate()}>Speichern</button>
        </div>
      )}
    </div>
  );
}

/** Links das Deutsche, rechts die Übersetzung. Literaturangaben stehen eingeklappt darunter. */
function Textpaare({ zeilen, sprache, wert, hinweis, aendere }: {
  zeilen: Rahmenzeile[];
  sprache: Zusatzsprache;
  wert: (z: Rahmenzeile) => string;
  hinweis: (z: Rahmenzeile) => string | null;
  aendere: (z: Rahmenzeile, text: string) => void;
}) {
  const [literatur, setLiteratur] = useState(false);
  const imOriginal = zeilen.filter((z) => !z.maschinell && !wert(z));
  const gezeigt = literatur ? zeilen : zeilen.filter((z) => !imOriginal.includes(z));
  return (
    <>
      <ul className="textpaare">
        {gezeigt.map((z) => {
          const h = hinweis(z);
          return (
            <li key={z.schluessel} className={h?.startsWith("Fehlt") || h?.startsWith("Veraltet") ? "offen" : undefined}>
              <p>{z.text}</p>
              <div>
                <textarea
                  lang={sprache} rows={Math.max(1, Math.ceil((wert(z) || z.text).length / 48))}
                  aria-label={`${z.text}, ${SPRACHWORT[sprache]}`}
                  value={wert(z)} onChange={(e) => aendere(z, e.target.value)}
                />
                {h && <small>{h}</small>}
              </div>
            </li>
          );
        })}
      </ul>
      {imOriginal.length > 0 && !literatur && (
        <p className="erklaert">
          {imOriginal.length} Literaturangaben bleiben im Original.{" "}
          <button type="button" className="textknopf" onClick={() => setLiteratur(true)}>Trotzdem übersetzen</button>
        </p>
      )}
    </>
  );
}
