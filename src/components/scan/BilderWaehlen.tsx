import { useEffect, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import { amIphone } from "@/lib/handy";
import { kleid } from "@/lib/neueAnsicht";

interface Props {
  onBilder: (dateien: FileList | null) => void;
  disabled?: boolean;
}

/** So lange war die Auswahl mindestens offen, wenn sie am Vorbereiten gescheitert ist; vorher hat jemand abgebrochen. */
const VORBEREITET_MS = 20_000;

const NACH_DEM_HAKEN = "Bei vielen Bildern dauert es nach dem blauen Haken einige Minuten, bis sich die Auswahl schließt. Tippe nur einmal und lass das Handy so lange an. Du kannst auch in mehreren Runden auswählen, die Bilder kommen von selbst an die richtige Stelle.";

/**
 * Der Knopf „Bilder übernehmen“ mit seinem Hinweis.
 *
 * iPhone und iPad bereiten nach dem Haken erst alle Bilder vor und zeigen
 * dabei nichts an; scheitert eines, kommt gar keines an. Die Seite erfährt
 * davon nur, dass die Auswahl ohne Bilder zu Ende ist
 * (https://bugs.webkit.org/show_bug.cgi?id=325067).
 */
export function BilderWaehlen({ onBilder, disabled }: Props) {
  const feld = useRef<HTMLInputElement>(null);
  const geoeffnet = useRef(0);
  const [iphone] = useState(amIphone);
  const [nichtsDa, setNichtsDa] = useState(false);
  const [mehr, setMehr] = useState(false);

  // React reicht `cancel` bei Eingabefeldern nicht weiter.
  useEffect(() => {
    const el = feld.current;
    if (!el || !iphone) return;
    const ohneBilder = () => setNichtsDa(Date.now() - geoeffnet.current > VORBEREITET_MS);
    el.addEventListener("cancel", ohneBilder);
    return () => el.removeEventListener("cancel", ohneBilder);
  }, [iphone]);

  return (
    <>
      <label className={`${kleid("inline-flex items-center gap-2 px-3 py-2 rounded-md border focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2", "knopf hell")} ${disabled ? "opacity-50" : "hover:bg-muted cursor-pointer"}`}>
        <ImagePlus size={16} /> Bilder übernehmen
        <input
          ref={feld}
          type="file"
          accept="image/*"
          multiple
          disabled={disabled}
          className="sr-only"
          onClick={() => { geoeffnet.current = Date.now(); setNichtsDa(false); }}
          onChange={(e) => { onBilder(e.target.files); e.target.value = ""; }}
        />
      </label>
      {iphone && (
        <p className={kleid("basis-full text-sm font-medium text-zustand-fehler", "dringend")}>
          {mehr ? NACH_DEM_HAKEN : "Nach dem blauen Haken: nur einmal tippen, warten und das Handy anlassen."}
          <button type="button" aria-expanded={mehr} onClick={() => setMehr(!mehr)} className="ml-2 -my-2.5 py-2.5 underline underline-offset-4">
            {mehr ? "Weniger" : "Mehr lesen"}
          </button>
        </p>
      )}
      {(!iphone || mehr) && (
        <p className={`basis-full text-xs text-muted-foreground ${iphone ? "" : "order-last"}`}>
          „Bilder übernehmen“ nimmt ein ganzes Buch auf, etwa Fotos aus der Kamera-App oder Seiten aus der Software eines Buchscanners.
        </p>
      )}
      {nichtsDa && (
        <p role="alert" className={kleid("basis-full order-last rounded-md border border-primary/40 bg-primary/5 p-3", "basis-full order-last scanmeldung")}>
          Vom iPhone sind keine Bilder angekommen. Nimm weniger auf einmal. Bilder, die nur in iCloud liegen, öffne vorher einmal in der Fotos-App.
        </p>
      )}
    </>
  );
}
