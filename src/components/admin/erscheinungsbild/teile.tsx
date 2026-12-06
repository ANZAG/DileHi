import { useState } from "react";
import { CheckCircle2, ChevronRight, ImagePlus, Loader2, Send, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { datumDe, plusMonate, tageBis } from "@/lib/datum";
import { surfaceColors, hexToHsl, hslToHex, kontrast, readableInk } from "@/lib/farben";
import { readFunctionError } from "@/lib/functionError";
import { Feld as Beschriftung } from "@/components/ui/feld";

/** Bausteine der Einstellungsseite: Abschnitte, Felder, Farbwahl, Bilder, Probeversand. */

export function Abschnitt({ titel, hinweis, children }: {
  titel: string; hinweis?: string; children: React.ReactNode;
}) {
  return (
    <section className="p-5 rounded-lg border bg-card">
      <h3 className="font-serif text-base font-semibold">{titel}</h3>
      {hinweis && <p className="text-sm text-muted-foreground mb-3">{hinweis}</p>}
      {children}
    </section>
  );
}

/**
 * Ein Abschnitt, der zugeklappt anfängt und seinen Stand in der Kopfzeile
 * zeigt.
 *
 * Für Einstellungen, die genau einmal getroffen werden und danach nur noch
 * nachgesehen werden: Die Form der Organisation steht ganz oben, weil alles
 * daran hängt — aber drei Auswahlkästen als Erstes zu sehen, jedes Mal, wenn
 * jemand die Anschrift ändern will, ist zu viel. Zugeklappt steht dort die
 * Antwort („Interessengemeinschaft"), und wer sie ändern will, klappt auf.
 *
 * Als <details> und nicht als eigener Zustand: Das kann der Browser von
 * selbst, es funktioniert ohne JavaScript, und die Tastaturbedienung ist
 * eingebaut.
 */
export function AufklappAbschnitt({ titel, stand, hinweis, children }: {
  titel: string; stand: string; hinweis?: string; children: React.ReactNode;
}) {
  return (
    <details className="p-5 rounded-lg border bg-card group">
      <summary className="flex flex-wrap items-center gap-2 cursor-pointer list-none">
        <ChevronRight
          size={16}
          className="shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
        />
        <h3 className="font-serif text-base font-semibold">{titel}</h3>
        <span className="ml-auto text-sm text-muted-foreground">{stand}</span>
      </summary>
      <div className="mt-3">
        {hinweis && <p className="text-sm text-muted-foreground mb-3">{hinweis}</p>}
        {children}
      </div>
    </details>
  );
}

export function Feld({ label, wert, setze }: { label: string; wert: string; setze: (v: string) => void }) {
  return (
    <div>
      <Beschriftung label={label} labelClassName="text-sm">
        <Input value={wert} onChange={(e) => setze(e.target.value)} />
      </Beschriftung>
    </div>
  );
}

/**
 * Farbwahl mit Vorschau.
 *
 * Die Vorschau zeigt einen echten Knopf in der gewählten Farbe, mit der
 * Schrift, die später darauf steht. Ohne das wählt man eine Farbe, findet sie
 * schön, und merkt erst auf der fertigen Seite, dass die Beschriftung darauf
 * nicht zu lesen ist.
 */
export function Farbwahl({ label, wert, setze, hinweis, vorschau = "knopf" }: {
  label: string; wert: string; setze: (v: string) => void; hinweis?: string;
  /** Was die Vorschau zeigen soll: einen Knopf, eine Fläche mit Rahmen oder nichts. */
  vorschau?: "knopf" | "flaeche" | "keine";
}) {
  const gueltig = hexToHsl(wert) !== null;
  return (
    <div>
      <Label className="text-sm">{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={gueltig ? wert : "#000000"}
          onChange={(e) => setze(e.target.value)}
          className="h-9 w-12 rounded border cursor-pointer bg-background"
          aria-label={label}
        />
        <Input value={wert} onChange={(e) => setze(e.target.value)} className="font-mono" />
      </div>
      {gueltig && vorschau === "flaeche" ? (
        // Bei der Flächenfarbe zeigt ein Knopf nichts Nützliches. Gebraucht
        // wird der Abstand zwischen Grund, Kasten und Rahmen – genau der lässt
        // sich falsch einstellen.
        <div
          className="mt-2 rounded-md p-3"
          style={{ background: `hsl(${surfaceColors(wert)?.["--background"]})` }}
        >
          <div
            className="rounded-md border px-3 py-2 text-sm"
            style={{
              background: `hsl(${surfaceColors(wert)?.["--card"]})`,
              borderColor: `hsl(${surfaceColors(wert)?.["--border"]})`,
              color: `hsl(${readableInk(wert)})`,
            }}
          >
            So sieht ein Kasten aus
          </div>
        </div>
      ) : gueltig && vorschau === "keine" ? null : gueltig ? (
        <div
          className="mt-2 inline-flex items-center rounded-md px-4 py-2 text-sm font-medium"
          style={{ background: wert, color: `hsl(${readableInk(wert)})` }}
        >
          So sieht ein Knopf aus
        </div>
      ) : (
        <p className="mt-2 text-xs text-destructive">Keine gültige Farbe (z. B. #dd9933).</p>
      )}
      {hinweis && <p className="text-xs text-muted-foreground mt-1">{hinweis}</p>}
    </div>
  );
}

/**
 * Der Ton der gedämpften Flächen – wahlweise.
 *
 * Normalerweise ergibt er sich aus der Kastenfarbe. Wer eine vorhandene Seite
 * nachbaut, braucht aber deren Sandton genau; dafür lässt er sich hier
 * festlegen. Ausgeschaltet wird die Spalte wieder leer, und es gilt die
 * Ableitung.
 */
export function FarbeGedaempft({ kasten, wert, setze }: {
  kasten: string; wert: string | null; setze: (v: string | null) => void;
}) {
  const eigen = Boolean(wert);
  const abgeleitet = (() => {
    const basis = hexToHsl(kasten);
    return basis ? hslToHex({ ...basis, l: Math.max(0, basis.l - 4) }) : "#e5e5e5";
  })();
  return (
    <div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={eigen}
          onChange={(e) => setze(e.target.checked ? abgeleitet : null)}
        />
        Eigener Ton für gedämpfte Flächen
      </label>
      {eigen ? (
        <div className="mt-2">
          <Farbwahl
            label="Gedämpfte Flächen"
            wert={wert ?? abgeleitet}
            setze={setze}
            hinweis="Farbbänder und abgesetzte Kästen im Seitenbaukasten („Gedämpft“)."
          />
        </div>
      ) : (
        <p className="text-xs text-muted-foreground mt-1">
          Ergibt sich aus der Farbe der Kästen ({abgeleitet}).
        </p>
      )}
    </div>
  );
}

/**
 * Die Schriftfarbe für Hervorhebungen – wahlweise.
 *
 * Eure Farbe steht auch als Schrift auf der Seite: der Name in der
 * Kopfzeile, der aktive Menüpunkt, Jahreszahlen, Untertitel, Links. Ein
 * kräftiges Orange oder Gelb ist als Knopf richtig, als Schrift auf hellem
 * Grund aber kaum zu lesen. Automatisch abdunkeln hat ein Braun ergeben, das
 * niemand gewählt hätte; deshalb wählt der Verein den Ton selbst, und die
 * Maske sagt dazu, ob er lesbar ist. Knöpfe und Flächen bleiben in eurer
 * Farbe.
 */
export function SchriftfarbeHervorhebung({ vereinsfarbe, kasten, dunkel, wert, setze }: {
  vereinsfarbe: string; kasten: string; dunkel: string;
  wert: string | null; setze: (v: string | null) => void;
}) {
  const eigen = Boolean(wert);
  // Gemessen am Seitengrund: zwei Stufen heller als die Kästen, wie in
  // surfaceColors. Auf den Kästen selbst liegt der Wert kaum anders.
  const grund = (() => {
    const basis = hexToHsl(kasten);
    return basis ? hslToHex({ ...basis, l: Math.min(100, basis.l + 2) }) : "#ffffff";
  })();
  const schrift = eigen && wert && hexToHsl(wert) ? wert : vereinsfarbe;
  const wertVereinsfarbe = kontrast(vereinsfarbe, grund);
  return (
    <div className="rounded-md bg-muted/50 p-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={eigen}
          // Als Ausgangspunkt der dunkle Ton: Der ist sicher lesbar. Ein Ton
          // aus Wappen oder Landesfarben passt meist besser – den trägt man
          // dann ein.
          onChange={(e) => setze(e.target.checked ? (hexToHsl(dunkel) ? dunkel : "#1c1917") : null)}
          className="h-4 w-4 accent-primary"
        />
        Eigene Schriftfarbe für Hervorhebungen
      </label>
      <p className="text-xs text-muted-foreground mt-1">
        Eure Farbe steht auch als Schrift auf der Seite: Name in der Kopfzeile,
        aktiver Menüpunkt, Jahreszahlen, Untertitel, Links. Als Schrift auf
        hellem Grund lesbar ist sie{" "}
        <Kontrastwert wert={wertVereinsfarbe} />.
        Knöpfe und Flächen bleiben in jedem Fall in eurer Farbe.
      </p>
      {eigen && (
        <div className="mt-3 max-w-sm">
          <Farbwahl
            label="Schrift für Hervorhebungen"
            wert={wert ?? ""}
            setze={setze}
            vorschau="keine"
            hinweis="Ein Ton aus eurem Wappen oder euren Landesfarben passt meist besser als eine abgedunkelte Vereinsfarbe."
          />
          <p className="text-xs text-muted-foreground mt-1">
            Lesbar: <Kontrastwert wert={wert ? kontrast(wert, grund) : null} />
          </p>
        </div>
      )}
      {/* Wie es auf der Seite aussieht: Schrift auf dem Seitengrund, daneben
          ein Knopf in eurer Farbe – beides muss zueinander passen. */}
      <div
        className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-md px-4 py-3"
        style={{ background: grund }}
      >
        <span className="font-serif text-lg font-semibold" style={{ color: schrift }}>Euer Vereinsname</span>
        <span className="text-sm font-medium" style={{ color: schrift }}>1290–1310</span>
        <span className="text-sm underline" style={{ color: schrift }}>ein Link</span>
        <span
          className="inline-flex items-center rounded-md px-3 py-1.5 text-sm font-medium"
          style={{ background: vereinsfarbe, color: `hsl(${readableInk(vereinsfarbe)})` }}
        >
          Knopf
        </span>
      </div>
    </div>
  );
}

/** „4,8 : 1 – gut lesbar". Ab 4,5 : 1 reicht es nach WCAG für Fließtext. */
export function Kontrastwert({ wert }: { wert: number | null }) {
  if (wert === null) return <span>–</span>;
  const zahl = wert.toLocaleString("de-DE", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const urteil = wert >= 4.5 ? "gut lesbar" : wert >= 3 ? "nur für große Schrift" : "zu blass";
  return (
    <span className={wert >= 4.5 ? "font-medium text-foreground" : "font-medium text-destructive"}>
      {zahl} : 1, {urteil}
    </span>
  );
}

export function BildKasten({ titel, adresse, ersatz, ersatzHinweis, laedt, hinweis, formate, onDatei, onEntfernen }: {
  titel: string;
  adresse: string | null;
  /** Was ohne eigenes Bild tatsächlich angezeigt wird, falls es so etwas gibt. */
  ersatz: string | null;
  ersatzHinweis: string;
  laedt: boolean;
  hinweis: string;
  /** Welche Dateitypen die Auswahl anbietet. */
  formate?: string;
  onDatei: (d: File | undefined) => void;
  onEntfernen: () => void;
}) {
  const zeigt = adresse ?? ersatz;
  return (
    <div>
      <Label className="text-sm">{titel}</Label>
      <div className="mt-1 flex items-center gap-3">
        <div className="h-16 w-16 rounded border bg-muted/30 flex items-center justify-center overflow-hidden shrink-0">
          {zeigt ? (
            <img src={zeigt} alt="" className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-xs text-muted-foreground text-center px-1">kein Bild</span>
          )}
        </div>
        <div className="min-w-0">
          <label className="inline-flex items-center gap-1.5 text-sm text-primary cursor-pointer hover:underline">
            {laedt ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
            {laedt ? "Wird hochgeladen …" : "Datei wählen"}
            <input
              type="file"
              accept={formate ?? "image/*"}
              className="sr-only"
              disabled={laedt}
              onChange={(e) => { onDatei(e.target.files?.[0]); e.target.value = ""; }}
            />
          </label>
          {adresse && (
            <button
              type="button"
              onClick={onEntfernen}
              className="block text-xs text-muted-foreground hover:text-destructive mt-1"
            >
              Entfernen
            </button>
          )}
          <p className="text-xs text-muted-foreground mt-1">
            {adresse ? hinweis : ersatzHinweis}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Probeversand an die eigene Adresse.
 *
 * Die Meldung des Mailservers steht danach im Klartext da. Genau daran
 * scheitert die Einrichtung sonst: „Es kommt nichts an" ist keine Auskunft,
 * „535 Authentication credentials invalid" schon.
 */
export function Probeversand({ ungespeichert }: { ungespeichert: boolean }) {
  const [laeuft, setLaeuft] = useState(false);
  const [ergebnis, setErgebnis] = useState<{ ok: boolean; text: string } | null>(null);

  const senden = async () => {
    setLaeuft(true);
    setErgebnis(null);
    try {
      const { data, error } = await supabase.functions.invoke("mail-test");
      // Bei einem Fehlerstatus steckt die eigentliche Meldung im Rumpf der
      // Antwort, nicht in `error` – sonst stuende hier nur „non-2xx status".
      const rumpf = (data ?? {}) as { ok?: boolean; weg?: string; an?: string; fehler?: string };
      if (rumpf.ok) {
        setErgebnis({ ok: true, text: `Über ${rumpf.weg} an ${rumpf.an} verschickt.` });
      } else {
        const ausRumpf = rumpf.fehler ?? (await readFunctionError(error));
        setErgebnis({ ok: false, text: ausRumpf || "Unbekannter Fehler" });
      }
    } catch (err) {
      setErgebnis({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setLaeuft(false);
    }
  };

  return (
    <div className="rounded-lg border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={senden} disabled={laeuft}>
          {laeuft ? <Loader2 size={15} className="mr-1 animate-spin" /> : <Send size={15} className="mr-1" />}
          Probeversand an mich
        </Button>
        <p className="text-xs text-muted-foreground">
          Geht an die Adresse, mit der du angemeldet bist.
          {ungespeichert && " Bitte erst speichern. Geprüft wird der gespeicherte Stand."}
        </p>
      </div>
      {ergebnis && (
        <p
          className={`mt-2 flex items-start gap-1.5 text-sm ${
            ergebnis.ok ? "text-foreground" : "text-destructive"
          }`}
        >
          {ergebnis.ok
            ? <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
            : <XCircle size={15} className="mt-0.5 shrink-0" />}
          <span className="break-words">{ergebnis.text}</span>
        </p>
      )}
    </div>
  );
}

/**
 * Wie lange der Bescheid noch für Zuwendungsbestätigungen reicht.
 *
 * Ein Freistellungsbescheid höchstens fünf Jahre, eine Feststellung nach
 * § 60a AO höchstens drei Jahre (§ 63 Abs. 5 AO). Danach darf der Verein keine
 * Zuwendungsbestätigungen mehr ausstellen – das merkt man sonst erst, wenn
 * jemand eine braucht.
 */
export function BescheidHinweis({ art, datum }: { art: "exemption" | "assessment_60a"; datum: string | null }) {
  if (!datum) return null;
  const jahre = art === "assessment_60a" ? 3 : 5;
  const bis = plusMonate(datum, jahre * 12);
  const tage = tageBis(bis);
  const farbe = tage < 0 ? "text-destructive" : tage < 180 ? "text-amber-700" : "text-muted-foreground";
  return (
    <p className={`text-xs ${farbe}`}>
      {tage < 0
        ? `Der Bescheid ist älter als ${jahre} Jahre. Zuwendungsbestätigungen darf der Verein erst mit einem neuen Bescheid wieder ausstellen.`
        : `Für Zuwendungsbestätigungen reicht der Bescheid bis ${datumDe(bis)} (§ 63 Abs. 5 AO).`}
    </p>
  );
}
