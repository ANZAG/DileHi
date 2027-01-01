import { useState } from "react";
import AntragsfelderAdmin from "@/neu/components/admin/AntragsfelderAdmin";
import { Antragstexte } from "@/neu/components/admin/VorlagenAdmin";
import SatzungEinstellung from "@/components/admin/SatzungEinstellung";
import { Bereichswahl } from "@/components/ui/bereichswahl";

const BEREICHE = [
  { id: "felder", label: "Felder" },
  { id: "texte", label: "Texte" },
  { id: "satzung", label: "Satzung" },
] as const;

/**
 * Alles, was den Aufnahmeantrag ausmacht – Felder und Texte in einer Maske.
 *
 * Wer den Antrag ändert, ändert meist Frage und Satz zugleich. Steht unter
 * „System“, weil das Zusammenstellen eine Einrichtungsaufgabe ist; Anträge
 * prüfen gehört zu „Mitglieder“.
 */
export default function AufnahmeantragAdmin() {
  const [bereich, setBereich] = useState<(typeof BEREICHE)[number]["id"]>("felder");

  return (
    <div>
      <div className="mb-4">
        <h2 className="font-serif text-lg font-semibold">Aufnahmeantrag</h2>
        <p className="text-sm text-muted-foreground">
          Was Interessierte im Antrag ausfüllen und bestätigen. Was du hier speicherst, gilt sofort für das Formular „Mitglied werden“ und das PDF, das daraus entsteht.
        </p>
      </div>

      <Bereichswahl bereiche={BEREICHE} aktiv={bereich} onWechsel={setBereich} />

      {bereich === "felder" && <AntragsfelderAdmin />}
      {bereich === "texte" && <Antragstexte />}
      {bereich === "satzung" && <SatzungEinstellung />}
    </div>
  );
}
