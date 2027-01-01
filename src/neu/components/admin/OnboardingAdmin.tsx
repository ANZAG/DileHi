import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Play, Plus } from "lucide-react";
import {
  einfuehrungSchluessel, ladeHilfeMitVorgabe, ladeSchritteMitVorgabe, speichereEinfuehrung,
  type HilfetextMitVorgabe, type SchrittMitVorgabe,
} from "@/daten/einfuehrung";
import { fuehrungStarten } from "@/components/onboarding/useOnboarding";
import { useToast } from "@/hooks/use-toast";
import { Switch } from "@/components/ui/switch";
import Aufklapper from "@/neu/components/anmeldung/Aufklapper";

/**
 * Die Rundgänge, in der Reihenfolge, in der ein neues Mitglied ihnen begegnet.
 * `ziel` ist die Seite, auf der man ihn ansehen kann; ein Formular oder eine
 * einzelne Seite gibt es dafür nicht, dort fehlt es.
 */
const RUNDGAENGE: Record<string, { titel: string; ziel?: string }> = {
  start: { titel: "Startseite", ziel: "/intern" },
  profil: { titel: "Aufgaben im Profil" },
  veranstaltungen: { titel: "Veranstaltungen", ziel: "/intern/veranstaltungen" },
  versammlungen: { titel: "Versammlungen", ziel: "/intern/versammlungen" },
  abstimmungen: { titel: "Abstimmungen", ziel: "/intern/abstimmungen" },
  anmeldeformular: { titel: "Anmeldeformular einrichten" },
  auswertung: { titel: "Anmeldungen auswerten" },
  verwaltung: { titel: "Verwaltung", ziel: "/intern/verwaltung" },
  seiten: { titel: "Seiten-Baukasten" },
};

type Feld = "title" | "text" | "tip";

/** Eine Zeile, die sich zum Bearbeiten öffnet; offen ist immer nur eine. */
function Zeile({ titel, stand, offen, onClick, children }: { titel: string; stand?: string; offen: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <li className={offen ? "offen" : undefined}>
      <button type="button" aria-expanded={offen} onClick={onClick}>
        <span>{titel}</span>{stand && <small>{stand}</small>}{offen ? <Minus size={18} aria-hidden /> : <Plus size={18} aria-hidden />}
      </button>
      {offen && <div className="angabe-felder">{children}</div>}
    </li>
  );
}

/**
 * Die Texte der Einführung: Rundgänge und Fragezeichen neben Feldern. Worauf
 * ein Schritt zeigt, steht fest, weil ein geänderter Anker ins Leere ginge.
 */
export default function OnboardingAdmin() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [offen, setOffen] = useState<string | null>(null);
  const [entwurf, setEntwurf] = useState<Record<string, Partial<SchrittMitVorgabe>>>({});
  const [hilfeEntwurf, setHilfeEntwurf] = useState<Record<string, Partial<HilfetextMitVorgabe>>>({});
  const { data: schritte = [], isLoading } = useQuery({ queryKey: einfuehrungSchluessel.schritteMitVorgabe(), queryFn: ladeSchritteMitVorgabe });
  const { data: hilfen = [] } = useQuery({ queryKey: einfuehrungSchluessel.hilfeMitVorgabe(), queryFn: ladeHilfeMitVorgabe });

  const verwerfen = () => { setEntwurf({}); setHilfeEntwurf({}); };
  const speichern = useMutation({
    mutationFn: () => speichereEinfuehrung(entwurf, hilfeEntwurf),
    onSuccess: () => {
      verwerfen();
      setOffen(null);
      qc.invalidateQueries({ queryKey: einfuehrungSchluessel.schritte() });
      qc.invalidateQueries({ queryKey: einfuehrungSchluessel.hilfe() });
      toast({ variant: "erfolg", title: "Gespeichert" });
    },
    meta: { fehler: "Nicht gespeichert" },
  });

  const geaendert = Object.keys(entwurf).length + Object.keys(hilfeEntwurf).length;
  const wert = (s: SchrittMitVorgabe, feld: Feld) => (entwurf[s.key]?.[feld] as string | null | undefined) ?? s[feld] ?? "";
  const setze = (key: string, neu: Partial<SchrittMitVorgabe>) => setEntwurf((e) => ({ ...e, [key]: { ...e[key], ...neu } }));
  const setzeHilfe = (key: string, neu: Partial<HilfetextMitVorgabe>) => setHilfeEntwurf((e) => ({ ...e, [key]: { ...e[key], ...neu } }));
  const klapp = (key: string) => setOffen(offen === key ? null : key);
  const ansehen = (tour: string, ziel: string) => {
    navigate(ziel);
    // Die Führung sucht ihr erstes Element; vorher muss die Seite stehen.
    setTimeout(() => fuehrungStarten(tour), 600);
  };

  if (isLoading) return null;
  const touren = [...new Set([...Object.keys(RUNDGAENGE), ...schritte.map((s) => s.tour)])]
    .map((tour) => ({ tour, liste: schritte.filter((s) => s.tour === tour) }))
    .filter(({ liste }) => liste.length > 0);

  return (
    <div className="einfuehrung">
      <p className="hinweis">Kurze Rundgänge, die neuen Mitgliedern zeigen, was wo liegt. Jeder sieht nur, was er mit seinen Rechten auch benutzen kann.</p>
      <div className="aufklapperliste">
        {touren.map(({ tour, liste }) => {
          const { titel, ziel } = RUNDGAENGE[tour] ?? { titel: tour };
          const wort = liste[0].task ? ["Aufgabe", "Aufgaben"] : ["Schritt", "Schritte"];
          return (
            <Aufklapper key={tour} titel={titel} inhalt={`${liste.length} ${wort[liste.length === 1 ? 0 : 1]}`}>
              {ziel && <button type="button" className="knopf hell" onClick={() => ansehen(tour, ziel)}><Play size={16} aria-hidden />Rundgang ansehen</button>}
              {liste[0].task && <p>Stehen im Profil und haken sich von selbst ab, sobald das Mitglied sie erledigt hat.</p>}
              <ol className="einfuehrung-schritte">
                {liste.map((s) => {
                  const aktiv = entwurf[s.key]?.is_active ?? s.is_active;
                  const anders = !!s.defaults && (wert(s, "title") !== s.defaults.title || wert(s, "text") !== s.defaults.text || wert(s, "tip") !== (s.defaults.tip ?? ""));
                  return (
                    <Zeile key={s.key} titel={wert(s, "title")} stand={!aktiv ? "Ausgeblendet" : entwurf[s.key] ? "Geändert" : undefined} offen={offen === s.key} onClick={() => klapp(s.key)}>
                      <label><span className="feldname">Überschrift</span><input value={wert(s, "title")} onChange={(e) => setze(s.key, { title: e.target.value })} /></label>
                      <label><span className="feldname">Text</span><textarea rows={4} value={wert(s, "text")} onChange={(e) => setze(s.key, { text: e.target.value })} /></label>
                      <label><span className="feldname">Tipp darunter, wenn nötig</span><input value={wert(s, "tip")} onChange={(e) => setze(s.key, { tip: e.target.value || null })} /></label>
                      <label className="schalterzeile">Diesen Schritt zeigen<Switch checked={aktiv} onCheckedChange={(v) => setze(s.key, { is_active: v })} /></label>
                      {anders && <button type="button" className="textknopf" onClick={() => setze(s.key, { title: s.defaults!.title, text: s.defaults!.text, tip: s.defaults!.tip ?? null })}>Ursprünglichen Text zurückholen</button>}
                    </Zeile>
                  );
                })}
              </ol>
            </Aufklapper>
          );
        })}
        <Aufklapper titel="Fragezeichen neben Feldern" inhalt={`${hilfen.length} Texte`}>
          <p>Der Text hinter dem kleinen Fragezeichen. Leerst du ihn, verschwindet das Fragezeichen.</p>
          <ul className="einfuehrung-schritte">
            {hilfen.map((h) => {
              const titel = hilfeEntwurf[h.key]?.title ?? h.title ?? "";
              return (
                <Zeile key={h.key} titel={HILFENAMEN[h.key] ?? titel} stand={hilfeEntwurf[h.key] ? "Geändert" : undefined} offen={offen === `?${h.key}`} onClick={() => klapp(`?${h.key}`)}>
                  <label><span className="feldname">Überschrift</span><input value={titel} onChange={(e) => setzeHilfe(h.key, { title: e.target.value })} /></label>
                  <label><span className="feldname">Text</span><textarea rows={4} value={hilfeEntwurf[h.key]?.text ?? h.text} onChange={(e) => setzeHilfe(h.key, { text: e.target.value })} /></label>
                </Zeile>
              );
            })}
          </ul>
        </Aufklapper>
      </div>
      {geaendert > 0 && (
        <div className="speicherleiste" role="status">
          <p>{geaendert === 1 ? "Ein Text geändert" : `${geaendert} Texte geändert`}</p>
          <button type="button" onClick={verwerfen}>Verwerfen</button>
          <button type="button" className="schwarz" disabled={speichern.isPending} onClick={() => speichern.mutate()}>Speichern</button>
        </div>
      )}
    </div>
  );
}

/** Bei diesen Hilfetexten steht in der Überschrift nur ein Platzhalter. */
const HILFENAMEN: Record<string, string> = { mitgliedsart: "Mitgliedsart", rolle_vorstand: "Vorstand" };
