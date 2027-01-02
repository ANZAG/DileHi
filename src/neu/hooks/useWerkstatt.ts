import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient, type MutationKey } from "@tanstack/react-query";
import { bibliothekSchluessel } from "@/daten/bibliothek";
import {
  beantworte, beschreibeDateien, bringeWeiter, ladeAntrag, ladeVorgaenge, ladeVorschaubilder, ladeWahlquellen, legeAntragAn, legeDateiBei,
  loescheAnmerkung, merkeAn, merkeKapitel, nimmDateiHeraus, speichereAngaben, starteWerkstatt, uebernimmBesorgung, werkstattSchluessel, zieheZurueck,
  type Antrag, type Antragsangaben, type Antragsart,
} from "@/daten/werkstatt";
import { useAuth } from "@/hooks/useAuth";
import type { Betrachter } from "@/lib/werkstatt";

export function useBetrachter(): Betrachter {
  const { user, hasPermission } = useAuth();
  return { id: user?.id, leitet: hasPermission("library.requests") };
}

/** Alle Anträge, von denen die Person wissen darf. */
export const useVorgaenge = (optionen: { enabled?: boolean } = {}) =>
  useQuery({ queryKey: werkstattSchluessel.liste(), queryFn: ladeVorgaenge, enabled: optionen.enabled ?? true, refetchOnMount: "always" });

/** Ein Antrag im Ganzen; `null`, wenn er die Person nichts angeht. */
export const useAntrag = (id: string) => useQuery({ queryKey: werkstattSchluessel.antrag(id), queryFn: () => ladeAntrag(id), refetchOnMount: "always" });

export const useWahlquellen = () => useQuery({ queryKey: werkstattSchluessel.quellen(), queryFn: ladeWahlquellen, staleTime: 10 * 60 * 1000 });

/** Kurz gültige Adressen für die Vorschau hochgeladener Bilder. */
export const useVorschaubilder = (pfade: string[]) =>
  useQuery({ queryKey: werkstattSchluessel.vorschau(pfade), queryFn: () => ladeVorschaubilder(pfade), enabled: pfade.length > 0, staleTime: 30 * 60 * 1000, placeholderData: (vorher) => vorher });

/** Eine Änderung an der Werkstatt; danach gilt, was die Datenbank sagt. */
function useTat<E, R>(mutationFn: (eingabe: E) => Promise<R>, fehler: string, mutationKey?: MutationKey) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey,
    mutationFn,
    onSettled: () => qc.invalidateQueries({ queryKey: werkstattSchluessel.alle, predicate: ({ queryKey }) => queryKey[1] !== "quellen" }),
    meta: { fehler },
  });
}

export const useAntragAnlegen = () => useTat((art: Antragsart) => legeAntragAn(art), "Antrag nicht angelegt");
export const useZurueckziehen = () => useTat(zieheZurueck, "Nicht zurückgezogen");
export const useKapitelMerken = () => useTat(merkeKapitel, "Nicht gemerkt");
export const useAntworten = () => useTat(beantworte, "Antwort nicht abgeschickt");
export const useWecken = () => useTat(starteWerkstatt, "Nicht gestartet");
export const useBesorgung = () => useTat(uebernimmBesorgung, "Nicht gespeichert");
export const useDateiBeilegen = () => useTat(legeDateiBei, "Datei nicht hochgeladen");
export const useDateienBeschreiben = () => useTat(beschreibeDateien, "Nicht gespeichert");
export const useDateiHerausnehmen = () => useTat(nimmDateiHeraus, "Datei nicht entfernt");
export const useAnmerken = () => useTat(merkeAn, "Anmerkung nicht gespeichert");
export const useAnmerkungLoeschen = () =>
  useTat(({ anmerkung, dateien }: { anmerkung: Antrag["anmerkungen"][number]; dateien: Antrag["dateien"] }) => loescheAnmerkung(anmerkung, dateien), "Anmerkung nicht gelöscht");

/** Bringt den Antrag in den nächsten Stand. Mit dem Veröffentlichen ändert sich auch, was in der Bibliothek steht. */
export function useWeiter() {
  const qc = useQueryClient();
  return useTat(async (schritt: Parameters<typeof bringeWeiter>[0]) => {
    await bringeWeiter(schritt);
    if (schritt.zu === "published") void qc.invalidateQueries({ queryKey: bibliothekSchluessel.alle });
  }, "Das hat nicht geklappt");
}

/** So lange nach der letzten Eingabe wird gespeichert. */
const RUHE_MS = 700;

export type Speicherstand = "gespeichert" | "speichert" | "fehler";

/**
 * Die Angaben eines Antrags zum Bearbeiten. Jede Eingabe gilt sofort und wird
 * kurz danach gespeichert; `sichern` wartet, bis alles in der Datenbank steht.
 */
export function useAngaben(antrag: Antrag) {
  const qc = useQueryClient();
  const [werte, setWerte] = useState(antrag);
  const [stand, setStand] = useState<Speicherstand>("gespeichert");
  const offen = useRef<Partial<Antragsangaben>>({});
  const uhr = useRef<number>();
  const laufend = useRef<Promise<void>>(Promise.resolve());

  const schreibe = useRef(async () => {
    clearTimeout(uhr.current);
    const neu = offen.current;
    if (!Object.keys(neu).length) return laufend.current;
    offen.current = {};
    setStand("speichert");
    // Nacheinander, sonst überholte eine ältere Eingabe eine neuere.
    const auftrag = laufend.current.catch(() => undefined).then(() => speichereAngaben(antrag.id, neu)).then(
      () => { if (!Object.keys(offen.current).length) setStand("gespeichert"); },
      (fehler) => {
        offen.current = { ...neu, ...offen.current };
        setStand("fehler");
        throw fehler;
      },
    );
    laufend.current = auftrag;
    return auftrag;
  }).current;

  const setze = (neu: Partial<Antragsangaben>) => {
    setWerte((w) => ({ ...w, ...neu }));
    offen.current = { ...offen.current, ...neu };
    setStand("speichert");
    clearTimeout(uhr.current);
    uhr.current = window.setTimeout(() => void schreibe().catch(() => undefined), RUHE_MS);
  };

  useEffect(() => () => {
    // Ein Feld gibt beim Verlassen der Seite seinen Rest noch ab; erst danach ist alles beisammen.
    queueMicrotask(() => void schreibe().catch(() => undefined).then(() => qc.invalidateQueries({ queryKey: werkstattSchluessel.alle, refetchType: "active" })));
  }, [schreibe, qc]);

  return { werte: { ...werte, dateien: antrag.dateien, status: antrag.status }, setze, stand, sichern: schreibe };
}
