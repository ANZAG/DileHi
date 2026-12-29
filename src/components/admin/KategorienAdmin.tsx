import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Namensliste } from "./Namensliste";
import {
  benenneKategorieUm, kategorieSchluessel, ladeKategorien, legeKategorieAn, loescheKategorie,
  zaehleKategorieVerwendung,
} from "@/daten/kategorien";
import { kategorienAktualisieren } from "@/hooks/useKategorien";

/**
 * Kategorien für Galerien, Quellen und Besucher-Highlights.
 *
 * Bewusst nicht „Epoche“: Die meisten Vereine stellen genau eine Zeit dar und
 * sortieren nach Themen – Kleidung, Handwerk, Lager.
 */
export default function KategorienAdmin() {
  const queryClient = useQueryClient();
  const { data: kategorien = [], isLoading } = useQuery({
    queryKey: kategorieSchluessel.liste(),
    queryFn: ladeKategorien,
  });
  // Die Zahl warnt, bevor jemand eine Kategorie löscht, an der noch etwas hängt.
  const { data: verwendung = {} } = useQuery({
    queryKey: kategorieSchluessel.verwendung(),
    queryFn: zaehleKategorieVerwendung,
  });

  return (
    <Namensliste
      tabelle="site_categories"
      eintraege={kategorien}
      laedt={isLoading}
      // Auch die Abfrage, aus der Galerie, Quellen und Besucher-Highlights ihre
      // Knöpfe bauen.
      frisch={() => kategorienAktualisieren(queryClient)}
      titel="Kategorien"
      erklaerung="Ordnen Galerien, Quellen und Besucher-Highlights. Auf der Website stehen sie als Themen der einzelnen Seiten."
      einzahl="Kategorie"
      platzhalter="z. B. Lagerleben"
      leer="Noch keine Kategorie. Bis du eine anlegst, stehen die Kategorien zur Wahl, die schon an Bildern hängen."
      onAnlegen={legeKategorieAn}
      onUmbenennen={benenneKategorieUm}
      onLoeschen={loescheKategorie}
      zusatz={(k) => (verwendung[k.key] ? `${k.key} · ${verwendung[k.key]}× verwendet` : k.key)}
      loeschfrage={(k) =>
        verwendung[k.key]
          ? {
              frage: `„${k.label}“ wird noch ${verwendung[k.key]}× verwendet. Trotzdem löschen?`,
              hinweis: "Die Bilder und Quellen bleiben erhalten, verlieren aber ihre Zuordnung.",
            }
          : { frage: `Kategorie „${k.label}“ löschen?` }}
    />
  );
}
