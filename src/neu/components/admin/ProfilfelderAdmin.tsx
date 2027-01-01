import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { mitgliedSchluessel, schalteProfilbereich } from "@/daten/mitglieder";
import { useProfilfelder, type Profilfeld } from "@/hooks/useProfilfelder";
import { useAntragsfelder } from "@/hooks/useAntragsfelder";
import { Auswahl } from "@/components/ui/auswahl";
import { neueFeldkennung } from "@/daten/felder";
import { FeldBaukasten } from "@/neu/components/admin/FeldBaukasten";
import { useFeldEntwurf } from "@/hooks/useFeldEntwurf";

/** Eigene Felder stehen im Profil hinter den fertigen Bereichen. */
const HINTER_DEN_BEREICHEN = 1000;

/**
 * Was im Mitgliederprofil steht.
 *
 * Zwei Listen, weil es zwei verschiedene Dinge sind:
 *
 *   Bereiche  fertige Blöcke der Profilseite. Sie lassen sich an- und
 *             abschalten, aber nicht umbenennen oder löschen – dahinter steht
 *             Programmcode, nicht ein Feld. „Meine Zelte“ ist ein ganzer
 *             Editor, keine Frage.
 *   Felder    frei zusammengestellte Fragen, wie im Aufnahmeantrag. Ihre
 *             Antworten stehen in profiles.extra.
 *
 * Persönliche Daten, Mitgliedschaft, Benachrichtigungen und Konto stehen
 * bewusst in keiner der beiden Listen: Ein Profil ohne Namensfeld oder ohne
 * Passwortwechsel wäre keins.
 */
export default function ProfilfelderAdmin() {
  const queryClient = useQueryClient();
  const { data: gespeichert, isLoading } = useProfilfelder();
  const { bereiche, eigene } = useMemo(() => ({
    bereiche: (gespeichert ?? []).filter((f) => f.block_key),
    eigene: (gespeichert ?? []).filter((f) => !f.block_key),
  }), [gespeichert]);
  const entwurf = useFeldEntwurf({
    tabelle: "profile_fields",
    schluessel: mitgliedSchluessel.profilfelder(),
    gespeichert: eigene,
    ab: HINTER_DEN_BEREICHEN,
  });

  const bereichSchalten = useMutation({
    mutationFn: (feld: Profilfeld) => schalteProfilbereich(feld.id, !feld.is_active),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.profilfelder() }),
    meta: { fehler: "Nicht geändert" },
  });

  if (isLoading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Lade Profilfelder …</p>;
  }
  if (!gespeichert?.length) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Keine Profilfelder gefunden. Gib bitte der Person Bescheid, die eure Seite technisch betreut.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-serif text-base font-semibold">Bereiche</h2>
        <p className="text-sm text-muted-foreground mb-3 max-w-prose">
          Was Mitglieder in ihrem Profil sehen und ausfüllen. Schaltest du einen Bereich ab, verschwindet er für alle; schon Eingetragenes bleibt gespeichert und ist beim Wiedereinschalten wieder da.
        </p>
        <ul className="divide-y rounded-lg border bg-card overflow-hidden">
          {bereiche.map((b) => (
            <li
              key={b.id}
              className={`flex flex-wrap items-center gap-2 p-3 ${b.is_active ? "" : "opacity-50"}`}
            >
              <span className="min-w-0 flex-1 basis-full sm:basis-auto">
                <span className="font-medium text-sm">{b.label}</span>
                {b.description && (
                  <span className="block text-xs text-muted-foreground">{b.description}</span>
                )}
              </span>
              <Button
                variant="ghost" size="sm"
                onClick={() => bereichSchalten.mutate(b)}
                aria-pressed={b.is_active}
                aria-label={`„${b.label}“ – ${b.is_active ? "sichtbar" : "aus"}`}
              >
                {b.is_active
                  ? <><Eye size={15} className="mr-1" /> sichtbar</>
                  : <><EyeOff size={15} className="mr-1" /> aus</>}
              </Button>
            </li>
          ))}
        </ul>
      </div>

      <FeldBaukasten
        entwurf={entwurf}
        abschnitt="Weitere Angaben"
        leer="Noch keine eigenen Felder. Der Abschnitt „Weitere Angaben“ erscheint im Profil erst, wenn es welche gibt."
        einleitung={
          <>
            <h2 className="font-serif text-base font-semibold">Eigene Felder</h2>
            <p className="text-sm text-muted-foreground max-w-prose">
              Für Angaben, die nur ihr braucht, etwa T-Shirt-Größe oder Instrument; Mitglieder finden sie im Profil unter „Weitere Angaben“. Frag nur, was ihr wirklich braucht – jede Angabe müsst ihr auch schützen.
            </p>
          </>
        }
        dazwischen={
          <AusDemAntrag
            vorhanden={entwurf.felder}
            uebernehmen={(feld) => entwurf.aendern([...entwurf.felder, feld])}
          />
        }
      />
    </div>
  );
}

/**
 * Ein Feld aus dem Aufnahmeantrag übernehmen.
 *
 * Kopiert, nicht verknüpft: Antrag und Profil sind zwei Zeitpunkte. Was
 * jemand beim Eintritt angegeben hat, soll nicht rückwirkend anders lauten,
 * weil das Profil geändert wurde.
 */
function AusDemAntrag({ vorhanden, uebernehmen }: {
  vorhanden: Profilfeld[];
  uebernehmen: (feld: Profilfeld) => void;
}) {
  const { data: antragsfelder = [] } = useAntragsfelder();
  const [gewaehlt, setGewaehlt] = useState("");

  const moeglich = antragsfelder.filter(
    (f) => !f.column_name && f.type !== "section" &&
      !vorhanden.some((v) => v.label === f.label)
  );
  if (moeglich.length === 0) return null;

  const nehmen = () => {
    const quelle = moeglich.find((f) => f.id === gewaehlt);
    if (!quelle) return;
    uebernehmen({
      type: quelle.type,
      label: quelle.label,
      description: quelle.description,
      required: quelle.required,
      options: quelle.options,
      settings: quelle.settings,
      // Neue Kennung: Es ist ein eigenes Feld, keine Verknuepfung.
      id: neueFeldkennung(),
      block_key: null,
      module: null,
      is_active: true,
      sort_order: 0,
    });
    setGewaehlt("");
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
      <span className="text-sm text-muted-foreground">Aus dem Aufnahmeantrag übernehmen:</span>
      <Auswahl
        wert={gewaehlt}
        onWechsel={setGewaehlt}
        optionen={moeglich.map((f) => ({ wert: f.id, label: f.label }))}
        platzhalter="Frage wählen"
        className="h-8 w-56"
      />
      <Button size="sm" variant="outline" disabled={!gewaehlt} onClick={nehmen}>
        <Plus size={15} className="mr-1" /> Übernehmen
      </Button>
    </div>
  );
}
