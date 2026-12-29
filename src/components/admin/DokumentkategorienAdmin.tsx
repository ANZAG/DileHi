import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { Namensliste } from "./Namensliste";
import { Feld } from "@/components/ui/feld";
import {
  aendereAblage, dokumentSchluessel, legeAblageAn, loescheAblage, zaehleDokumenteJeAblage,
} from "@/daten/dokumente";
import { useWoerter } from "@/hooks/useBranding";
import { useDokumentkategorien } from "@/hooks/useDokumentkategorien";
import { Auswahl } from "@/components/ui/auswahl";

/**
 * Übersetzt die Fremdschlüssel-Meldung beim Löschen einer Ablage in einen
 * verständlichen Satz.
 *
 * Zwei Gründe halten eine Ablage fest: Es liegen noch Dokumente darin, oder
 * der Verweis auf die Satzung im Aufnahmeantrag zeigt auf sie.
 */
export function bremse(meldung: string, satzung: string): string {
  if (meldung.includes("app_settings_statutes_category_fkey")) {
    return `Auf diese Ablage zeigt der Verweis auf ${satzung} im Aufnahmeantrag. `
      + `Stellt ihn erst auf eine andere Ablage um (Verwaltung → Aufnahmeantrag → ${satzung}).`;
  }
  if (meldung.includes("documents_category_fkey")) {
    return "In dieser Ablage liegen noch Dokumente. Räumt sie erst um oder löscht sie.";
  }
  if (meldung.includes("foreign key") || meldung.includes("violates")) {
    return "Diese Ablage wird noch gebraucht.";
  }
  return meldung;
}

interface Stufe {
  value: string;
  /** Recht, das zum Hineinsehen nötig ist; `null` heißt: jedes Mitglied. */
  recht: string | null;
  label: string;
  hinweis: string;
}

const STUFEN: Stufe[] = [
  {
    value: "alle",
    recht: null,
    label: "Alle Mitglieder",
    hinweis: "Jedes Mitglied sieht und öffnet, was hier liegt.",
  },
  {
    value: "leitung",
    recht: "profiles.view_all",
    label: "Nur die Leitung",
    hinweis: "Wer die Mitgliederdaten sehen darf, sieht auch diese Ablage.",
  },
  {
    value: "verwaltung",
    recht: "documents.manage",
    label: "Nur die Dokumentenverwaltung",
    hinweis: "Nur, wer Dokumente hochlädt und löscht.",
  },
];

const stufeVon = (recht: string | null) => STUFEN.find((s) => s.recht === recht)?.value ?? "verwaltung";
const rechtFuer = (stufe: string) => STUFEN.find((s) => s.value === stufe)?.recht ?? null;

const dokumente = (anzahl: number) => `${anzahl} Dokument${anzahl === 1 ? "" : "e"}`;

function StufenAuswahl({ id, wert, onWahl, label }: {
  /** Kennung vom umgebenden `Feld`. */
  id?: string;
  wert: string;
  onWahl: (stufe: string) => void;
  label?: string;
}) {
  return (
    <Auswahl
      wert={wert}
      onWechsel={onWahl}
      optionen={STUFEN.map((s) => ({ wert: s.value, label: s.label }))}
      id={id} aria-label={label}
      className="h-10"
    />
  );
}

/**
 * Pflege der Ablagen für Dokumente.
 *
 * Wer eine Ablage sehen darf, wird hier festgelegt und nicht anderswo: Es ist
 * dieselbe Entscheidung wie die, sie anzulegen. Jede weitere Stufe müsste man
 * in der Richtlinie nachziehen.
 */
export default function DokumentkategorienAdmin() {
  const queryClient = useQueryClient();
  const woerter = useWoerter();
  const [neuStufe, setNeuStufe] = useState("alle");
  const { data: ablagen = [], isLoading } = useDokumentkategorien();
  // Die Zahl warnt, bevor jemand eine Ablage löschen will, an der noch
  // Dokumente hängen.
  const { data: verwendung = {} } = useQuery({
    queryKey: dokumentSchluessel.jeAblage(),
    queryFn: zaehleDokumenteJeAblage,
  });

  // Ablagen, Zählung und die Dokumente selbst.
  const frisch = () => queryClient.invalidateQueries({ queryKey: dokumentSchluessel.alle });

  const stufeSetzen = useMutation({
    mutationFn: ({ key, stufe }: { key: string; stufe: string }) =>
      aendereAblage(key, { required_permission: rechtFuer(stufe) }),
    onSuccess: frisch,
    meta: { fehler: "Nicht geändert" },
  });

  return (
    <Namensliste
      tabelle="document_categories"
      eintraege={ablagen}
      laedt={isLoading}
      frisch={frisch}
      titel={`Ablagen für ${woerter.dokumente}`}
      erklaerung="Wonach die Dokumente sortiert sind – und wer hineinsehen darf."
      einzahl="Ablage"
      platzhalter="z. B. Versicherungen"
      leer="Noch keine Ablage. Ohne mindestens eine lässt sich nichts hochladen."
      onAnlegen={async (neu) => {
        await legeAblageAn({ ...neu, required_permission: rechtFuer(neuStufe) });
        setNeuStufe("alle");
      }}
      onUmbenennen={(key, label) => aendereAblage(key, { label })}
      onLoeschen={loescheAblage}
      // Beim Bearbeiten steht der gespeicherte Text da, mit Platzhalter: Wer
      // „{satzung}“ sieht, versteht, warum die Ablage bei ihm anders heißt.
      rohName={(k) => k.rohLabel}
      zusatz={(k) => (
        <>
          {verwendung[k.key] ? dokumente(verwendung[k.key]) : "leer"}
          {k.required_permission && (
            <>
              {" · "}
              <Lock size={11} className="inline -mt-0.5" />{" "}
              {STUFEN.find((s) => s.recht === k.required_permission)?.label}
            </>
          )}
        </>
      )}
      steuerung={(k) => (
        <span className="w-64 shrink-0">
          <StufenAuswahl
            label={`Wer sieht ${k.label}?`}
            wert={stufeVon(k.required_permission)}
            onWahl={(stufe) => stufeSetzen.mutate({ key: k.key, stufe })}
          />
        </span>
      )}
      neuFelder={
        <div>
          <Feld label="Wer sieht sie?" labelClassName="text-sm">
            <StufenAuswahl wert={neuStufe} onWahl={setNeuStufe} />
          </Feld>
          <p className="mt-1 text-xs text-muted-foreground">{STUFEN.find((s) => s.value === neuStufe)?.hinweis}</p>
        </div>
      }
      gesperrt={(k) => (verwendung[k.key] ? `Enthält noch ${dokumente(verwendung[k.key])}` : null)}
      loeschfrage={(k) => ({ frage: `Ablage „${k.label}“ löschen?` })}
      loeschfehler={(meldung) => bremse(meldung, woerter.satzung)}
    />
  );
}
