import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, FileText, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWegklappen, Wegklappen } from "@/components/ui/wegklappen";
import { ankuendigungSchluessel, ladeAnkuendigungen, ladeAntworten, ladeVerfasser, loescheAnkuendigung } from "@/daten/ankuendigungen";
import { NeuHier } from "@/components/onboarding/NeuHier";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { nachMuster } from "@/lib/datumsmuster";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { SEITE } from "@/lib/layout";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import { Ankuendigungstext } from "@/neu/components/versammlung/Ankuendigungstext";
import { einladungZu, useNaechsteVersammlung } from "@/neu/components/versammlung/daten";
import { KeineVersammlung } from "@/neu/components/versammlung/KeineVersammlung";
import { NaechsteVersammlung } from "@/neu/components/versammlung/NaechsteVersammlung";
import { NeueAnkuendigung } from "@/neu/components/versammlung/NeueAnkuendigung";
import { Protokoll } from "@/neu/components/versammlung/Protokoll";

const tag = (iso: string) => nachMuster(iso, "d. MMMM yyyy");

/** Versammlungen: die nächste mit ihrem Ablauf, darunter Protokolle und frühere Ankündigungen. */
export default function Announcements() {
  const { user, hasPermission } = useAuth();
  const moderiert = hasPermission("announcements.moderate");
  // Termine darf die Datenbank jedem erlauben; Versammlungen setzt an, wer sie leitet.
  const darfAnkuendigen = moderiert || hasPermission("elections.manage");
  const { toast } = useToast();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const [schreibt, setSchreibt] = useState(false);
  const [umgeschaltet, setUmgeschaltet] = useState<Record<string, boolean>>({});

  const { data: ankuendigungen = [], isLoading } = useQuery({ queryKey: ankuendigungSchluessel.liste(), queryFn: ladeAnkuendigungen });
  const { data: antworten = [] } = useQuery({ queryKey: ankuendigungSchluessel.antworten(), queryFn: ladeAntworten });
  const verfasser = [...new Set([...ankuendigungen, ...antworten].map((z) => z.created_by))];
  const { data: namen = [] } = useQuery({ queryKey: ankuendigungSchluessel.verfasser(verfasser), queryFn: () => ladeVerfasser(verfasser), enabled: verfasser.length > 0 });
  const name = (id: string) => namen.find((n) => n.id === id)?.display_name || "Unbekannt";

  const { wegklappen, istWeg } = useWegklappen();
  const loesche = useMutation({
    mutationFn: loescheAnkuendigung,
    onSuccess: (_, id) => {
      toast({ variant: "erfolg", title: "Gelöscht" });
      return wegklappen(id, () => qc.invalidateQueries({ queryKey: ankuendigungSchluessel.liste() }));
    },
    meta: { fehler: "Nicht gelöscht" },
  });

  const { termin, einladung, termine, termineDa, versammlungen } = useNaechsteVersammlung(ankuendigungen);

  const gesucht = params.get("protokoll");
  const protokollTermin = params.has("protokoll") ? termine.find((t) => t.id === gesucht) ?? (gesucht ? undefined : termin) : undefined;
  if (protokollTermin) return <Protokoll termin={protokollTermin} einladung={einladungZu(protokollTermin, ankuendigungen)} />;

  const antwortenZu = (id: string) => antworten.filter((a) => a.announcement_id === id);
  const inhalt = (a: (typeof ankuendigungen)[number]) => <Ankuendigungstext ankuendigung={a} antworten={antwortenZu(a.id)} name={name} onLoeschen={() => loesche.mutate(a.id)} />;
  const uebrige = ankuendigungen.filter((a) => a.id !== einladung?.id);
  const protokolle = versammlungen.filter((v) => v.event_id !== termin?.id && (v.signed_at || v.minute_taker === user?.id))
    .flatMap((v) => termine.filter((t) => t.id === v.event_id).map((t) => ({ verlauf: v, termin: t })));

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf titel="Versammlungen" tour={termin ? "versammlungen" : undefined}
          aktion={darfAnkuendigen && <Button size="sm" onClick={() => setSchreibt(true)}><Plus size={18} /> {moderiert ? "Ankündigen" : "Versammlung"}</Button>} />
        {termin && <NeuHier tour="versammlungen" text="Neu hier? Kurz gezeigt, wie eine Versammlung abläuft." />}

        {schreibt && <NeueAnkuendigung offenerTermin={moderiert && !einladung ? termin : undefined} terminSteht={!!termin} darfSchreiben={moderiert} onFertig={() => setSchreibt(false)} />}

        {termin ? (
          <NaechsteVersammlung termin={termin} einladung={einladung} antworten={einladung ? antwortenZu(einladung.id).length : 0}>
            {einladung && inhalt(einladung)}
          </NaechsteVersammlung>
        ) : termineDa && <KeineVersammlung />}

        {protokolle.length > 0 && (
          <section className="protokolle">
            <h2 className="davor">Protokolle</h2>
            {protokolle.map(({ verlauf, termin: t }) => (
              <Link key={t.id} to={`/intern/versammlungen?protokoll=${t.id}`} className="schritt">
                <FileText aria-hidden strokeWidth={1.7} />
                <span><b>{t.title}</b><small>{tag(t.start_date)}{verlauf.signed_at ? `, unterschrieben von ${verlauf.signed_name}` : ", wartet auf deine Unterschrift"}</small></span>
                <ChevronRight aria-hidden strokeWidth={1.7} />
              </Link>
            ))}
          </section>
        )}

        {isLoading ? <p className="text-center text-muted-foreground py-12">Laden …</p>
          : !uebrige.length ? null
            : (
              <div className="klappliste">
                <h2 className="davor">Bisherige Ankündigungen</h2>
                {uebrige.map((a) => {
                  const auf = umgeschaltet[a.id] ?? a.id === ankuendigungen[0].id, zahl = antwortenZu(a.id).length;
                  return (
                    <Wegklappen key={a.id} weg={istWeg(a.id)}>
                      <div>
                        <h2 className="font-sans font-normal">
                          <button type="button" aria-expanded={auf} aria-controls={`ankuendigung-${a.id}`} onClick={() => setUmgeschaltet({ ...umgeschaltet, [a.id]: !auf })}
                            className="w-full flex items-start gap-1 p-4 hover:bg-muted/50 transition-colors text-left">
                            <span className="min-w-0 flex-1">
                              <span className="font-serif text-base sm:text-lg font-semibold">{a.title}</span>{" "}
                              <span className="text-xs text-muted-foreground ml-2">{tag(a.created_at)}</span>{" "}
                              {zahl > 0 && <span className="text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground ml-2">{zahl} {zahl === 1 ? "Antwort" : "Antworten"}</span>}
                            </span>
                            <Plus aria-hidden strokeWidth={1.7} className="plus" />
                          </button>
                        </h2>
                        {auf && inhalt(a)}
                      </div>
                    </Wegklappen>
                  );
                })}
              </div>
            )}
      </div>
    </div>
  );
}
