import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link, useSearchParams } from "react-router-dom";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { useQueryClient } from "@tanstack/react-query";
import { useDateiablage } from "@/daten/einstellungen";
import { ladeQuelleFuerVorschau, quellenSchluessel } from "@/daten/quellen";
import { amHandy } from "@/lib/handy";
import { Camera, CheckCircle2, FileUp, Loader2, Pencil, RotateCcw, RotateCw, Smartphone } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { SEITE } from "@/lib/layout";
import { KameraAufnahme } from "@/components/scan/KameraAufnahme";
import { NeuZuschneiden } from "@/components/scan/NeuZuschneiden";
import { OrdnerBeobachten } from "@/components/scan/OrdnerBeobachten";
import { BilderUebernahme } from "@/components/scan/BilderUebernahme";
import { BilderWaehlen } from "@/components/scan/BilderWaehlen";
import { useWachBleiben } from "@/components/scan/useWachBleiben";
import { Seitenliste } from "@/components/scan/Seitenliste";
import { BuchFortsetzen } from "@/components/scan/BuchFortsetzen";
import { buchAbgeben, buchEintragen, offeneBuecher, type OffenesBuch } from "@/daten/scanBuecher";
import { buchHolen, buchLoeschen, dateienHolen, rohHolen, Sicherung, type SicherungsStand, type Verbinden } from "@/lib/scan/sicherung";
import { LESBAR_GRENZE, pruefungFuer, seitePruefen } from "@/lib/scan/pruefung";
import { WeicheWahl } from "@/components/scan/WeicheWahl";
import { useTexterkennung } from "@/components/scan/useTexterkennung";
import { useTitelVorschlag, type TitelVorschlag } from "@/components/scan/useTitelVorschlag";
import { MASS_SEITEN } from "@/lib/scan/titelei";
import { abschliessen, seitenInReihenfolge, type Schritt } from "@/lib/scan/abschluss";
import { buchTitel } from "@/lib/scan/buchPdf";
import { STANDARD_VIERECK } from "@/lib/scan/geometrie";
import { buchImFoto, GANZES_BILD, neuAusschneiden } from "@/lib/scan/buchImFoto";
import { aufnahmeStreichen } from "@/lib/scan/zusammenfuehren";
import { jpegDrehen, vorschauBild } from "@/lib/scan/leinwand";
import { kopfstandBestaetigen, ocrBeenden, schaerfeLesen, SCHRIFT_NAME, type Schrift, type SchriftWahl } from "@/lib/scan/ocr";
import { bilderAuswaehlen, dateiKennung, einreihen, MAX_FEHLER_IN_FOLGE, mitgebrachteBilder, type Uebernahme } from "@/lib/scan/uebernahme";
import { ersetzenIn, seitenBezeichnung, type ErsetzenZiel } from "@/lib/scan/ersetzen";
import {
  allesLoeschen, dateiLaden, dateiLoeschen, dateiSpeichern, neueKennung, sitzungLaden, sitzungSpeichern, speicherBehalten, textLaden, textLoeschen, textSpeichern, verwaisteLoeschen,
  type Aufnahme, type Sitzung, type Weiche,
} from "@/lib/scan/speicher";
import { seitenAusAufnahme, type Zuschnitt } from "@/lib/scan/verarbeitung";
import { VERARBEITUNG_STAND, zuschnittDrehen } from "@/lib/scan/verarbeitungKern";
import { liegtQuer, seitenAuffrischen } from "@/lib/scan/auffrischen";
import { stehtAufDemKopf } from "@/lib/scan/aufbereitung";
import { doppelseitenFuer, seitenLesen, seitenText } from "@/lib/scan/seitentausch";
import { useToast } from "@/hooks/use-toast";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { NEUE_ANSICHT, kleid } from "@/lib/neueAnsicht";
import { WeicheWahl as NeueWeicheWahl } from "@/neu/components/scan/WeicheWahl";

/**
 * Quellensammlung → Scannen: ein Buch mit Webcam oder Handy aufnehmen,
 * Text erkennen lassen und als durchsuchbares PDF in die Quellensammlung
 * legen. Ablauf und Gründe: docs/scannen.md.
 */

const STANDARD_ZUSCHNITT: Zuschnitt = {
  drehung: 0, viereck: STANDARD_VIERECK, doppelseite: true, bund: 0.5, farbig: false, finger: true, glaetten: true, randAuto: true,
};
/** So viele übernommene Bilder dürfen auf die Schärfeprüfung warten. */
const PRUEFUNG_RUECKSTAND = 2;
const ZUSCHNITT_MERKER = "scan-zuschnitt";
/** So oft sieht der Scanner nach, ob ein anderes Gerät am selben Buch etwas gesichert hat. */
const NACHSEHEN_MS = 60_000;

/** Kamera und Buch stehen beim nächsten Mal meist wieder so – also merken. */
function gemerkterZuschnitt(): Zuschnitt {
  try {
    const z = JSON.parse(localStorage.getItem(ZUSCHNITT_MERKER) ?? "null") as Zuschnitt | null;
    if (z && Array.isArray(z.viereck) && z.viereck.length === 4) return { ...STANDARD_ZUSCHNITT, ...z };
  } catch { /* ohne Merker */ }
  return STANDARD_ZUSCHNITT;
}

const leereSitzung = (zuschnitt: Zuschnitt): Sitzung => ({
  version: 1, weiche: null, zuschnitt, schriftWahl: "auto", schrift: null, aufnahmen: [],
});

/** Schritte beim Abschluss: ganze Bücher gehen an den Server, neue Seiten einer Quelle baut das Gerät. */
type LaufSchritt = Schritt | "sichern" | "abgeben";

const SCHRITT_TEXT: Record<LaufSchritt, string> = {
  sichern: "Die letzten Seiten werden in SharePoint gesichert",
  abgeben: "Wird dem Server übergeben",
  pdf: "PDF wird gebaut",
  hochladen: "Wird nach SharePoint geladen",
  zuordnen: "Quelle wird eingetragen",
  text: "Texterkennung wird beim Server bestellt",
  fertig: "Fertig",
};

/**
 * Zeigt, was aus dem Buch gelesen wurde und beim Hochladen in leere Felder
 * kommt – damit man einen Lesefehler noch vorher sieht.
 */
function TitelHinweis({ vorschlag, angaben, startTitel, onUebernehmen }: {
  vorschlag: TitelVorschlag;
  angaben: { titel?: string; autor?: string; jahr?: string };
  startTitel?: string;
  onUebernehmen: () => void;
}) {
  const titelKommt = !angaben.titel && !startTitel ? vorschlag.titel : undefined;
  const autorKommt = !angaben.autor ? vorschlag.autor : undefined;
  const jahrKommt = !angaben.jahr ? vorschlag.jahr : undefined;
  if (!titelKommt && !autorKommt && !jahrKommt) return null;
  return (
    <div className="text-sm rounded-md border border-primary/30 bg-primary/5 px-3 py-2 space-y-1">
      <p>
        <span className="text-muted-foreground">{vorschlag.quelle ? `Aus dem Katalog (${vorschlag.quelle}, ISBN ${vorschlag.isbn})` : "Von der Titelseite gelesen"}:</span>{" "}
        {[titelKommt && `„${titelKommt}“`, autorKommt, jahrKommt].filter(Boolean).join(" · ")}
      </p>
      <p className="text-xs text-muted-foreground">
        Kommt beim Hochladen in die leeren Felder.{" "}
        <button type="button" onClick={onUebernehmen} className="underline hover:text-foreground">Jetzt übernehmen und prüfen</button>
      </p>
    </div>
  );
}

function zielText(w: Weiche): string {
  if (w.art === "ersetzen") return `für „${w.titel}“`;
  if (w.art === "quelle") return `an die Quelle „${w.titel}“`;
  if (w.art === "neu") return w.titel ? `als neue Quelle „${w.titel}“` : "als neue Quelle";
  return w.titel ? `in den Posteingang („${w.titel}“)` : "in den Posteingang";
}

const Scannen = () => {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [sitzung, setSitzung] = useState<Sitzung | null>(null);
  const sitzungRef = useRef<Sitzung | null>(null);
  sitzungRef.current = sitzung;
  const [bilder, setBilder] = useState<Map<string, string>>(new Map());
  const [inArbeit, setInArbeit] = useState(0);
  const [weicheZeigen, setWeicheZeigen] = useState(false);
  const [angabenOffen, setAngabenOffen] = useState(false);
  // Am Handy läuft die Kamera im Vollbild: Dort verdeckt das Kamerabild sonst
  // alle Knöpfe. Ausserhalb steht statt der Vorschau nur ein Knopf, damit die
  // Seitenliste zu sehen ist.
  const [istHandy] = useState(amHandy);
  const [vollbild, setVollbild] = useState(istHandy);
  const [zuschneiden, setZuschneiden] = useState<{ aufnahmeId: string; roh: Blob; zuschnitt: Zuschnitt } | null>(null);
  const [lauf, setLauf] = useState<{ schritt: LaufSchritt; anteil: number } | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [verwerfenFragen, setVerwerfenFragen] = useState(false);
  const [fertig, setFertig] = useState<{ name: string; eingang: boolean; ersetzt?: string; beimServer?: boolean } | null>(null);
  /** Aus der Vorschau einer Quelle bestellt, aber hier liegt noch ein anderes Buch. */
  const [tauschWartet, setTauschWartet] = useState<Extract<Weiche, { art: "ersetzen" }> | null>(null);
  /** Die nächste Aufnahme ersetzt diese Seite(n); `doppelVorher` stellt die Einstellung danach wieder her. */
  const [ersetzen, setErsetzen] = useState<(ErsetzenZiel & { text: string; doppelVorher: boolean }) | null>(null);
  const ersetzenRef = useRef(ersetzen);
  ersetzenRef.current = ersetzen;
  /** Kurz hervorgehoben (und ins Bild gerollt): die gerade ersetzte Aufnahme. */
  const [markiert, setMarkiert] = useState<string | null>(null);
  /** Die letzte Aufnahme ist unscharf: in der Kamera gleich anbieten, sie zu ersetzen. */
  const [warnung, setWarnung] = useState<{ aufnahmeId: string; text: string } | null>(null);
  const kette = useRef<Promise<void>>(Promise.resolve());
  /**
   * Zählt weiter, sobald ein anderes Buch an die Stelle des bisherigen tritt.
   * Aufnahmen, die dann noch verarbeitet werden, gehören zum alten Buch und
   * dürfen nicht im neuen landen.
   */
  const buchRunde = useRef(0);
  /** Die Schärfeprüfung liest eine Aufnahme nach der anderen, neben der Verarbeitung her. */
  const schaerfeKette = useRef<Promise<void>>(Promise.resolve());
  /** Schrift, in der sich das Buch bei der Schärfeprüfung lesen liess, solange die Texterkennung keine bestimmt hat. */
  const schaerfeSchrift = useRef<Schrift>("antiqua");
  /** Ausgewählte Bilder, solange offen ist, ob eine oder zwei Seiten darauf sind. */
  const [auswahl, setAuswahl] = useState<{ neu: File[]; schonDa: number; zuBuchMit?: number } | null>(null);
  const [uebernahme, setUebernahme] = useState<Uebernahme | null>(null);
  const uebernahmeAnhalten = useRef(false);
  const speicherFehler = useRef(false);
  const glaettHinweis = useRef(false);

  const { data: fileStorage, isLoading: ablageLaedt } = useDateiablage();

  const geraet = istHandy ? "handy" : "rechner";
  const sicherung = useRef<Sicherung | null>(null);
  const buchWirdAngelegt = useRef(false);
  const [sicherungsStand, setSicherungsStand] = useState<SicherungsStand | null>(null);
  const [buecher, setBuecher] = useState<OffenesBuch[]>([]);
  const [buchLaedt, setBuchLaedt] = useState<number | null>(null);

  const aendern = useCallback((f: (s: Sitzung) => Sitzung) => setSitzung((s) => (s ? f(s) : s)), []);

  /**
   * Was ein anderes Gerät an diesem Buch gemacht hat, in die offene Sitzung
   * übernehmen. Die Bilder dazu holt die Seitenliste, sobald man sie sieht.
   */
  const standVerbinden = (projekt: string): Verbinden => async (zusammen) => {
    let vorher: Sitzung | null = null;
    // Gleich ausgeführt, damit keine Aufnahme zwischen altem und neuem Stand verloren geht.
    flushSync(() => setSitzung((s) => {
      vorher = s;
      return s?.projekt === projekt ? zusammen(s) : s;
    }));
    const danach = sitzungRef.current;
    const davor = vorher as Sitzung | null;
    if (!davor || danach?.projekt !== projekt) return null;
    await sitzungSpeichern(danach);
    const seiten = (s: Sitzung) => s.aufnahmen.flatMap((a) => a.seiten);
    const bilderDavor = seiten(davor), bilderDanach = new Set(seiten(danach).map((x) => x.bildId)), idsDanach = new Set(seiten(danach).map((x) => x.id));
    const ueberholt = bilderDavor.filter((x) => !bilderDanach.has(x.bildId));
    const fotosDanach = new Set(danach.aufnahmen.map((a) => a.rohId));
    for (const a of davor.aufnahmen) if (!fotosDanach.has(a.rohId)) await dateiLoeschen(a.rohId);
    for (const x of ueberholt) {
      await dateiLoeschen(x.bildId);
      if (!idsDanach.has(x.id)) await textLoeschen(x.id);
    }
    if (ueberholt.length) bilderVergessen(ueberholt.map((x) => x.bildId));
    const idsDavor = new Set(bilderDavor.map((x) => x.id));
    const dazu = seiten(danach).filter((x) => !idsDavor.has(x.id)).length;
    if (dazu > 0) toast({ title: `${dazu} ${dazu === 1 ? "Seite" : "Seiten"} vom anderen Gerät ${dazu === 1 ? "ist" : "sind"} dazugekommen` });
    return danach;
  };

  // Eine angefangene Sitzung wieder aufnehmen.
  useEffect(() => {
    let aktiv = true;
    (async () => {
      const gespeichert = await sitzungLaden();
      if (!aktiv) return;
      if (gespeichert?.version === 1) {
        // Vorschaubilder holt die Seitenliste nach, nur für die sichtbaren Seiten.
        setSitzung(gespeichert);
      } else {
        setSitzung(leereSitzung(gemerkterZuschnitt()));
      }
    })();
    return () => {
      aktiv = false;
      void ocrBeenden();
    };
  }, []);

  useEffect(() => () => { for (const u of bilder.values()) URL.revokeObjectURL(u); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Aus der Vorschau einer Quelle: „Seiten neu fotografieren“.
  const tauschQuelle = params.get("ersetzen");
  const tauschSeiten = params.get("seiten");
  const geladen = sitzung !== null;

  // In der Quellensammlung ausgewählte Bilder, die Seiten eines Buchs sind.
  useEffect(() => {
    if (!geladen) return;
    const dateien = mitgebrachteBilder();
    if (!dateien.length) return;
    setVollbild(false);
    setAuswahl({ ...bilderAuswaehlen(dateien, sitzungRef.current?.aufnahmen ?? []), zuBuchMit: sitzungRef.current?.aufnahmen.length });
  }, [geladen]);

  useEffect(() => {
    if (!geladen || !tauschQuelle) return;
    let aktiv = true;
    (async () => {
      const seiten = seitenLesen(tauschSeiten ?? "");
      const quelle = await ladeQuelleFuerVorschau(tauschQuelle).catch(() => null);
      if (!aktiv) return;
      // Neu laden soll den Auftrag nicht noch einmal stellen.
      setParams({}, { replace: true });
      if (!seiten || !quelle) {
        setFehler(!quelle ? "Die Quelle wurde nicht gefunden." : "Die Seitenzahlen sind nicht zu lesen.");
        return;
      }
      const weiche: Weiche = { art: "ersetzen", sourceId: quelle.id, titel: quelle.title, seiten };
      const jetzt = sitzungRef.current;
      if (jetzt && jetzt.aufnahmen.length > 0) setTauschWartet(weiche);
      else tauschBeginnen(weiche);
    })();
    return () => { aktiv = false; };
  }, [geladen, tauschQuelle]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!sitzung) return;
    sitzungSpeichern(sitzung).catch(() => {
      if (speicherFehler.current) return;
      speicherFehler.current = true;
      setFehler("Der Zwischenspeicher des Browsers nimmt nichts mehr an. Lade das Buch bald hoch – bei einem Absturz wären die Seiten weg.");
    });
  }, [sitzung]);

  // Jede Aufnahme gleich nach SharePoint sichern. Neue Fotos für einzelne
  // Seiten einer Quelle nicht: Das sind nur wenige, und sie gehen gleich hoch.
  // Während das PDF hochgeht, auch nicht: Die Leitung gehört dem PDF.
  useEffect(() => {
    if (!sitzung || fileStorage !== "sharepoint" || sitzung.weiche?.art === "ersetzen" || !sitzung.aufnahmen.length || lauf) return;
    if (!sitzung.projekt) {
      if (buchWirdAngelegt.current) return;
      buchWirdAngelegt.current = true;
      buchEintragen(sitzung.angaben?.titel || sitzung.weiche?.titel || "", geraet)
        .then((projekt) => aendern((s) => ({ ...s, projekt })))
        // Ohne Netz geht es ohne Sicherung weiter; die nächste Änderung versucht es wieder.
        .catch(() => undefined)
        .finally(() => { buchWirdAngelegt.current = false; });
      return;
    }
    if (sicherung.current?.projekt !== sitzung.projekt) {
      sicherung.current?.beenden();
      sicherung.current = new Sicherung(sitzung.projekt, geraet, setSicherungsStand, standVerbinden(sitzung.projekt));
    }
    void sicherung.current.geaendert(sitzung);
  }, [sitzung, fileStorage]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => sicherung.current?.beenden(), []);

  // Angefangene Bücher anbieten, solange hier keines liegt.
  const leer = sitzung !== null && sitzung.aufnahmen.length === 0;
  useEffect(() => {
    if (fileStorage !== "sharepoint" || sitzung === null) return;
    if (!leer) { setBuecher([]); return; }
    let aktiv = true;
    void offeneBuecher().catch(() => [] as OffenesBuch[]).then((alle) => { if (aktiv) setBuecher(alle); });
    return () => { aktiv = false; };
  }, [fileStorage, leer]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (sitzung && !leer) void speicherBehalten(); }, [leer]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arbeiten Handy und Rechner zugleich am Buch, kommen die Seiten des anderen
  // von selbst dazu – auch wenn hier gerade nichts zu sichern ist.
  useEffect(() => {
    const nachsehen = () => { if (document.visibilityState === "visible") sicherung.current?.nachsehen(); };
    const takt = setInterval(nachsehen, NACHSEHEN_MS);
    document.addEventListener("visibilitychange", nachsehen);
    return () => { clearInterval(takt); document.removeEventListener("visibilitychange", nachsehen); };
  }, []);

  /** Das Buch noch einmal sichern, obwohl es die alte Sicherung nicht mehr gibt. */
  const neuSichern = () => {
    sicherung.current?.beenden();
    sicherung.current = null;
    setSicherungsStand(null);
    aendern((s) => ({ ...s, projekt: undefined }));
  };

  const buchFortsetzen = async (projekt: string) => {
    setBuchLaedt(0);
    try {
      const geholt = await buchHolen(projekt, setBuchLaedt);
      buchRunde.current++;
      sicherung.current?.beenden();
      sicherung.current = null;
      setSicherungsStand(null);
      await sitzungSpeichern(geholt).catch(() => undefined);
      await verwaisteLoeschen(geholt);
      bilderVergessen([...bilder.keys()]);
      setBuecher([]);
      setFertig(null);
      setSitzung(geholt);
    } catch (err) {
      setFehler(`Das Buch liess sich nicht holen: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBuchLaedt(null);
    }
  };

  /** Ein Buch, dessen Fertigstellen auf dem Server scheiterte, noch einmal abgeben. */
  const nochmalAbgeben = async (projekt: string) => {
    try {
      await buchAbgeben(projekt);
      setBuecher((alle) => alle.map((b) => (b.id === projekt ? { ...b, abgegeben: true, fehler: null } : b)));
    } catch (err) {
      setFehler(`Das Buch liess sich nicht abgeben: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  /** Das Foto einer Aufnahme – vom Server, wenn das Buch anderswo begonnen wurde. */
  const rohLaden = async (rohId: string) => {
    const hier = await dateiLaden(rohId);
    const projekt = sitzungRef.current?.projekt;
    return hier ?? (projekt ? await rohHolen(projekt, rohId).catch(() => undefined) : undefined);
  };

  /** Eine fertige Seite – vom Server, wenn sie auf diesem Gerät fehlt. */
  const seiteLaden = async (bildId: string) => {
    const hier = await dateiLaden(bildId);
    const projekt = sitzungRef.current?.projekt;
    return hier ?? (projekt ? (await dateienHolen(projekt, [bildId]).catch(() => undefined))?.get(bildId) : undefined);
  };

  /** Die Sicherung des Buches löschen; scheitert das, bleibt nur ein verwaister Ordner. */
  const sicherungLoeschen = (projekt: string | undefined) => {
    sicherung.current?.beenden();
    sicherung.current = null;
    setSicherungsStand(null);
    if (projekt) void buchLoeschen(projekt).catch(() => undefined);
  };

  // Nicht aus Versehen weg, solange etwas verloren gehen könnte.
  useEffect(() => {
    if (inArbeit === 0 && !lauf) return;
    const warnen = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warnen);
    return () => window.removeEventListener("beforeunload", warnen);
  }, [inArbeit, lauf]);

  const uebernimmt = uebernahme?.zustand === "laeuft" || uebernahme?.zustand === "prueft";
  useWachBleiben(!!lauf || uebernimmt);

  // Den Text liest der Server; hier nur die Seiten, aus denen sich Titel
  // und Autor ergeben.
  const tausch = sitzung?.weiche?.art === "ersetzen" ? sitzung.weiche : null;
  const ocr = useTexterkennung(
    sitzung,
    (schrift) => aendern((s) => ({ ...s, schrift })),
    (id, grad) => kopfstand(id, grad),
    // Am Handy geht die Übernahme vor: Beides zugleich wäre zu viel für den Speicher.
    istHandy && (vollbild || uebernimmt),
    // Neue Seiten liest der Server beim Einsetzen.
    tausch ? 0 : MASS_SEITEN,
    seiteLaden,
  );
  const vorschlag = useTitelVorschlag(sitzung, ocr.stand);

  // Sind alle neuen Seiten da, die Kamera am Handy schliessen: Darunter
  // wartet nur noch „Seiten ersetzen“.
  const tauschZahl = sitzung ? seitenInReihenfolge(sitzung).length : 0;
  useEffect(() => {
    if (tausch && istHandy && tauschZahl === tausch.seiten.length) setVollbild(false);
  }, [tauschZahl]); // eslint-disable-line react-hooks/exhaustive-deps

  const zuschnittSetzen = useCallback((z: Zuschnitt) => {
    aendern((s) => ({ ...s, zuschnitt: z }));
    try { localStorage.setItem(ZUSCHNITT_MERKER, JSON.stringify(z)); } catch { /* ohne Merker */ }
  }, [aendern]);

  const bilderMerken = async (paare: [string, Blob][]) => {
    const klein = await Promise.all(paare.map(async ([id, b]) => [id, await vorschauBild(b)] as const));
    setBilder((alt) => {
      const neu = new Map(alt);
      for (const [id, b] of klein) neu.set(id, URL.createObjectURL(b));
      return neu;
    });
  };

  const bilderInArbeit = useRef(new Set<string>());
  const bilderNachladen = (ids: string[]) => {
    const neu = ids.filter((id) => !bilderInArbeit.current.has(id));
    if (!neu.length) return;
    for (const id of neu) bilderInArbeit.current.add(id);
    void (async () => {
      const fehlen: string[] = [];
      try {
        for (const id of neu) {
          const b = await dateiLaden(id);
          if (b) await bilderMerken([[id, b]]);
          else fehlen.push(id);
        }
        const projekt = sitzungRef.current?.projekt;
        if (fehlen.length && projekt) {
          const geholt = await dateienHolen(projekt, fehlen).catch(() => new Map<string, Blob>());
          if (geholt.size) await bilderMerken([...geholt]);
        }
      } finally {
        for (const id of neu) bilderInArbeit.current.delete(id);
      }
    })();
  };

  const bilderVergessen = (ids: string[]) =>
    setBilder((alt) => {
      const neu = new Map(alt);
      for (const id of ids) {
        const u = neu.get(id);
        if (u) URL.revokeObjectURL(u);
        neu.delete(id);
      }
      return neu;
    });

  /** Aus einem Bild die Seiten machen. Der Reihe nach, damit die Reihenfolge stimmt. */
  const seitenMachen = async (roh: Blob, zuschnitt: Zuschnitt) => {
    const { seiten: fertige, hinweis } = await seitenAusAufnahme(roh, zuschnitt);
    if (hinweis && !glaettHinweis.current) {
      glaettHinweis.current = true;
      setFehler(hinweis);
    }
    const seiten = [];
    const paare: [string, Blob][] = [];
    for (const f of fertige) {
      const bildId = neueKennung();
      await dateiSpeichern(bildId, f.bild);
      paare.push([bildId, f.bild]);
      seiten.push({ id: neueKennung(), bildId, breite: f.breite, hoehe: f.hoehe, befund: f.befund });
    }
    void bilderMerken(paare);
    return seiten;
  };

  /**
   * Die Kamera stand wohl auch für die nächsten Seiten so wie bei dieser
   * Aufnahme: Der Zuschnitt dreht mit – aber nur, wenn ihn inzwischen
   * nichts anderes gedreht hat, sonst drehte er doppelt.
   */
  const kameraMitdrehen = (bisher: Zuschnitt, grad: 90 | 180 | 270) => {
    const s = sitzungRef.current;
    if (!s || s.zuschnitt.drehung !== bisher.drehung) return;
    zuschnittSetzen({ ...zuschnittDrehen(s.zuschnitt, grad), drehungVersatz: ((s.zuschnitt.drehungVersatz ?? 0) + grad) % 360 });
    toast({
      title: grad === 180 ? "Die Seiten standen auf dem Kopf" : "Die Seiten lagen quer",
      description: "Gedreht – auch für die nächsten Aufnahmen. Mit „Drehen“ lässt es sich ändern.",
    });
  };

  /** Bestätigt die Texterkennung den Kopfstand? Gelesen wird die Seite mit den deutlichsten Zeilen. */
  const kopfstandGelesen = async (seiten: Aufnahme["seiten"]) => {
    const messbar = seiten.filter((x) => x.befund?.aufrecht !== undefined);
    const seite = messbar.sort((a, b) => a.befund!.aufrecht! - b.befund!.aufrecht!)[0];
    const bild = seite && (await dateiLaden(seite.bildId));
    if (!bild) return false;
    const s = sitzungRef.current;
    const schrift = s?.schriftWahl && s.schriftWahl !== "auto" ? s.schriftWahl : s?.schrift;
    return kopfstandBestaetigen(bild, schrift ?? schaerfeSchrift.current).catch(() => false);
  };

  /** Dateien einer Aufnahme löschen, deren Buch inzwischen verworfen ist. */
  const nichtMehrGebraucht = async (rohId: string, seiten: Aufnahme["seiten"]) => {
    await dateiLoeschen(rohId);
    for (const x of seiten) await dateiLoeschen(x.bildId);
    bilderVergessen(seiten.map((x) => x.bildId));
  };

  /**
   * Seiten einer frischen Aufnahme, die auf dem Kopf steht, gleich gedreht
   * neu machen. Bei einer Doppelseite stimmt damit auch die Reihenfolge der
   * beiden Hälften wieder.
   *
   * @param ausKamera Dann drehen auch die nächsten Aufnahmen mit; ein
   *                  übernommenes Bild sagt nichts über die Lage der Kamera.
   */
  const aufrechtMachen = async (roh: Blob, zuschnitt: Zuschnitt, seiten: Aufnahme["seiten"], ausKamera: boolean) => {
    if (!stehtAufDemKopf(seiten.map((x) => x.befund)) || !(await kopfstandGelesen(seiten))) return { zuschnitt, seiten, ausgerichtet: false };
    const gedreht = zuschnittDrehen(zuschnitt, 180);
    const neu = await seitenMachen(roh, gedreht);
    for (const x of seiten) await dateiLoeschen(x.bildId);
    bilderVergessen(seiten.map((x) => x.bildId));
    // Eine Seite, deren Zeilen die Aufbereitung quer vorfand, sagt nichts über die Kamera.
    if (ausKamera && !seiten.some((x) => x.befund?.quer)) kameraMitdrehen(zuschnitt, 180);
    return { zuschnitt: gedreht, seiten: neu, ausgerichtet: true };
  };

  /**
   * Eine Aufnahme anfügen (`einreihen`), sobald die vorherigen fertig sind.
   *
   * @param aus.vorher Den Zuschnitt erst in der Reihe bestimmen (Rand eines übernommenen Fotos).
   * @param aus.datei  Die übernommene Bilddatei; ohne sie kommt das Bild aus der Kamera.
   * @param aus.melden Unscharfe Seiten gleich anzeigen.
   * @returns Die Kennung der Aufnahme oder `null`, wenn das Buch inzwischen verworfen ist.
   * @throws Wenn sich das Bild nicht verarbeiten lässt.
   */
  const aufnahmeAnfuegen = (roh: Blob, zuschnittFest: Zuschnitt, aus: { vorher?: (z: Zuschnitt) => Promise<Zuschnitt>; datei?: File; melden?: boolean } = {}): Promise<string | null> => {
    const { vorher, datei, melden = true } = aus;
    setInArbeit((n) => n + 1);
    const runde = buchRunde.current;
    const ergebnis = kette.current.then(async () => {
      try {
        if (runde !== buchRunde.current) return null;
        const zuschnitt = vorher ? await vorher(zuschnittFest) : zuschnittFest;
        const rohId = neueKennung();
        await dateiSpeichern(rohId, roh);
        let fertig;
        try {
          fertig = await aufrechtMachen(roh, zuschnitt, await seitenMachen(roh, zuschnitt), !datei);
        } catch (err) {
          await dateiLoeschen(rohId);
          throw err;
        }
        const { seiten } = fertig;
        if (runde !== buchRunde.current) {
          await nichtMehrGebraucht(rohId, seiten);
          return null;
        }
        const id = neueKennung();
        const aufnahme: Aufnahme = {
          id, rohId, zuschnitt: fertig.zuschnitt, seiten, stand: VERARBEITUNG_STAND,
          ...(fertig.ausgerichtet ? { ausgerichtet: true } : {}),
          ...(datei ? { dateien: [dateiKennung(datei)] } : {}),
        };
        aendern((s) => ({ ...s, aufnahmen: einreihen(s.aufnahmen, aufnahme) }));
        // Textseiten prüft gleich die Texterkennung (schaerfePruefen); das Bild
        // allein entscheidet nur bei Bildseiten.
        if (melden && seiten.some((x) => x.befund?.bildseite && seitePruefen(x.befund).gruende.includes("unscharf"))) {
          setWarnung({ aufnahmeId: id, text: seiten.length > 1 ? "Letzte Aufnahme unscharf" : "Letzte Seite unscharf" });
        }
        schaerfePruefen(id, seiten, melden);
        return id;
      } finally {
        setInArbeit((n) => n - 1);
      }
    });
    kette.current = ergebnis.then(() => undefined, () => undefined);
    return ergebnis;
  };

  const aufnahmeHinzufuegen = (...aufnahme: Parameters<typeof aufnahmeAnfuegen>) => {
    void aufnahmeAnfuegen(...aufnahme).catch((err) => setFehler(`Eine Aufnahme liess sich nicht verarbeiten: ${err instanceof Error ? err.message : String(err)}`));
  };

  /**
   * Gleich nach der Aufnahme lesen, ob ihre Textseiten scharf sind
   * (`schaerfeLesen`) – die Bildmessung allein übersah zu viele verwackelte
   * Seiten. Unscharf: in der Kamera anbieten, die Aufnahme zu ersetzen.
   *
   * @param seiten Die eben gemachten Seiten. Sie kommen mit, weil die
   *               Sitzung sie erst nach dem nächsten Zeichnen kennt.
   * @param melden Unscharfe Seiten gleich anzeigen (nicht beim Nachholen).
   * @param aufrichten Quer gedruckte Seiten drehen. Nicht, wenn jemand die
   *                   Lage gerade selbst bestimmt hat.
   */
  const schaerfePruefen = (aufnahmeId: string, seiten: Aufnahme["seiten"], melden = true, aufrichten = true) => {
    schaerfeKette.current = schaerfeKette.current.then(async () => {
      const s = sitzungRef.current;
      if (!s) return;
      const buchSchrift = s.schriftWahl && s.schriftWahl !== "auto" ? s.schriftWahl : s.schrift;
      // Je Bild: Ist die Seite inzwischen neu gemacht, gilt der Wert nicht für sie.
      const werte = new Map<string, number | null>();
      const querGedruckt: { seite: Aufnahme["seiten"][number]; grad: number }[] = [];
      for (const seite of seiten) {
        if (!seite.befund || !seitePruefen(seite.befund).textseite) continue;
        const bild = await seiteLaden(seite.bildId);
        if (!bild) continue;
        let { wert, drehen } = await schaerfeLesen(bild, buchSchrift ?? schaerfeSchrift.current, seite.befund);
        // Noch keine Schrift fürs Buch: Eine Seite, die in Antiqua schlecht
        // liest, ist vielleicht Fraktur.
        if (!buchSchrift && wert !== null && wert < LESBAR_GRENZE) {
          const andere = schaerfeSchrift.current === "antiqua" ? "fraktur" : "antiqua";
          const zweit = await schaerfeLesen(bild, andere, seite.befund);
          if (zweit.wert !== null && zweit.wert > wert) { ({ wert, drehen } = zweit); schaerfeSchrift.current = andere; }
        }
        werte.set(seite.bildId, wert);
        if (drehen && aufrichten) querGedruckt.push({ seite, grad: drehen });
      }
      if (!werte.size) return;
      aendern((x) => ({
        ...x,
        aufnahmen: x.aufnahmen.map((y) => y.id !== aufnahmeId ? y : {
          ...y,
          seiten: y.seiten.map((z) => z.befund && werte.has(z.bildId) ? { ...z, befund: { ...z.befund, lesbarkeit: werte.get(z.bildId)! } } : z),
        }),
      }));
      for (const { seite, grad } of querGedruckt) querSeiteDrehen(aufnahmeId, seite, grad);
      if (melden && [...werte.values()].some((w) => w !== null && w < LESBAR_GRENZE)) {
        const jetzt = sitzungRef.current?.aufnahmen ?? [];
        const letzte = jetzt[jetzt.length - 1]?.id === aufnahmeId;
        const text = letzte
          ? (seiten.length > 1 ? "Letzte Aufnahme unscharf" : "Letzte Seite unscharf")
          : `${seitenBezeichnung(jetzt, { aufnahmeId })} unscharf`;
        setWarnung({ aufnahmeId, text });
      }
    }).catch(() => undefined);
  };

  /** Eine neue Aufnahme an die Stelle einer alten (oder einer ihrer Seiten) setzen. */
  const aufnahmeErsetzen = (roh: Blob, zuschnittFest: Zuschnitt, ziel: ErsetzenZiel, vorher?: (z: Zuschnitt) => Promise<Zuschnitt>, datei?: File) => {
    setInArbeit((n) => n + 1);
    const runde = buchRunde.current;
    kette.current = kette.current.then(async () => {
      try {
        if (runde !== buchRunde.current) return;
        const zuschnitt = vorher ? await vorher(zuschnittFest) : zuschnittFest;
        const rohId = neueKennung();
        await dateiSpeichern(rohId, roh);
        const fertig = await aufrechtMachen(roh, zuschnitt, await seitenMachen(roh, zuschnitt), !datei);
        const neu: Aufnahme = {
          id: neueKennung(), rohId, zuschnitt: fertig.zuschnitt, seiten: fertig.seiten, stand: VERARBEITUNG_STAND,
          ...(fertig.ausgerichtet ? { ausgerichtet: true } : {}),
          ...(datei ? { dateien: [dateiKennung(datei)] } : {}),
        };
        if (runde !== buchRunde.current) return await nichtMehrGebraucht(rohId, fertig.seiten);
        const s = sitzungRef.current;
        const e = s ? ersetzenIn(s.aufnahmen, ziel, neu) : null;
        if (!e) {
          // Inzwischen gelöscht: dann eben hinten anhängen.
          aendern((x) => ({ ...x, aufnahmen: [...x.aufnahmen, neu] }));
          return;
        }
        const weg = e.weg.aufnahme?.id;
        aendern((x) => {
          const danach = ersetzenIn(x.aufnahmen, ziel, neu)?.aufnahmen;
          return danach ? { ...(weg ? aufnahmeStreichen(x, weg) : x), aufnahmen: danach } : x;
        });
        setMarkiert(neu.id);
        schaerfePruefen(neu.id, neu.seiten);
        if (e.weg.aufnahme) await dateiLoeschen(e.weg.aufnahme.rohId);
        for (const w of e.weg.seiten) { await dateiLoeschen(w.bildId); await textLoeschen(w.id); }
        bilderVergessen(e.weg.seiten.map((w) => w.bildId));
      } catch (err) {
        setFehler(`Die neue Aufnahme liess sich nicht verarbeiten: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setInArbeit((n) => n - 1);
      }
    });
  };

  /** Seite(n) neu aufnehmen: Kamera auf, die nächste Aufnahme ersetzt sie. */
  const ersetzenStarten = (aufnahmeId: string, seiteId?: string) => {
    const s = sitzungRef.current;
    const a = s?.aufnahmen.find((x) => x.id === aufnahmeId);
    if (!s || !a) return;
    const ziel = { aufnahmeId, seiteId: a.seiten.length > 1 ? seiteId : undefined };
    setErsetzen({ ...ziel, text: seitenBezeichnung(s.aufnahmen, ziel), doppelVorher: s.zuschnitt.doppelseite });
    // Eine Seite einer Doppelseite nimmt man einzeln auf, eine ganze Aufnahme so wie zuvor.
    zuschnittSetzen({ ...s.zuschnitt, doppelseite: !ziel.seiteId && a.seiten.length > 1 });
    if (istHandy) setVollbild(true);
    else window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const ersetzenBeenden = () => {
    const e = ersetzenRef.current;
    const z = sitzungRef.current?.zuschnitt;
    setErsetzen(null);
    if (e && z && z.doppelseite !== e.doppelVorher) zuschnittSetzen({ ...z, doppelseite: e.doppelVorher });
  };

  const vonKamera = useCallback((roh: Blob, z: Zuschnitt) => {
    setWarnung(null);
    const e = ersetzenRef.current;
    if (e) {
      aufnahmeErsetzen(roh, z, e);
      ersetzenBeenden();
      // Zurück zur Liste, damit man die neue Seite gleich sieht.
      if (istHandy) setTimeout(() => setVollbild(false), 700);
      return;
    }
    aufnahmeHinzufuegen(roh, z);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Die Warnung verschwindet nach einer Weile von selbst.
  useEffect(() => {
    if (!warnung) return;
    const t = setTimeout(() => setWarnung(null), 12000);
    return () => clearTimeout(t);
  }, [warnung]);

  // Die ersetzte Aufnahme ins Bild rollen und kurz hervorheben.
  useEffect(() => {
    if (!markiert || vollbild) return;
    const t = setTimeout(() => document.getElementById(`aufnahme-${markiert}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
    const aus = setTimeout(() => setMarkiert(null), 4000);
    return () => { clearTimeout(t); clearTimeout(aus); };
  }, [markiert, vollbild]);

  /**
   * Zuschnitt für ein Bild von aussen: ein Foto aus der Kamera-App oder eine
   * Seite aus der Software eines Buchscanners. Nur Fotos werden
   * zugeschnitten und, wie eingestellt, geglättet; Scanner-Seiten sind das schon.
   */
  const zuschnittVonAussen = (d: File, foto: boolean) => {
    const z = sitzungRef.current?.zuschnitt ?? STANDARD_ZUSCHNITT;
    const zuschnitt: Zuschnitt = { ...z, drehung: 0, viereck: GANZES_BILD, glaetten: foto && z.glaetten };
    // Bei Fotos das Buch im Bild suchen und zuschneiden; findet sich nichts
    // Sicheres (etwa ein schon zugeschnittenes Bild), bleibt es ganz.
    const vorher = foto ? async (x: Zuschnitt) => ({ ...x, ...(await buchImFoto(d, x.doppelseite)) }) : undefined;
    return { zuschnitt, vorher };
  };

  const bildVonAussen = (d: File, foto: boolean) => {
    const { zuschnitt, vorher } = zuschnittVonAussen(d, foto);
    // Wartet eine Seite auf Ersatz, nimmt das erste Bild ihren Platz ein.
    const e = ersetzenRef.current;
    if (e) {
      aufnahmeErsetzen(d, zuschnitt, e, vorher, d);
      ersetzenBeenden();
      return;
    }
    aufnahmeHinzufuegen(d, zuschnitt, { vorher, datei: d });
  };

  /** Ein einzelnes Bild kommt gleich dazu; bei mehreren fragt die Seite erst, was darauf ist. */
  const bilderUebernehmen = (dateien: FileList | null) => {
    if (!dateien?.length) return;
    if (dateien.length === 1) return bildVonAussen(dateien[0], true);
    setUebernahme(null);
    setAuswahl(bilderAuswaehlen([...dateien], sitzungRef.current?.aufnahmen ?? []));
  };

  /**
   * Ein ganzes Buch aus Bildern aufnehmen, eines nach dem anderen. Gemeldet
   * wird erst am Ende, was unscharf ist oder nicht zu lesen war.
   */
  const uebernahmeStarten = async (doppelseite: boolean) => {
    if (!auswahl) return;
    const { neu, schonDa } = auswahl;
    setAuswahl(null);
    uebernahmeAnhalten.current = false;
    const runde = buchRunde.current;
    let stand: Uebernahme = { zustand: "laeuft", gesamt: neu.length, erledigt: 0, schonDa, misslungen: [], aufnahmen: [], beginn: Date.now() };
    const melden = (x: Partial<Uebernahme>) => { stand = { ...stand, ...x }; setUebernahme(stand); };
    melden({});
    // Zählt auch zwischen zwei Bildern als Arbeit, sonst wäre „Fertig“ kurz antippbar.
    setInArbeit((n) => n + 1);
    try {
      let inFolge = 0;
      // Die Schärfeprüfung ist langsamer als die Bildverarbeitung. Sie darf nur
      // wenige Bilder zurückliegen, sonst stünde die Restzeit am Ende still.
      const pruefungen: Promise<void>[] = [];
      for (const d of neu) {
        if (runde !== buchRunde.current) return setUebernahme(null);
        if (uebernahmeAnhalten.current || inFolge >= MAX_FEHLER_IN_FOLGE) break;
        const { zuschnitt, vorher } = zuschnittVonAussen(d, true);
        try {
          const id = await aufnahmeAnfuegen(d, { ...zuschnitt, doppelseite }, { vorher, datei: d, melden: false });
          if (!id) return setUebernahme(null);
          inFolge = 0;
          pruefungen.push(schaerfeKette.current);
          if (pruefungen.length > PRUEFUNG_RUECKSTAND) await pruefungen.shift();
          melden({ erledigt: stand.erledigt + 1, aufnahmen: [...stand.aufnahmen, id] });
        } catch (err) {
          if (err instanceof DOMException && err.name === "QuotaExceededError") {
            setFehler("Der Speicher dieses Geräts ist voll. Gib erst das bisherige Buch ab oder mach am Rechner weiter.");
            break;
          }
          inFolge++;
          melden({ erledigt: stand.erledigt + 1, misslungen: [...stand.misslungen, d.name] });
        }
      }
      const alle = stand.erledigt === stand.gesamt;
      melden({ zustand: "prueft" });
      await schaerfeKette.current;
      if (runde !== buchRunde.current) return setUebernahme(null);
      melden({ zustand: alle ? "fertig" : "angehalten" });
    } finally {
      setInArbeit((n) => n - 1);
    }
  };

  const aufnahmeEntfernen = async (a: Aufnahme) => {
    await dateiLoeschen(a.rohId);
    for (const s of a.seiten) { await dateiLoeschen(s.bildId); await textLoeschen(s.id); }
    bilderVergessen(a.seiten.map((s) => s.bildId));
  };

  const aufnahmeLoeschen = (id: string) => {
    const a = sitzung?.aufnahmen.find((x) => x.id === id);
    if (!a) return;
    aendern((s) => aufnahmeStreichen(s, id));
    void aufnahmeEntfernen(a);
  };

  const seiteLoeschen = (aufnahmeId: string, seiteId: string) => {
    const a = sitzung?.aufnahmen.find((x) => x.id === aufnahmeId);
    const seite = a?.seiten.find((s) => s.id === seiteId);
    if (!a || !seite) return;
    if (a.seiten.length === 1) return aufnahmeLoeschen(aufnahmeId);
    aendern((s) => ({
      ...s,
      aufnahmen: s.aufnahmen.map((x) => (x.id === aufnahmeId ? { ...x, seiten: x.seiten.filter((y) => y.id !== seiteId) } : x)),
    }));
    void dateiLoeschen(seite.bildId);
    void textLoeschen(seite.id);
    bilderVergessen([seite.bildId]);
  };

  const verschieben = (id: string, richtung: -1 | 1) =>
    aendern((s) => {
      const i = s.aufnahmen.findIndex((a) => a.id === id);
      const j = i + richtung;
      if (i < 0 || j < 0 || j >= s.aufnahmen.length) return s;
      const liste = [...s.aufnahmen];
      [liste[i], liste[j]] = [liste[j], liste[i]];
      return { ...s, aufnahmen: liste };
    });

  const zuschneidenOeffnen = async (id: string) => {
    const a = sitzung?.aufnahmen.find((x) => x.id === id);
    if (!a) return;
    const roh = await rohLaden(a.rohId);
    if (!roh) return setFehler("Das ursprüngliche Bild dieser Aufnahme fehlt im Zwischenspeicher.");
    setZuschneiden({ aufnahmeId: id, roh, zuschnitt: a.zuschnitt });
  };

  /**
   * Eine Aufnahme mit anderem Zuschnitt neu verarbeiten; die alten Seiten gehen.
   *
   * @param kopfPruefen Die Lage ist geschätzt: umdrehen, falls die Seiten auf dem Kopf stehen.
   */
  const aufnahmeNeu = (aufnahmeId: string, zuschnitt: Zuschnitt, extra: Partial<Aufnahme> = {}, kopfPruefen = false) => {
    setInArbeit((n) => n + 1);
    kette.current = kette.current.then(async () => {
      try {
        const alt = sitzungRef.current?.aufnahmen.find((a) => a.id === aufnahmeId);
        if (!alt) return;
        const roh = await rohLaden(alt.rohId);
        if (!roh) throw new Error("Das ursprüngliche Bild fehlt im Zwischenspeicher.");
        const erste = { zuschnitt, seiten: await seitenMachen(roh, zuschnitt) };
        const { zuschnitt: z, seiten } = kopfPruefen ? await aufrechtMachen(roh, zuschnitt, erste.seiten, false) : erste;
        aendern((s) => ({
          ...s,
          aufnahmen: s.aufnahmen.map((a) => (a.id === aufnahmeId ? { ...a, ...extra, zuschnitt: z, seiten, stand: VERARBEITUNG_STAND } : a)),
        }));
        schaerfePruefen(aufnahmeId, seiten);
        for (const s of alt.seiten) { await dateiLoeschen(s.bildId); await textLoeschen(s.id); }
        bilderVergessen(alt.seiten.map((s) => s.bildId));
      } catch (err) {
        setFehler(`Neu verarbeiten ging nicht: ${err instanceof Error ? err.message : String(err)}`);
        // Sonst käme die Aufnahme beim Auffrischen endlos wieder dran. Erst hier: Wird die
        // Seite mittendrin geschlossen, soll es beim nächsten Öffnen noch einmal versucht werden.
        aendern((s) => ({ ...s, aufnahmen: s.aufnahmen.map((a) => (a.id === aufnahmeId ? { ...a, stand: VERARBEITUNG_STAND } : a)) }));
      } finally {
        setInArbeit((n) => n - 1);
      }
    });
  };

  /**
   * Eine Aufnahme mit dem neuesten Stand der Bildverarbeitung neu rechnen.
   * Die Seiten behalten ihre Kennung und ihren gelesenen Text (siehe
   * `seitenAuffrischen`); fehlt das Foto, bleibt alles, wie es ist. War das
   * Buch in einem übernommenen Foto falsch gefunden, werden die Seiten ersetzt.
   */
  const auffrischen = async (aufnahmeId: string) => {
    const alt = sitzungRef.current?.aufnahmen.find((a) => a.id === aufnahmeId);
    if (!alt) return;
    const roh = await rohLaden(alt.rohId).catch(() => undefined);
    if (roh && alt.dateien) {
      const lage = await neuAusschneiden(roh, alt.zuschnitt, !!alt.ausgerichtet);
      if (lage) return aufnahmeNeu(aufnahmeId, { ...alt.zuschnitt, ...lage }, { ausgerichtet: false }, true);
    }
    const neu = roh ? await seitenMachen(roh, alt.zuschnitt).catch(() => []) : [];
    const jetzt = sitzungRef.current?.aufnahmen.find((a) => a.id === aufnahmeId);
    // Unterdessen von Hand geändert (neu zugeschnitten, gedreht, gelöscht): Das gilt.
    const unveraendert = jetzt && jetzt.seiten.map((x) => x.bildId).join() === alt.seiten.map((x) => x.bildId).join();
    // Eine Tabelle, die jemand von Hand aufgestellt hat, stellt die Schärfeprüfung
    // heute vielleicht selbst auf: Dann muss das alte Bild nicht bleiben.
    const stelltSichAuf = new Set<string>();
    if (unveraendert && alt.seiten.length === neu.length) {
      for (const n of seitenAuffrischen(alt.seiten, neu).verworfen) {
        const bild = n.befund && (await seiteLaden(n.bildId).catch(() => undefined));
        if (!bild || !n.befund) continue;
        const { drehen } = await schaerfeLesen(bild, sitzungRef.current?.schrift ?? schaerfeSchrift.current, n.befund).catch(() => ({ drehen: 0 }));
        if (drehen) stelltSichAuf.add(n.bildId);
      }
    }
    const r = unveraendert ? seitenAuffrischen(alt.seiten, neu, stelltSichAuf) : { seiten: jetzt?.seiten ?? [], getauscht: [], verworfen: neu };
    aendern((s) => ({
      ...s,
      aufnahmen: s.aufnahmen.map((a) => (a.id === aufnahmeId ? { ...a, seiten: unveraendert ? r.seiten : a.seiten, stand: VERARBEITUNG_STAND } : a)),
    }));
    if (r.getauscht.length) schaerfePruefen(aufnahmeId, r.getauscht.map((g) => ({ ...g.alt, bildId: g.neu.bildId, befund: g.neu.befund })), false);
    const behalten = r.seiten.filter((x) => alt.seiten.includes(x));
    if (neu.length && behalten.length) schaerfePruefen(aufnahmeId, behalten, false, false);
    for (const { alt: a, neu: n } of r.getauscht) {
      // Der Text gilt weiter, solange die Seite gleich liegt.
      const text = await textLaden(a.id);
      if (liegtQuer(a) !== liegtQuer(n)) await textLoeschen(a.id);
      else if (text && (!text.bildId || text.bildId === a.bildId)) await textSpeichern(a.id, { ...text, bildId: n.bildId });
      await dateiLoeschen(a.bildId);
    }
    for (const v of r.verworfen) await dateiLoeschen(v.bildId);
    bilderVergessen([...r.getauscht.map((g) => g.alt.bildId), ...r.verworfen.map((v) => v.bildId)]);
  };

  // Ältere Aufnahmen nach und nach neu rechnen, eine nach der anderen und
  // nur, wenn sonst nichts zu tun ist: Neue Fotos gehen immer vor.
  const [auffrischRunde, setAuffrischRunde] = useState(0);
  const auffrischenLaeuft = useRef(false);
  const kameraOffen = istHandy && vollbild;
  const veraltet = sitzung?.aufnahmen.filter((a) => (a.stand ?? 0) < VERARBEITUNG_STAND).length ?? 0;
  useEffect(() => {
    if (!sitzung || veraltet === 0 || inArbeit > 0 || lauf || kameraOffen || auffrischenLaeuft.current) return;
    const naechste = sitzung.aufnahmen.find((a) => (a.stand ?? 0) < VERARBEITUNG_STAND);
    if (!naechste) return;
    auffrischenLaeuft.current = true;
    kette.current = kette.current
      .then(() => auffrischen(naechste.id))
      .catch(() => undefined)
      .finally(() => {
        auffrischenLaeuft.current = false;
        setAuffrischRunde((r) => r + 1);
      });
  }, [veraltet, inArbeit, lauf, kameraOffen, auffrischRunde]); // eslint-disable-line react-hooks/exhaustive-deps

  const zuschneidenUebernehmen = (z: Zuschnitt) => {
    const auftrag = zuschneiden;
    setZuschneiden(null);
    if (auftrag) aufnahmeNeu(auftrag.aufnahmeId, z);
  };

  /**
   * Die Texterkennung meldet: Diese Aufnahme steht auf dem Kopf (oder quer).
   * Sie wird gedreht neu verarbeitet – und wenn die Kamera noch so steht wie
   * bei dieser Aufnahme, dreht auch der Zuschnitt für die nächsten Seiten mit.
   * Je Aufnahme nur einmal, auch wenn beide Hälften einer Doppelseite melden.
   */
  const kopfstand = useCallback((aufnahmeId: string, grad: 90 | 180 | 270) => {
    const s = sitzungRef.current;
    const a = s?.aufnahmen.find((x) => x.id === aufnahmeId);
    if (!s || !a || a.ausgerichtet) return;
    aendern((x) => ({ ...x, aufnahmen: x.aufnahmen.map((y) => (y.id === aufnahmeId ? { ...y, ausgerichtet: true } : y)) }));
    aufnahmeNeu(aufnahmeId, zuschnittDrehen(a.zuschnitt, grad), { ausgerichtet: true });
    // Lag nur der Text dieser Seite quer (von der Aufbereitung gedreht), gilt
    // das nicht für die Kamera.
    if (!a.dateien && !a.seiten.some((x) => x.befund?.quer)) kameraMitdrehen(a.zuschnitt, grad);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Eine Aufnahme von Hand umdrehen: Beide Hälften einer Doppelseite drehen und tauschen dabei die Plätze. */
  const aufnahmeUmdrehen = (aufnahmeId: string) => {
    const a = sitzungRef.current?.aufnahmen.find((x) => x.id === aufnahmeId);
    if (a) aufnahmeNeu(aufnahmeId, zuschnittDrehen(a.zuschnitt, 180), { ausgerichtet: true });
  };

  /** Die beiden Seiten einer Doppelseite tauschen, ohne neu zu verarbeiten; der gelesene Text bleibt. */
  const seitenTauschen = (aufnahmeId: string) =>
    aendern((s) => ({
      ...s,
      aufnahmen: s.aufnahmen.map((a) => (a.id === aufnahmeId ? { ...a, seiten: [...a.seiten].reverse() } : a)),
    }));

  const alleDrehen = () => {
    const s = sitzungRef.current;
    if (!s) return;
    for (const a of s.aufnahmen) aufnahmeNeu(a.id, zuschnittDrehen(a.zuschnitt, 180), { ausgerichtet: true });
    zuschnittSetzen({ ...zuschnittDrehen(s.zuschnitt, 180), drehungVersatz: ((s.zuschnitt.drehungVersatz ?? 0) + 180) % 360 });
  };

  /**
   * Eine einzelne Seite um 90° drehen, etwa eine quer stehende Tafel. Der Text
   * wird neu gelesen; die Aufnahme gilt danach als ausgerichtet.
   */
  const seiteDrehen = (aufnahmeId: string, seiteId: string) => {
    setInArbeit((n) => n + 1);
    kette.current = kette.current.then(async () => {
      try {
        const a = sitzungRef.current?.aufnahmen.find((x) => x.id === aufnahmeId);
        const seite = a?.seiten.find((x) => x.id === seiteId);
        if (!a || !seite) return;
        const bild = await seiteLaden(seite.bildId);
        if (!bild) throw new Error("Das Bild der Seite fehlt im Zwischenspeicher.");
        const neu = await jpegDrehen(bild, 90);
        const bildId = neueKennung();
        await dateiSpeichern(bildId, neu);
        void bilderMerken([[bildId, neu]]);
        aendern((s) => ({
          ...s,
          aufnahmen: s.aufnahmen.map((x) => (x.id !== aufnahmeId ? x : {
            ...x,
            ausgerichtet: true,
            seiten: x.seiten.map((y) => (y.id === seiteId ? { ...y, bildId, breite: y.hoehe, hoehe: y.breite } : y)),
          })),
        }));
        await dateiLoeschen(seite.bildId);
        bilderVergessen([seite.bildId]);
        await ocr.seiteNeu(seiteId);
        // Quer gelesen galt sie womöglich als unscharf.
        schaerfePruefen(aufnahmeId, [{ ...seite, bildId, breite: seite.hoehe, hoehe: seite.breite }], false, false);
      } catch (err) {
        setFehler(`Drehen ging nicht: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setInArbeit((n) => n - 1);
      }
    });
  };

  /**
   * Eine quer gedruckte Seite (Tabelle) aufrecht stellen, sobald die
   * Schärfeprüfung sie so erkannt hat. Ist die Seite inzwischen neu gemacht
   * oder von Hand gedreht, geschieht nichts.
   */
  const querSeiteDrehen = (aufnahmeId: string, seite: Aufnahme["seiten"][number], grad: number) => {
    setInArbeit((n) => n + 1);
    kette.current = kette.current.then(async () => {
      try {
        const nochDa = sitzungRef.current?.aufnahmen.find((x) => x.id === aufnahmeId)?.seiten.some((x) => x.bildId === seite.bildId);
        const bild = nochDa ? await seiteLaden(seite.bildId) : undefined;
        if (!bild) return;
        const neu = await jpegDrehen(bild, grad);
        const bildId = neueKennung();
        await dateiSpeichern(bildId, neu);
        void bilderMerken([[bildId, neu]]);
        aendern((s) => ({
          ...s,
          aufnahmen: s.aufnahmen.map((x) => (x.id !== aufnahmeId ? x : {
            ...x,
            seiten: x.seiten.map((y) => (y.bildId !== seite.bildId ? y : {
              ...y, bildId, breite: y.hoehe, hoehe: y.breite, ...(y.befund ? { befund: { ...y.befund, quer: true } } : {}),
            })),
          })),
        }));
        await dateiLoeschen(seite.bildId);
        bilderVergessen([seite.bildId]);
        await ocr.seiteNeu(seite.id);
      } catch {
        // Die Seite bleibt, wie sie ist; von Hand lässt sie sich weiter drehen.
      } finally {
        setInArbeit((n) => n - 1);
      }
    });
  };

  const schriftWaehlen = (wahl: SchriftWahl) => {
    if (!sitzung) return;
    const bisher = sitzung.schriftWahl === "auto" ? sitzung.schrift : sitzung.schriftWahl;
    aendern((s) => ({ ...s, schriftWahl: wahl, schrift: wahl === "auto" ? s.schrift : wahl }));
    if (wahl !== "auto" && wahl !== bisher) void ocr.alleNeu();
  };

  const neuAnfangen = async () => {
    setVerwerfenFragen(false);
    buchRunde.current++;
    sicherungLoeschen(sitzung?.projekt);
    await allesLoeschen();
    bilderVergessen([...bilder.keys()]);
    setAuswahl(null);
    setSitzung(leereSitzung(sitzung?.weiche?.art === "ersetzen" ? gemerkterZuschnitt() : sitzung?.zuschnitt ?? gemerkterZuschnitt()));
    setFehler(null);
  };

  /**
   * Eine leere Sitzung nur für die neuen Seiten. Doppelseiten nur, wenn die
   * Seiten paarweise nebeneinander liegen; gemerkt wird die Einstellung
   * nicht, das nächste Buch soll wie gewohnt starten.
   */
  const tauschBeginnen = (weiche: Extract<Weiche, { art: "ersetzen" }>) => {
    setTauschWartet(null);
    setFertig(null);
    setSitzung((s) => ({
      ...leereSitzung({ ...(s?.zuschnitt ?? gemerkterZuschnitt()), doppelseite: doppelseitenFuer(weiche.seiten) }),
      weiche,
    }));
  };

  const hochladen = async () => {
    const gespeichert = sitzungRef.current;
    const weiche = gespeichert?.weiche;
    if (!gespeichert || !weiche) return;
    // Was der Nutzer nicht eingetragen hat, kommt aus dem Buch; ein beim
    // Start getippter Titel geht dem gelesenen vor.
    const a = gespeichert.angaben ?? {};
    const angaben = {
      ...a,
      ...(!a.titel && !weiche.titel && vorschlag?.titel ? { titel: vorschlag.titel } : {}),
      ...(!a.autor && vorschlag?.autor ? { autor: vorschlag.autor } : {}),
      ...(!a.jahr && vorschlag?.jahr ? { jahr: vorschlag.jahr } : {}),
    };
    if (weiche.art !== "ersetzen" && !angaben.titel && !weiche.titel) {
      setAngabenOffen(true);
      setFehler("Der Titel liess sich nicht aus dem Buch lesen. Trag ihn bitte unter „Angaben fürs PDF“ ein.");
      return;
    }
    const s = { ...gespeichert, angaben };
    aendern((x) => ({ ...x, angaben }));
    setFehler(null);
    if (weiche.art !== "ersetzen") return abgeben(s, weiche);
    setLauf({ schritt: "pdf", anteil: 0 });
    try {
      await abschliessen(s, s.abschluss ?? {}, (schritt, anteil, st) => {
        setLauf({ schritt, anteil });
        aendern((x) => ({ ...x, abschluss: st }));
      });
      setFertig({ name: weiche.titel, eingang: false, ersetzt: seitenText(weiche.seiten) });
      sicherungLoeschen(s.projekt);
      await allesLoeschen();
      bilderVergessen([...bilder.keys()]);
      setUebernahme(null);
      setSitzung(leereSitzung(gemerkterZuschnitt()));
      queryClient.invalidateQueries({ queryKey: quellenSchluessel.alle });
    } catch (err) {
      setFehler(`${err instanceof Error ? err.message : String(err)} – Die Seiten bleiben erhalten; „Hochladen“ versucht es noch einmal.`);
    } finally {
      setLauf(null);
    }
  };

  /**
   * Ein ganzes Buch dem Server übergeben: erst alles in die Sicherung, dann
   * den Auftrag stellen. Das PDF baut der Server aus der Sicherung – ein
   * Handy schafft das PDF eines dicken Buches nicht im Speicher.
   */
  const abgeben = async (s: Sitzung, weiche: Weiche) => {
    setLauf({ schritt: "sichern", anteil: 0 });
    try {
      let projekt = s.projekt;
      if (!projekt) {
        const neu = await buchEintragen(buchTitel(weiche, s.angaben), geraet);
        aendern((x) => ({ ...x, projekt: neu }));
        projekt = neu;
      }
      if (sicherung.current?.projekt !== projekt) {
        sicherung.current?.beenden();
        sicherung.current = new Sicherung(projekt, geraet, setSicherungsStand, standVerbinden(projekt));
      }
      const sich = sicherung.current;
      await sich.geaendert({ ...s, projekt });
      await sich.bisAllesOben();
      setLauf({ schritt: "abgeben", anteil: 1 });
      await buchAbgeben(projekt);
      sich.beenden();
      sicherung.current = null;
      setSicherungsStand(null);
      setFertig({ name: buchTitel(weiche, s.angaben), eingang: weiche.art === "eingang", beimServer: true });
      await allesLoeschen();
      bilderVergessen([...bilder.keys()]);
      setUebernahme(null);
      setSitzung(leereSitzung(s.zuschnitt));
    } catch (err) {
      setFehler(`${err instanceof Error ? err.message : String(err)} – Die Seiten bleiben erhalten; der Knopf versucht es noch einmal.`);
    } finally {
      setLauf(null);
    }
  };

  const alleSeiten = sitzung ? seitenInReihenfolge(sitzung) : [];
  // Seiten, die gleich beim Fotografieren unscharf waren, mit Seitenzahl und Aufnahme.
  const unscharf = sitzung
    ? sitzung.aufnahmen.flatMap((a) => a.seiten.map((x) => ({ aufnahmeId: a.id, bildId: x.bildId, pruefung: pruefungFuer(x.befund) })))
      .map((x, i) => ({ ...x, nummer: i + 1 }))
      .filter((x) => x.pruefung?.art === "pruefen")
    : [];
  const seitenZahl = alleSeiten.length;
  const letzteSeite = alleSeiten.length ? bilder.get(alleSeiten[alleSeiten.length - 1].bildId) : undefined;

  const Zielwahl = NEUE_ANSICHT ? NeueWeicheWahl : WeicheWahl;
  const schriftwahl = sitzung && (
    <label className={kleid("inline-flex items-center gap-2 ml-auto", "schriftwahl")}>
      <span>Schrift und Sprache</span>
      <select
        value={sitzung.schriftWahl}
        onChange={(e) => schriftWaehlen(e.target.value as SchriftWahl)}
        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
      >
        <option value="auto">
          Automatisch{sitzung.schriftWahl === "auto" && sitzung.schrift ? ` (${SCHRIFT_NAME[sitzung.schrift]})` : ""}
        </option>
        {(Object.keys(SCHRIFT_NAME) as Schrift[]).map((s) => <option key={s} value={s}>{SCHRIFT_NAME[s]}</option>)}
      </select>
    </label>
  );

  return (
    <div className={`${SEITE} ${kleid("", "scannen")}`}>
      <Seitenkopf krumen={[{ label: "Quellensammlung", to: "/intern/quellen" }]} titel="Buch scannen" />

      {fertig && (
        <div className={kleid("mb-6 p-4 rounded-lg border border-green-600/40 bg-green-600/5 flex items-start gap-3", "scanmeldung gut")}>
          <CheckCircle2 className="text-green-600 shrink-0 mt-0.5" size={20} />
          <div className="text-sm space-y-1 flex-1">
            <p className="font-medium">
              {fertig.ersetzt
                ? `Die Fotos für ${fertig.ersetzt} aus „${fertig.name}“ sind hochgeladen.`
                : fertig.beimServer ? `„${fertig.name}“ ist beim Server.` : `„${fertig.name}“ ist hochgeladen.`}
            </p>
            <p className="text-muted-foreground">
              {fertig.ersetzt
                ? "Der Server setzt sie meist in der nächsten halben Stunde ins PDF ein und liest ihren Text. Die alte Fassung bleibt in SharePoint erhalten."
                : fertig.eingang
                  ? "Er baut daraus das PDF und legt es in den Posteingang, meist in der nächsten Stunde. Zuordnen unter Verwaltung → Mitgliederbereich → Eingangskorb."
                  : "Er baut daraus das PDF, trägt die Quelle in die Quellensammlung ein und liest den Text, meist in der nächsten Stunde. Dabei prüft er jede Seite; was neu fotografiert werden sollte, steht dann an der Quelle."}
            </p>
            <div className="flex gap-3 pt-1">
              <Link to="/intern/quellen" className="text-primary hover:underline">Zur Quellensammlung</Link>
              {!fertig.ersetzt && (
                <button type="button" onClick={() => setFertig(null)} className="text-primary hover:underline">Nächstes Buch</button>
              )}
            </div>
          </div>
        </div>
      )}

      {fehler && (
        <div role="alert" className={kleid("mb-6 p-3 rounded-lg border border-destructive/40 bg-destructive/5 text-sm text-destructive flex justify-between gap-3", "scanmeldung schlecht")}>
          <span>{fehler}</span>
          <button type="button" onClick={() => setFehler(null)} className="shrink-0 underline">Ausblenden</button>
        </div>
      )}

      {!tauschWartet && !tausch && (
        <BuchFortsetzen buecher={buecher} onFortsetzen={(id) => void buchFortsetzen(id)} onNochmal={(id) => void nochmalAbgeben(id)} laedt={buchLaedt} />
      )}

      {sicherungsStand?.weg && (
        <div className={kleid("mb-6 p-3 rounded-lg border border-primary/40 bg-primary/5 text-sm flex flex-wrap items-center gap-3", "scanmeldung")}>
          <span className="flex-1">Dieses Buch ist schon fertig, oder du hast es auf einem anderen Gerät verworfen. Hier liegen seine Seiten noch.</span>
          <button type="button" onClick={() => void neuAnfangen()} className={kleid("px-3 py-1.5 rounded-md bg-primary text-primary-foreground", "")}>
            Hier entfernen
          </button>
          <button type="button" onClick={neuSichern} className={kleid("underline text-muted-foreground", "")}>Behalten und weitermachen</button>
        </div>
      )}

      {ablageLaedt || !sitzung ? (
        <p className="text-sm text-muted-foreground"><Loader2 className="inline animate-spin mr-2" size={14} />Wird geladen …</p>
      ) : fileStorage !== "sharepoint" ? (
        <p className="text-sm text-muted-foreground">
          Scannen braucht die Dateiablage in SharePoint – Scans ganzer Bücher sind zu gross für den Speicher von Supabase.
          Einrichten unter Verwaltung → Allgemeine Einstellungen → Erscheinungsbild → Dateiablage.
        </p>
      ) : tauschWartet ? (
        <div className={kleid("p-4 rounded-lg border bg-card space-y-3 text-sm", "scankarte space-y-3")}>
          <p>
            Hier liegen noch {seitenZahl} {seitenZahl === 1 ? "Seite" : "Seiten"} {sitzung.weiche ? zielText(sitzung.weiche) : ""}, die nicht hochgeladen {seitenZahl === 1 ? "ist" : "sind"}.
            Was soll zuerst?
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setTauschWartet(null)} className={kleid("px-3 py-2 rounded-md bg-primary text-primary-foreground", "knopf")}>
              Erst diese Seiten fertig machen
            </button>
            <button
              type="button"
              onClick={() => { const w = tauschWartet; void neuAnfangen().then(() => tauschBeginnen(w)); }}
              className={kleid("px-3 py-2 rounded-md border hover:bg-muted", "knopf hell")}
            >
              Verwerfen und {seitenText(tauschWartet.seiten)} neu fotografieren
            </button>
          </div>
        </div>
      ) : !sitzung.weiche || weicheZeigen ? (
        <Zielwahl
          vorgabe={sitzung.weiche}
          epochVorgabe={params.get("epoche") ?? ""}
          ordnerVorgabe={params.get("ordner")}
          onWahl={(weiche) => {
            // Nach einem halben Hochladen gehört die Datei schon irgendwohin –
            // dann gilt der neue Weg nur, wenn noch nichts oben ist.
            aendern((s) => ({ ...s, weiche, abschluss: s.abschluss?.driveItemId ? s.abschluss : undefined }));
            setWeicheZeigen(false);
          }}
        />
      ) : (
        <div className="space-y-6">
          {tausch && (
            <div className={kleid("p-4 rounded-lg border border-primary bg-primary/10 space-y-1", "scankarte jetzt")}>
              <p className="text-base font-medium">
                {seitenZahl < tausch.seiten.length
                  ? `Fotografiere jetzt ${seitenText([tausch.seiten[seitenZahl]])} aus „${tausch.titel}“.`
                  : `Alle neuen Seiten für „${tausch.titel}“ sind da.`}
              </p>
              <p className="text-sm text-muted-foreground">
                {seitenZahl < tausch.seiten.length
                  ? `${seitenText(tausch.seiten)} werden ersetzt, in dieser Reihenfolge – ${seitenZahl} von ${tausch.seiten.length} fotografiert.`
                  : "Unten auf „Seiten ersetzen“ tippen."}
              </p>
            </div>
          )}
          <div className={kleid("flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border bg-card text-sm", "scanstand")}>
            <span>
              {NEUE_ANSICHT && seitenZahl === 0 ? "Noch keine Seiten" : <>{seitenZahl} {seitenZahl === 1 ? "Seite" : "Seiten"} {zielText(sitzung.weiche)}</>}
              {veraltet > 0 && (
                <span className="block text-xs text-muted-foreground">
                  Vorschauen werden verbessert … ({veraltet} {veraltet === 1 ? "Aufnahme" : "Aufnahmen"} offen)
                </span>
              )}
              {sicherungsStand && !tausch && (
                <span className="block text-xs text-muted-foreground">
                  {sicherungsStand.fehler
                    ? "Sicherung in SharePoint wartet auf Netz."
                    : sicherungsStand.weg
                      ? "Nicht mehr in SharePoint gesichert."
                    : sicherungsStand.offen > 0
                      ? `Wird in SharePoint gesichert … (${sicherungsStand.offen} offen)`
                      : "In SharePoint gesichert. Du kannst auch auf einem anderen Gerät weitermachen."}
                </span>
              )}
            </span>
            <span className="flex gap-3">
              {!tausch && (
                <button type="button" onClick={() => setWeicheZeigen(true)} className="inline-flex items-center gap-1 text-primary hover:underline">
                  <Pencil size={14} /> Ziel ändern
                </button>
              )}
              <button
                type="button"
                aria-expanded={sitzung.aufnahmen.length > 0 ? verwerfenFragen : undefined}
                onClick={() => {
                  if (sitzung.aufnahmen.length > 0) setVerwerfenFragen(!verwerfenFragen);
                  else void neuAnfangen();
                }}
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
              >
                <RotateCcw size={14} /> Neu anfangen
              </button>
            </span>
            {verwerfenFragen && (
              <Rueckfrage
                className="basis-full border-t pt-3"
                frage={`Alle ${seitenZahl} ${seitenZahl === 1 ? "Seite" : "Seiten"} dieses Buches verwerfen?`}
                bestaetigen="Ja, verwerfen"
                onBestaetigen={() => void neuAnfangen()}
                onAbbrechen={() => setVerwerfenFragen(false)}
              />
            )}
          </div>

          {istHandy && !vollbild && ersetzen && (
            <div className={kleid("flex flex-wrap items-center gap-2 rounded-md border border-primary bg-primary/10 px-3 py-2 text-sm", "scanmeldung")}>
              {!NEUE_ANSICHT && <Camera size={16} className="text-primary" />} <span className="font-medium">Nächste Aufnahme ersetzt {ersetzen.text}</span>
              <button type="button" onClick={ersetzenBeenden} className="ml-auto text-muted-foreground hover:text-foreground underline">Abbrechen</button>
            </div>
          )}
          {istHandy && !vollbild ? (
            <button
              type="button"
              onClick={() => setVollbild(true)}
              className={kleid("w-full inline-flex items-center justify-center gap-2 px-4 py-4 rounded-lg bg-primary text-primary-foreground text-base font-medium", "knopf breit")}
            >
              <Camera size={20} /> Kamera öffnen
            </button>
          ) : (
          <KameraAufnahme
            zuschnitt={sitzung.zuschnitt}
            onZuschnitt={zuschnittSetzen}
            onAufnahme={vonKamera}
            seitenZahl={seitenZahl}
            letzteSeite={letzteSeite}
            auftrag={ersetzen
              ? { text: `Nächste Aufnahme ersetzt ${ersetzen.text}`, onAbbrechen: ersetzenBeenden }
              : tausch && seitenZahl < tausch.seiten.length
                ? { text: `Jetzt ${seitenText([tausch.seiten[seitenZahl]])} fotografieren (${seitenZahl + 1} von ${tausch.seiten.length})` }
                : undefined}
            warnung={warnung && !ersetzen ? {
              text: warnung.text,
              onErsetzen: () => { const w = warnung; setWarnung(null); ersetzenStarten(w.aufnahmeId); },
              onSchliessen: () => setWarnung(null),
            } : undefined}
            meldung={fehler
              ? { text: fehler, onSchliessen: () => setFehler(null) }
              : sicherungsStand?.weg
                ? { text: "Dieses Buch ist schon abgeschlossen. Schliesse die Kamera, dann siehst du mehr." }
                : undefined}
            vollbild={vollbild}
            onVollbild={setVollbild}
            handy={istHandy}
          />
          )}

          <div className={kleid("flex flex-wrap items-center gap-2 text-sm", "scanwege")}>
            <BilderWaehlen onBilder={bilderUebernehmen} disabled={uebernimmt} />
            <label className={kleid("inline-flex items-center gap-2 px-3 py-2 rounded-md border hover:bg-muted cursor-pointer sm:hidden focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2", "knopf hell nurhandy")}>
              <Smartphone size={16} /> Foto mit der Kamera-App
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { bilderUebernehmen(e.target.files); e.target.value = ""; }} />
            </label>
            {(!NEUE_ANSICHT || tausch) && schriftwahl}
            {NEUE_ANSICHT && <OrdnerBeobachten onBild={(d) => bildVonAussen(d, false)} />}
          </div>
          <p className={kleid("text-xs text-muted-foreground -mt-4", "scanhinweis")}>
            „Bilder übernehmen“ nimmt ein ganzes Buch auf, etwa Fotos aus der Kamera-App oder Seiten aus der Software eines Buchscanners.
          </p>

          <BilderUebernahme
            auswahl={auswahl}
            onStarten={(doppelseite) => void uebernahmeStarten(doppelseite)}
            onAbbrechen={() => setAuswahl(null)}
            uebernahme={uebernahme}
            onAnhalten={() => { uebernahmeAnhalten.current = true; }}
            onSchliessen={() => setUebernahme(null)}
            unscharf={unscharf.filter((x) => uebernahme?.aufnahmen.includes(x.aufnahmeId))}
            bilder={bilder}
            onBilderNoetig={bilderNachladen}
            onZeigen={setMarkiert}
          />

          {!NEUE_ANSICHT && <OrdnerBeobachten onBild={(d) => bildVonAussen(d, false)} />}

          {inArbeit > 0 && !uebernimmt && (
            <p className="text-sm text-muted-foreground"><Loader2 className="inline animate-spin mr-2" size={14} />{inArbeit} {inArbeit === 1 ? "Aufnahme wird" : "Aufnahmen werden"} verarbeitet …</p>
          )}

          {sitzung.aufnahmen.length > 1 && (
            <div className="flex justify-end -mb-3">
              <button
                type="button"
                onClick={alleDrehen}
                disabled={inArbeit > 0}
                className={kleid("inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md border hover:bg-muted disabled:opacity-50", "textknopf")}
              >
                <RotateCw size={14} /> Alle Seiten um 180° drehen
              </button>
            </div>
          )}

          {sitzung.aufnahmen.length > 0 && (
            <Seitenliste
              aufnahmen={sitzung.aufnahmen}
              bilder={bilder}
              ocr={ocr.stand}
              onVerschieben={verschieben}
              onAufnahmeLoeschen={aufnahmeLoeschen}
              onSeiteLoeschen={seiteLoeschen}
              onZuschneiden={(id) => void zuschneidenOeffnen(id)}
              onSeiteDrehen={seiteDrehen}
              onUmdrehen={aufnahmeUmdrehen}
              onTauschen={seitenTauschen}
              onNeuLesen={(id) => void ocr.seiteNeu(id)}
              onErsetzen={ersetzenStarten}
              ersetztWird={ersetzen?.aufnahmeId}
              ersetztSeite={ersetzen?.seiteId}
              markiert={markiert}
              onBilderNoetig={bilderNachladen}
            />
          )}

          {seitenZahl > 0 && (
            <div className={kleid("p-4 rounded-lg border bg-card space-y-3", "scanschluss")}>
              {lauf ? (
                <div className="space-y-2">
                  <p className="text-sm">
                    <Loader2 className="inline animate-spin mr-2" size={14} />{SCHRITT_TEXT[lauf.schritt]} …
                    {lauf.schritt === "sichern" && sicherungsStand && (
                      sicherungsStand.fehler ? " (wartet auf Netz)" : sicherungsStand.offen > 0 ? ` (${sicherungsStand.offen} offen)` : ""
                    )}
                  </p>
                  {lauf.schritt !== "sichern" && <Progress value={Math.round(lauf.anteil * 100)} className="h-1.5" />}
                </div>
              ) : (
                <>
                  {unscharf.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-sm">
                        <span className="font-medium text-amber-700 dark:text-amber-400">
                          {unscharf.length} {unscharf.length === 1 ? "Seite war" : "Seiten waren"} beim Fotografieren unscharf
                        </span>
                        <span className="text-muted-foreground"> – antippen und neu aufnehmen:</span>
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {unscharf.map((x) => (
                          <button
                            key={x.nummer}
                            type="button"
                            onClick={() => setMarkiert(x.aufnahmeId)}
                            className={kleid("px-2 py-1 rounded border border-amber-500/60 bg-amber-500/10 text-xs hover:bg-amber-500/20", "scanseite")}
                          >
                            S. {x.nummer}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {vorschlag && !tausch && (
                    <TitelHinweis
                      vorschlag={vorschlag}
                      angaben={sitzung.angaben ?? {}}
                      startTitel={sitzung.weiche?.titel}
                      onUebernehmen={() => {
                        aendern((x) => ({ ...x, angaben: { ...x.angaben, ...(vorschlag.titel ? { titel: vorschlag.titel } : {}), ...(vorschlag.autor ? { autor: vorschlag.autor } : {}), ...(vorschlag.jahr ? { jahr: vorschlag.jahr } : {}) } }));
                        setAngabenOffen(true);
                      }}
                    />
                  )}
                  {!tausch && (
                  <details open={angabenOffen} onToggle={(e) => setAngabenOffen(e.currentTarget.open)} className={kleid("text-sm rounded-md border px-3 py-2", "scanangaben")}>
                    <summary className={kleid("cursor-pointer select-none", "")}>
                      Angaben fürs PDF {NEUE_ANSICHT
                        ? <small>Freiwillig: Titel, Autor, Jahr, Seitenzahlen, Schrift</small>
                        : <span className="text-muted-foreground">(freiwillig: Titel, Autor, Jahr, Seitenzählung wie im Buch)</span>}
                    </summary>
                    <div className="grid gap-3 sm:grid-cols-2 pt-3">
                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-xs text-muted-foreground">Titel, wie auf der Titelseite (etwa „Napoleons Verbündete in Deutschland, Band 2: Nassau und Oldenburg“)</span>
                        <input
                          value={sitzung.angaben?.titel ?? ""}
                          onChange={(e) => aendern((x) => ({ ...x, angaben: { ...x.angaben, titel: e.target.value || undefined } }))}
                          placeholder={sitzung.weiche?.titel || vorschlag?.titel || ""}
                          className="w-full h-9 rounded-md border border-input bg-background px-2"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-xs text-muted-foreground">Autor (voller Name, etwa „Otto von Pivka“)</span>
                        <input
                          value={sitzung.angaben?.autor ?? ""}
                          onChange={(e) => aendern((x) => ({ ...x, angaben: { ...x.angaben, autor: e.target.value || undefined } }))}
                          placeholder={vorschlag?.autor ?? ""}
                          className="w-full h-9 rounded-md border border-input bg-background px-2"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-xs text-muted-foreground">Jahr</span>
                        <input
                          value={sitzung.angaben?.jahr ?? ""}
                          onChange={(e) => aendern((x) => ({ ...x, angaben: { ...x.angaben, jahr: e.target.value || undefined } }))}
                          placeholder={vorschlag?.jahr ?? ""}
                          className="w-full h-9 rounded-md border border-input bg-background px-2"
                        />
                      </label>
                      {NEUE_ANSICHT && <div className="sm:col-span-2">{schriftwahl}</div>}
                      <div className={`sm:col-span-2 flex flex-wrap items-center gap-2 ${kleid("", "zaehlung")}`}>
                        <span>PDF-Seite</span>
                        <input
                          type="number" min={1} max={seitenZahl} inputMode="numeric"
                          value={sitzung.angaben?.zaehlung?.pdfSeite ?? ""}
                          onChange={(e) => {
                            const n = parseInt(e.target.value, 10);
                            aendern((x) => ({ ...x, angaben: { ...x.angaben, zaehlung: n > 0 ? { pdfSeite: n, buchSeite: x.angaben?.zaehlung?.buchSeite ?? 1 } : undefined } }));
                          }}
                          className="w-20 h-9 rounded-md border border-input bg-background px-2"
                          aria-label="PDF-Seite"
                        />
                        <span>ist Seite</span>
                        <input
                          type="number" min={1} inputMode="numeric"
                          value={sitzung.angaben?.zaehlung?.buchSeite ?? ""}
                          onChange={(e) => {
                            const n = parseInt(e.target.value, 10);
                            aendern((x) => ({ ...x, angaben: { ...x.angaben, zaehlung: n > 0 ? { pdfSeite: x.angaben?.zaehlung?.pdfSeite ?? 1, buchSeite: n } : x.angaben?.zaehlung } }));
                          }}
                          className="w-20 h-9 rounded-md border border-input bg-background px-2"
                          aria-label="Seite im Buch"
                        />
                        <span>im Buch.</span>
                        <span className="text-xs text-muted-foreground w-full">Die Seiten davor (Umschlag, Vorsatz) zählen römisch. Der PDF-Leser zeigt dann die Seitenzahlen des Buches.</span>
                      </div>
                    </div>
                  </details>
                  )}
                  {tausch ? (
                    seitenZahl !== tausch.seiten.length && (
                      <p className="text-sm text-amber-700 dark:text-amber-400">
                        {seitenZahl > tausch.seiten.length
                          ? `Du hast ${seitenZahl} Seiten fotografiert, ersetzt werden sollen ${tausch.seiten.length}. Lösch die überzähligen in der Liste oben.`
                          : `Es fehlen noch ${tausch.seiten.length - seitenZahl} von ${tausch.seiten.length} Seiten.`}
                      </p>
                    )
                  ) : (
                  <p className="text-sm text-muted-foreground">
                    {ocr.offen > 0 && `Titel und Autor werden noch aus den ersten Seiten gelesen (${ocr.offen} offen). `}
                    Wenn du fertig bist, baut der Server daraus das PDF, liest den Text und prüft jede Seite noch einmal (meist in der nächsten Stunde). Was neu fotografiert werden sollte, steht dann an der Quelle.
                  </p>
                  )}
                  <button
                    type="button"
                    onClick={() => void hochladen()}
                    disabled={inArbeit > 0 || (tausch ? seitenZahl !== tausch.seiten.length : veraltet > 0)}
                    className={kleid("inline-flex items-center gap-2 px-4 py-2 text-sm rounded-md disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90", "knopf")}
                  >
                    <FileUp size={16} /> {tausch ? "Seiten ersetzen" : veraltet > 0 ? `Noch ${veraltet} ${veraltet === 1 ? "Aufnahme wird" : "Aufnahmen werden"} verbessert …` : "Fertig – an den Server geben"}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      <NeuZuschneiden
        roh={zuschneiden?.roh ?? null}
        zuschnitt={zuschneiden?.zuschnitt ?? null}
        onSchliessen={() => setZuschneiden(null)}
        onUebernehmen={zuschneidenUebernehmen}
      />
    </div>
  );
};

export default Scannen;
