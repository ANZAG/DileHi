import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TEXT_SCHRIFTEN, UEBERSCHRIFT_SCHRIFTEN } from "@/lib/schriften";
import { Feld as Beschriftung } from "@/components/ui/feld";
import { Abschnitt, Farbwahl, FarbeGedaempft, SchriftfarbeHervorhebung, BildKasten } from "./teile";
import { type Erscheinungsbild } from "./typen";

/** Wie die Seite aussieht: Logo, Symbol, Farben und Schriften. */

export function Aussehen({ e }: { e: Erscheinungsbild }) {
  const { entwurf, laedtBild, bildHochladen, bildEntfernen, setze, bildAdresse } = e;
  return (
    <>
      <Abschnitt
        titel="Aussehen"
        hinweis="Logo, Farben und Schriften. Was hier steht, gilt auf der öffentlichen Seite und im Mitgliederbereich."
      >
        <div>
          <h4 className="text-sm font-medium mb-1">Logo und Symbol</h4>
          <p className="text-sm text-muted-foreground mb-3">Das Logo steht in der Kopfzeile, das Symbol im Browsertab.</p>
        <div className="grid sm:grid-cols-2 gap-6">
          {/* Beide zeigen, was gerade wirkt, nicht „leer“: Das Favicon liegt
              auch ohne Eintrag als Datei im Projekt, und ohne Logo zeigt die
              Kopfzeile den Namen als Text. */}
          <BildKasten
            titel="Logo"
            adresse={bildAdresse(entwurf.logo_path)}
            ersatz={null}
            ersatzHinweis="Ohne Logo steht der Name als Text in der Kopfzeile."
            laedt={laedtBild === "logo"}
            hinweis="Am besten breit und mit durchsichtigem Hintergrund. Nimm PNG oder JPEG – andere Formate fehlen auf dem gedruckten Aufnahmeantrag."
            formate="image/png,image/jpeg,image/svg+xml"
            onDatei={(d) => void bildHochladen("logo", d)}
            onEntfernen={() => void bildEntfernen("logo")}
          />
          <BildKasten
            titel="Symbol (Favicon)"
            adresse={bildAdresse(entwurf.favicon_path)}
            ersatz="/favicon.ico"
            ersatzHinweis="Zurzeit das vorgegebene Symbol."
            laedt={laedtBild === "favicon"}
            hinweis="Quadratisch und als PNG, am besten 512 × 512 Pixel. Im Browsertab gilt es sofort, für Suchmaschinen und als App-Symbol ab dem nächsten nächtlichen Lauf."
            onDatei={(d) => void bildHochladen("favicon", d)}
            onEntfernen={() => void bildEntfernen("favicon")}
          />
        </div>

        {/* Ein eigener Schalter statt „Logo entfernen“: Das Logo bleibt für
            den Aufnahmeantrag hinterlegt, auch wenn es im Kopf auf dem Handy
            keinen Platz hat. */}
        <label className="flex items-start gap-2.5 mt-4 cursor-pointer">
          <input
            type="checkbox"
            checked={entwurf.logo_in_header}
            onChange={(e) => setze({ logo_in_header: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-input shrink-0 accent-primary"
          />
          <span className="text-sm">
            Logo in der Kopfzeile anzeigen
            <span className="block text-xs text-muted-foreground">
              Ausgeschaltet steht dort nur der Name. Auf dem Aufnahmeantrag
              erscheint das Logo weiterhin.
            </span>
          </span>
        </label>
      
        </div>

        <div className="pt-5 mt-5 border-t">
          <h4 className="text-sm font-medium mb-1">Farben</h4>
          <p className="text-sm text-muted-foreground mb-3">Eure Farbe zieht sich durch die ganze Seite: Knöpfe, Links und Hervorhebungen.</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <Farbwahl
            label="Eure Farbe"
            wert={entwurf.color_primary}
            setze={(v) => setze({ color_primary: v })}
          />
          <Farbwahl
            label="Dunkler Ton"
            wert={entwurf.color_dark}
            setze={(v) => setze({ color_dark: v })}
            hinweis="Wird nur übernommen, wenn er wirklich dunkel ist."
          />
          <Farbwahl
            label="Kästen"
            wert={entwurf.color_surface}
            setze={(v) => setze({ color_surface: v })}
            hinweis="Die Flächen, auf denen Inhalte liegen. Seitengrund und Rahmen ergeben sich daraus."
            vorschau="flaeche"
          />
          <FarbeGedaempft
            kasten={entwurf.color_surface}
            wert={entwurf.color_muted}
            setze={(v) => setze({ color_muted: v })}
          />
        </div>
        <div className="mt-4">
          <SchriftfarbeHervorhebung
            vereinsfarbe={entwurf.color_primary}
            kasten={entwurf.color_surface}
            dunkel={entwurf.color_dark}
            wert={entwurf.color_accent_text}
            setze={(v) => setze({ color_accent_text: v })}
          />
        </div>
      
        </div>

        <div className="pt-5 mt-5 border-t">
          <h4 className="text-sm font-medium mb-1">Schriften</h4>
          <p className="text-sm text-muted-foreground mb-3">Alle Schriften stehen unter einer freien Lizenz.</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Beschriftung label="Überschriften" labelClassName="text-sm">
              <Select value={entwurf.font_headings} onValueChange={(v) => setze({ font_headings: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {UEBERSCHRIFT_SCHRIFTEN.map((s) => (
                    <SelectItem key={s.name} value={s.name}>
                      {s.name} – {s.beschreibung}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Beschriftung>
          </div>
          <div>
            <Beschriftung label="Fließtext" labelClassName="text-sm">
              <Select value={entwurf.font_body} onValueChange={(v) => setze({ font_body: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TEXT_SCHRIFTEN.map((s) => (
                    <SelectItem key={s.name} value={s.name}>
                      {s.name} – {s.beschreibung}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Beschriftung>
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          Die Schrift wird erst nach dem Speichern und Neuladen sichtbar.
        </p>
      
        </div>
      </Abschnitt>

    </>
  );
}
