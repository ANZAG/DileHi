import { useState } from "react";
import { BookPlus, Inbox, Link2, type LucideIcon } from "lucide-react";
import { useKategorien } from "@/hooks/useKategorien";
import type { Weiche } from "@/lib/scan/speicher";
import OrdnerWahl from "@/neu/components/quellen/OrdnerWahl";
import VorhandeneQuelle from "@/neu/components/quellen/VorhandeneQuelle";

/** Die Ziele, unter denen man hier wählt; „Seiten ersetzen“ beginnt in der Vorschau einer Quelle. */
type Wahl = Exclude<Weiche, { art: "ersetzen" }>;
type Art = Wahl["art"];

const WEGE: { art: Art; Zeichen: LucideIcon; name: string; text: string }[] = [
  { art: "neu", Zeichen: BookPlus, name: "Neue Quelle", text: "Kommt gleich in den richtigen Ordner" },
  { art: "quelle", Zeichen: Link2, name: "Vorhandene Quelle", text: "Steht schon da, nur ohne Datei" },
  { art: "eingang", Zeichen: Inbox, name: "Weiß ich noch nicht", text: "Später im Eingangskorb einsortieren" },
];

/** Erster Schritt beim Scannen: wohin das Buch gehört. Alle drei Wege enden in der Quellensammlung. */
export function WeicheWahl({ vorgabe: alleVorgabe, epochVorgabe, ordnerVorgabe, onWahl }: {
  vorgabe: Weiche | null;
  epochVorgabe: string;
  ordnerVorgabe: string | null;
  onWahl: (w: Wahl) => void;
}) {
  const vorgabe = alleVorgabe?.art === "ersetzen" ? null : alleVorgabe;
  const kategorien = useKategorien();
  const [art, setArt] = useState<Art>(vorgabe?.art ?? "neu");
  const [titel, setTitel] = useState(vorgabe?.titel ?? "");
  const [epochWahl, setEpoch] = useState(vorgabe && vorgabe.art !== "eingang" ? vorgabe.epoch : epochVorgabe);
  const [ordner, setOrdner] = useState<string | null>(vorgabe?.art === "neu" ? vorgabe.folderId : ordnerVorgabe);
  const [quelle, setQuelle] = useState(vorgabe?.art === "quelle" ? { id: vorgabe.sourceId, title: vorgabe.titel, epoch: vorgabe.epoch } : null);
  const epoch = epochWahl || kategorien[0]?.value || "";
  const bereit = art === "quelle" ? !!quelle : art === "eingang" || !!epoch;

  const weiter = () => {
    if (art === "quelle") { if (quelle) onWahl({ art, sourceId: quelle.id, titel: quelle.title, epoch: quelle.epoch }); }
    else if (art === "neu") onWahl({ art, titel: titel.trim(), epoch, folderId: ordner });
    else onWahl({ art, titel: titel.trim() });
  };

  return (
    <div className="scanziel">
      <h2>Wohin gehört das Buch?</h2>
      <div className="wege" role="radiogroup" aria-label="Wohin gehört das Buch?">
        {WEGE.map(({ art: a, Zeichen, name, text }) => (
          <button key={a} type="button" role="radio" aria-checked={art === a} onClick={() => setArt(a)}>
            <Zeichen aria-hidden strokeWidth={1.6} /><b>{name}</b><small>{text}</small>
          </button>
        ))}
      </div>
      <div className="termin-felder">
        {art === "quelle" ? <VorhandeneQuelle gewaehlt={quelle?.id} onWahl={setQuelle} /> : (
          <div>
            <label htmlFor="scan-titel">Titel</label>
            <input id="scan-titel" value={titel} onChange={(e) => setTitel(e.target.value)} placeholder="Leer lassen: wird aus der Titelseite gelesen" />
          </div>
        )}
        {art === "neu" && (
          <div role="group" aria-labelledby="scan-ordner">
            <span id="scan-ordner" className="feldname">Ordner</span>
            <OrdnerWahl epoch={epoch} ordner={ordner} onWahl={(e, o) => { setEpoch(e); setOrdner(o); }} />
          </div>
        )}
      </div>
      <button type="button" className="knopf" onClick={weiter} disabled={!bereit}>Weiter zum Scannen</button>
    </div>
  );
}
