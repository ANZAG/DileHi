import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  hakeEintragAb, ladeEssensgeldstand, ladePlanung, ladePlanungszugang, planungSchluessel, speichereEintraege, uebernimmEintrag,
  type Eintragsart, type Planungseintrag, type Planungszugang,
} from "@/daten/planung";
import { useAuth } from "@/hooks/useAuth";
import { aenderungen, lesePlanung, mitEssensgeldstand, wendeAn, type Aenderungen } from "./eintraege";
import type { Aufgabe, Planung } from "./planung";

const KEINE: Planungseintrag[] = [];
const KEIN_ZUGANG: Planungszugang = { leads: false, cooks: false, packs: false, answers: false };

/** Was auch ohne Zuständigkeit geht: etwas Freies übernehmen und das Eigene abhaken. */
export interface Mithilfe {
  uebernimm: (art: Eintragsart, id: string, ja: boolean) => void;
  hake: (art: Eintragsart, id: string, feld: string, wert: boolean | number | null) => void;
}

/**
 * Die Planung einer Veranstaltung: lesen, ändern und mithelfen.
 *
 * Änderungen stehen sofort auf der Seite; antwortet die Datenbank mit einem
 * Fehler, kommt der alte Stand zurück.
 */
export function usePlanung(eventId: string | undefined, uebliche: Aufgabe[]) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const schluessel = planungSchluessel.eintraege(eventId);
  const { data: eintraege = KEINE, isLoading } = useQuery({ queryKey: schluessel, queryFn: () => ladePlanung(eventId!), enabled: !!eventId });
  const { data: zugang, isLoading: zugangLaedt } = useQuery({
    queryKey: planungSchluessel.zugang(eventId, user?.id), queryFn: () => ladePlanungszugang(eventId!), enabled: !!eventId && !!user,
  });
  const { data: stand } = useQuery({
    queryKey: planungSchluessel.essensgeldstand(eventId), queryFn: () => ladeEssensgeldstand(eventId!), enabled: !!eventId && zugang?.cooks === false,
  });
  const planung = useMemo(() => {
    const p = lesePlanung(eintraege, uebliche);
    return stand ? { ...p, plan_essensgeld: mitEssensgeldstand(p.plan_essensgeld, stand) } : p;
  }, [eintraege, uebliche, stand]);

  /** Setzt den neuen Stand in den Zwischenspeicher und merkt sich den alten. */
  const vorab = async (a: Aenderungen) => {
    await qc.cancelQueries({ queryKey: schluessel });
    const alt = qc.getQueryData<Planungseintrag[]>(schluessel);
    qc.setQueryData<Planungseintrag[]>(schluessel, (jetzt) => wendeAn(jetzt ?? [], a));
    return { alt };
  };
  const zurueck = (_e: Error, _a: unknown, kontext?: { alt?: Planungseintrag[] }) => qc.setQueryData(schluessel, kontext?.alt);
  const gemeinsam = {
    // Nacheinander, sonst könnte eine ältere Änderung eine neuere überholen.
    scope: { id: `planung-${eventId}` },
    onError: zurueck,
    onSettled: () => {
      // Solange noch etwas unterwegs ist, käme ein Stand zurück, in dem es fehlt.
      if (qc.isMutating({ mutationKey: schluessel }) === 1) qc.invalidateQueries({ queryKey: planungSchluessel.alle });
    },
    mutationKey: schluessel,
    meta: { fehler: "Nicht gespeichert" },
  };

  const speichern = useMutation({ ...gemeinsam, mutationFn: (a: Aenderungen) => speichereEintraege(eventId!, a), onMutate: vorab });

  const einer = (art: Eintragsart, id: string, was: (e: Planungseintrag) => Partial<Planungseintrag>): Aenderungen => {
    const e = eintraege.find((x) => x.kind === art && x.item_id === id) ?? { kind: art, item_id: id, assigned_to: null, data: {} };
    return { neu: [{ ...e, ...was(e) }], weg: [] };
  };
  const uebernehmen = useMutation({
    ...gemeinsam,
    mutationFn: ({ art, id, ja }: { art: Eintragsart; id: string; ja: boolean }) => uebernimmEintrag(eventId!, art, id, ja),
    onMutate: ({ art, id, ja }) => vorab(einer(art, id, () => ({ assigned_to: ja ? user!.id : null }))),
  });
  const abhaken = useMutation({
    ...gemeinsam,
    mutationFn: ({ art, id, feld, wert }: { art: Eintragsart; id: string; feld: string; wert: boolean | number | null }) => hakeEintragAb(eventId!, art, id, feld, wert),
    onMutate: ({ art, id, feld, wert }) => vorab(einer(art, id, (e) => ({ data: { ...e.data, [feld]: wert || undefined } }))),
  });

  return {
    planung, zugang: zugang ?? KEIN_ZUGANG, laedt: isLoading || zugangLaedt,
    speichere: (patch: Partial<Planung>) => speichern.mutate(aenderungen(planung, { ...planung, ...patch })),
    mithilfe: {
      uebernimm: (art, id, ja) => uebernehmen.mutate({ art, id, ja }),
      hake: (art, id, feld, wert) => abhaken.mutate({ art, id, feld, wert }),
    } satisfies Mithilfe,
  };
}
