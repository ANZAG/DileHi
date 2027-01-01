import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Lock, MoreHorizontal, Plus, RefreshCw, UserRound } from "lucide-react";
import ErgebnisBildKnopf from "@/components/elections/ErgebnisBildKnopf";
import { NeuHier } from "@/components/onboarding/NeuHier";
import { Button } from "@/components/ui/button";
import HalteKnopf from "@/components/ui/HalteKnopf";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ladeVeranstaltungen, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import { ladeAbstimmungen, ladeErgebnisse, ladeStimmberechtigte, ladeThemen, loescheThema, schliesseThema, wahlSchluessel, type Abstimmung, type Thema } from "@/daten/wahlen";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { nachMuster } from "@/lib/datumsmuster";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { ergebnisVon } from "@/lib/ergebnisBild";
import { SEITE } from "@/lib/layout";
import { AbstimmungsFenster } from "@/neu/components/abstimmung/AbstimmungsFenster";
import { Zeile } from "@/neu/components/abstimmung/Zeile";
import RepresentationDialog from "@/neu/components/elections/RepresentationDialog";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import { useNamen } from "@/neu/components/Themen";
import { useMitlaufen } from "@/neu/components/versammlung/daten";

/**
 * Abstimmungen, die nicht in einer Versammlung stattfinden, und alle früheren Ergebnisse.
 *
 * Was zur nächsten Versammlung gehört, wird dort vorbereitet und geöffnet;
 * hier steht nur der Weg dorthin, damit es jede Aufgabe an einer Stelle gibt.
 */
export default function Elections() {
  const { user, hasPermission } = useAuth();
  const leitet = hasPermission("elections.manage");
  const { toast } = useToast();
  const qc = useQueryClient();
  const namen = useNamen();
  const [legtAn, setLegtAn] = useState(false);
  const [vertretung, setVertretung] = useState<Thema | null>(null);
  const [auf, setAuf] = useState<string | null>(null);

  const frisch = () => qc.invalidateQueries({ queryKey: wahlSchluessel.alle });
  const { data: themen = [], isLoading: ladenThemen } = useQuery({ queryKey: wahlSchluessel.themen(), queryFn: ladeThemen });
  const { data: alle = [], isLoading: ladenWahlen } = useQuery({ queryKey: wahlSchluessel.abstimmungen(), queryFn: ladeAbstimmungen });
  const { data: ergebnisse = [] } = useQuery({ queryKey: wahlSchluessel.ergebnisse(), queryFn: ladeErgebnisse });
  const { data: stimmen = [] } = useQuery({ queryKey: wahlSchluessel.stimmberechtigte(), queryFn: ladeStimmberechtigte });
  const { data: termine = [] } = useQuery({ queryKey: veranstaltungSchluessel.liste(), queryFn: ladeVeranstaltungen });

  const sichtbar = leitet ? alle : alle.filter((w) => w.status !== "draft");
  const wahlenVon = (id: string | null) => sichtbar.filter((w) => w.group_id === id);
  const heute = new Date().setHours(0, 0, 0, 0);
  const terminZu = (t: Thema) => termine.find((e) => e.id === t.event_id && +new Date(e.end_date ?? e.start_date) >= heute);
  useMitlaufen(alle.some((w) => w.status === "active"));

  const offene = themen.filter((t) => t.status !== "closed");
  const kommende = offene.filter((t) => terminZu(t));
  const laufende = offene.filter((t) => !terminZu(t) && (leitet || wahlenVon(t.id).length > 0));
  const fruehere = themen.filter((t) => t.status === "closed" && (leitet || wahlenVon(t.id).length > 0));
  const ohneThema = wahlenVon(null);

  // Was in einem früheren Jahr zu Ende ging, rutscht von selbst ins Archiv; Laufendes bleibt oben, auch über den Jahreswechsel.
  const dieses = new Date().getFullYear();
  const jahrVon = (x: { closed_at: string | null; created_at: string }) => new Date(x.closed_at ?? x.created_at).getFullYear();
  const imArchiv = (w: Abstimmung) => w.status === "closed" && jahrVon(w) < dieses;
  const jahre = [...new Set([...fruehere, ...ohneThema.filter(imArchiv)].map(jahrVon))].filter((j) => j < dieses).sort((a, b) => b - a);
  const diesesJahr = fruehere.filter((t) => jahrVon(t) >= dieses);
  const einzelne = ohneThema.filter((w) => !imArchiv(w));

  const schliesse = useMutation({
    mutationFn: (t: Thema) => schliesseThema(t.id, alle.filter((w) => w.group_id === t.id && w.status === "active").map((w) => w.id)),
    onSuccess: () => { void frisch(); toast({ variant: "erfolg", title: "Thema geschlossen" }); },
    meta: { fehler: "Nicht geschlossen" },
  });
  const loesche = useMutation({
    mutationFn: (t: Thema) => loescheThema(t.id),
    onSuccess: () => { void frisch(); toast({ variant: "erfolg", title: "Thema gelöscht" }); },
    meta: { fehler: "Nicht gelöscht" },
  });

  const zeile = (w: Abstimmung, thema: Thema | null) => {
    const stimmrechte = stimmen.filter((s) => s.group_id === thema?.id);
    const ich = stimmrechte.find((s) => s.user_id === user?.id);
    return <Zeile key={w.id} wahl={w} ergebnisse={ergebnisse} thema={thema?.title ?? null}
      moeglich={stimmrechte.reduce((n, s) => n + s.vote_count, 0) || 1} meine={ich ? ich.vote_count : 1}
      vertritt={stimmrechte.filter((s) => s.represented_by === user?.id).map((s) => namen[s.user_id]).filter(Boolean)}
      vertreter={ich?.represented_by ? namen[ich.represented_by] ?? "Jemand" : undefined} />;
  };

  const menue = (t: Thema) => {
    const wahlen = wahlenVon(t.id);
    const bilder = wahlen.map((w) => ergebnisVon(w, ergebnisse, stimmen.filter((s) => s.group_id === t.id).reduce((n, s) => n + s.vote_count, 0) || 1)).filter((e) => e !== null);
    if (!leitet && !bilder.length) return null;
    return (
      <Popover>
        <PopoverTrigger asChild><button type="button" className="mehr" data-tour="knopf-stellvertretung" aria-label={`Mehr zu „${t.title}“`}><MoreHorizontal aria-hidden /></button></PopoverTrigger>
        <PopoverContent align="end" className="themamenue">
          {leitet && <button type="button" onClick={() => setVertretung(t)}><UserRound aria-hidden />Vertretung</button>}
          <ErgebnisBildKnopf thema={t.title} ergebnisse={bilder} label={bilder.length === 1 ? "Ergebnis als Bild" : "Ergebnisse als Bild"} />
          {leitet && t.status !== "closed" && <button type="button" onClick={() => schliesse.mutate(t)}><Lock aria-hidden />Thema schließen</button>}
          {leitet && !wahlen.length && <HalteKnopf breit was="Thema löschen: halten" onGehalten={() => loesche.mutate(t)} />}
        </PopoverContent>
      </Popover>
    );
  };

  const themazeile = (t: Thema) => (
    <div key={t.id} className={`themazeile ${auf === t.id ? "auf" : ""}`}>
      <div>
        <h3><button type="button" aria-expanded={auf === t.id} aria-controls={`thema-${t.id}`} onClick={() => setAuf(auf === t.id ? null : t.id)}>
          <span><b>{t.title}</b><small>{t.closed_at && `${nachMuster(t.closed_at, "d. MMMM yyyy")}, `}{wahlenVon(t.id).length} {wahlenVon(t.id).length === 1 ? "Abstimmung" : "Abstimmungen"}</small></span>
          <Plus aria-hidden strokeWidth={1.7} className="plus" />
        </button></h3>
      </div>
      {auf === t.id && <div id={`thema-${t.id}`} className="darin">{wahlenVon(t.id).map((w) => zeile(w, t))}<div className="unten">{menue(t)}</div></div>}
    </div>
  );

  const leer = !laufende.length && !kommende.length && !fruehere.length && !ohneThema.length;
  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf titel="Abstimmungen" tour="abstimmungen"
          aktion={leitet && <Button size="sm" data-tour="knopf-neues-thema" onClick={() => setLegtAn(true)}><Plus size={18} /> Abstimmung</Button>}
          weitere={[{ label: "Aktualisieren", icon: RefreshCw, onSelect: () => { void frisch(); toast({ variant: "erfolg", title: "Aktualisiert" }); } }]} />
        <NeuHier tour="abstimmungen" text="Neu hier? Kurz erklärt, wie Abstimmungen und Vertretungen zusammenhängen." />

        {ladenThemen || ladenWahlen ? <p>Laden …</p> : leer ? <p>Noch keine Abstimmungen.</p> : (
          <div className="wahlseite">
            {laufende.map((t) => (
              <section key={t.id}>
                <header><h2>{t.title}</h2>{menue(t)}</header>
                {wahlenVon(t.id).map((w) => zeile(w, t))}
                {!wahlenVon(t.id).length && <p className="still">Noch keine Abstimmung</p>}
              </section>
            ))}

            {kommende.map((t) => {
              const n = wahlenVon(t.id).length, termin = terminZu(t)!;
              return (
                <section key={t.id}>
                  <header><h2>In der nächsten Versammlung</h2></header>
                  <Link to="/intern/versammlungen" className="schritt">
                    <span><b>{termin.title} am {nachMuster(termin.start_date, "d. MMMM")}</b><small>{leitet ? `${n} ${n === 1 ? "Abstimmung" : "Abstimmungen"} vorbereitet. Anlegen und öffnen kannst du sie dort.` : "Abgestimmt wird im Termin, der Stimmzettel erscheint dort."}</small></span>
                    <ChevronRight aria-hidden strokeWidth={1.7} />
                  </Link>
                </section>
              );
            })}

            {!laufende.length && !kommende.length && !einzelne.some((w) => w.status !== "closed") && <p className="still">Gerade läuft keine Abstimmung.</p>}

            {(diesesJahr.length > 0 || einzelne.length > 0) && (
              <section className="abgeschlossen">
                <header><h2>{diesesJahr.length ? "Abgeschlossen" : "Ohne Thema"}</h2></header>
                {diesesJahr.map(themazeile)}
                {einzelne.map((w) => zeile(w, null))}
              </section>
            )}

            {jahre.length > 0 && (
              <section className="archiv">
                <header><h2>Archiv</h2></header>
                {jahre.map((jahr) => {
                  const themenImJahr = fruehere.filter((t) => jahrVon(t) === jahr), einzelneImJahr = ohneThema.filter((w) => imArchiv(w) && jahrVon(w) === jahr);
                  const zahl = themenImJahr.reduce((n, t) => n + wahlenVon(t.id).length, einzelneImJahr.length);
                  return (
                    <details key={jahr}>
                      <summary><b>{jahr}</b><small>{zahl} {zahl === 1 ? "Abstimmung" : "Abstimmungen"}</small><Plus aria-hidden strokeWidth={1.7} className="plus" /></summary>
                      {themenImJahr.map(themazeile)}
                      {einzelneImJahr.map((w) => zeile(w, null))}
                    </details>
                  );
                })}
              </section>
            )}
          </div>
        )}
      </div>

      {legtAn && <AbstimmungsFenster themen={laufende} onClose={() => setLegtAn(false)} />}
      {vertretung && <RepresentationDialog groupId={vertretung.id} groupTitle={vertretung.title} isReadOnly={vertretung.status === "closed"} onClose={() => setVertretung(null)} />}
    </div>
  );
}
