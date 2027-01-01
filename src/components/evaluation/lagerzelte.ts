import {
  TENT_TYPES, alsAntwort,
  type FormAnswer, type FormField, type FormResponse, type ZeltAntwort,
} from "@/lib/formularfelder";
import type { Vereinszelt } from "@/daten/vereinszelte";
import { zahlAus } from "@/lib/geld";

/** Ein Zelt im Lagerplan. */
export interface TentItem {
  id: string;
  /** Kennung in älteren Plänen, aus Name und laufender Nummer. */
  alteId?: string;
  label: string;
  typeName: string;
  /** Breite und Tiefe samt Abspannseilen, in Metern. */
  w: number;
  h: number;
  /** Breite und Tiefe des Zeltes selbst. */
  innerW: number;
  innerH: number;
  guyRope: number;
  shape: string;
  /** `frei`: Platz für ein Zelt, das noch nicht angemeldet ist. */
  category: "member" | "club" | "frei";
}

const meter = (n: number) => (Math.round(n * 10) / 10).toString().replace(".", ",");

/** Größe in Worten, z. B. „4 m rund“ oder „4 × 3 m“. */
export const zeltgroesse = (z: TentItem) =>
  z.shape === "circle" ? `${meter(z.innerW)} m rund` : `${meter(z.innerH)} × ${meter(z.innerW)} m`;

type Zahlwert = number | string | null | undefined;

/** Zelt aus dem Profil eines Mitglieds, so weit der Plan es braucht. */
export interface Profilzelt {
  id: string;
  name: string;
  tent_type: string;
  shape: string;
  diameter?: Zahlwert;
  length?: Zahlwert;
  width?: Zahlwert;
  guy_rope?: Zahlwert;
  profiles?: { display_name?: string | null } | null;
}

export interface Lagerzelte {
  zelte: TentItem[];
  /** Zelte ohne brauchbare Maße; sie fehlen im Plan und in der Fläche. */
  ohneGroesse: string[];
  /** Zahl der angemeldeten Zelte, auch solcher ohne Größe. */
  angemeldet: number;
  /** Schlafplätze in den angemeldeten Zelten. */
  schlafplaetze: number;
}

const zahl = (w: Zahlwert) => {
  const n = zahlAus(String(w ?? ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

interface Masse {
  shape: string;
  diameter?: Zahlwert;
  length?: Zahlwert;
  width?: Zahlwert;
}

/** Maße mit und ohne Seile; `null`, wenn eine Angabe fehlt. */
function masse(z: Masse, seil: number): Pick<TentItem, "w" | "h" | "innerW" | "innerH" | "guyRope" | "shape"> | null {
  const innerW = zahl(z.shape === "circle" ? z.diameter : z.width);
  const innerH = zahl(z.shape === "circle" ? z.diameter : z.length);
  if (!innerW || !innerH) return null;
  return { innerW, innerH, w: innerW + 2 * seil, h: innerH + 2 * seil, guyRope: seil, shape: z.shape };
}

/** Kennung eines Vereinszelts im Lagerplan. */
export const planId = (vereinszeltId: string) => `club-${vereinszeltId}`;

/** Ein Zelt des Vereins für den Plan; `null` ohne brauchbare Maße. */
export function vereinszelt(zelt: Vereinszelt): TentItem | null {
  const m = masse(zelt, zelt.guy_rope);
  return m && { id: planId(zelt.id), label: zelt.name, typeName: "", category: "club", ...m };
}

/** Ein von Hand eingetragenes Zelt, etwa das einer befreundeten Gruppe, die sich selbst anmeldet. */
export interface EigenesZelt extends Masse {
  id: string;
  name: string;
  /** Die gewählte Zeltart; fehlt bei älteren Einträgen und bei Zelten des Vereins. */
  art?: string;
  /** Länge der Abspannseile in Metern. */
  guyRope: number;
}

/** Ein Vereinszelt in der Form, die das Formular zum Eintragen kennt. */
export const alsEintrag = ({ id, name, shape, diameter, length, width, guy_rope }: Vereinszelt): EigenesZelt =>
  ({ id, name, shape, diameter, length, width, guyRope: guy_rope });

/** Ein von Hand eingetragenes Zelt für den Plan; `null` ohne brauchbare Maße. */
export function eigenesZelt(zelt: EigenesZelt): TentItem | null {
  const m = masse(zelt, zelt.guyRope);
  return m && { id: `eigen-${zelt.id}`, label: zelt.name, typeName: "", category: "member", ...m };
}

/**
 * Sammelt alle Zelte, die auf den Platz sollen: angemeldete, von der Leitung
 * dazugenommene, von Hand eingetragene und die des Vereins.
 *
 * Ein Profilzelt zählt nur einmal, auch wenn es zwei Personen angeben, die
 * darin gemeinsam schlafen. Die Länge der Abspannseile kommt aus dem Profil;
 * nur wo es keines gibt, gilt der übliche Wert der Zeltart.
 */
export function sammleZelte({
  responses, tentField, profilzelte, poolIds, vereinszelte, vereinszeltIds, eigene = [],
}: {
  responses: (Pick<FormResponse, "id" | "respondent_name"> & { answers?: FormAnswer[] })[];
  tentField?: FormField;
  profilzelte: Profilzelt[];
  poolIds: string[];
  /** Alle Zelte des Vereins; mit kommen die aus `vereinszeltIds`. */
  vereinszelte: Vereinszelt[];
  vereinszeltIds: string[];
  eigene?: EigenesZelt[];
}): Lagerzelte {
  const zelte: TentItem[] = [];
  const ohneGroesse: string[] = [];
  const plaetzeJeProfilzelt = new Map<string, number>();
  let angemeldet = 0;
  let schlafplaetze = 0;
  let laufendeNummer = 0;

  for (const resp of tentField ? responses : []) {
    const antwort = alsAntwort<ZeltAntwort>(resp.answers?.find((a) => a.field_id === tentField!.id)?.value);
    const eintraege = Array.isArray(antwort?.tents) ? antwort.tents : antwort?.has_tent ? [antwort] : [];
    eintraege.forEach((t, i) => {
      if (!t.tent_type) return;
      const plaetze = zahl(t.capacity) || 1;
      const schonDa = t.member_tent_id ? plaetzeJeProfilzelt.get(t.member_tent_id) : undefined;
      schlafplaetze += Math.max(0, plaetze - (schonDa ?? 0));
      if (t.member_tent_id) plaetzeJeProfilzelt.set(t.member_tent_id, Math.max(plaetze, schonDa ?? 0));

      const art = TENT_TYPES.find((tt) => tt.value === t.tent_type);
      const nummer = art ? laufendeNummer++ : 0;
      if (schonDa !== undefined) return;
      angemeldet++;

      const profil = profilzelte.find((p) => p.id === t.member_tent_id);
      const shape = art?.shape ?? profil?.shape ?? "rect";
      const seil = profil ? zahl(profil.guy_rope) : art?.guyRope ?? 0;
      const m = masse({ shape, diameter: t.diameter, length: t.length, width: t.width }, seil)
        ?? (profil ? masse(profil, seil) : null);
      if (!m) {
        ohneGroesse.push(resp.respondent_name);
        return;
      }
      zelte.push({
        id: `resp-${resp.id}-${i}`,
        alteId: `resp-${resp.respondent_name}-${nummer}`,
        label: resp.respondent_name,
        typeName: art?.label ?? t.tent_type,
        category: "member",
        ...m,
      });
    });
  }

  for (const id of poolIds) {
    const pt = profilzelte.find((t) => t.id === id);
    if (!pt || plaetzeJeProfilzelt.has(id)) continue;
    const name = pt.profiles?.display_name || pt.name || "Mitglied";
    const m = masse(pt, zahl(pt.guy_rope));
    if (m) zelte.push({ id: `pool-${id}`, label: name, typeName: pt.name || pt.tent_type, category: "member", ...m });
    else ohneGroesse.push(name);
  }

  for (const eintrag of eigene) {
    const zelt = eigenesZelt(eintrag);
    if (zelt) zelte.push(zelt);
  }

  for (const eintrag of vereinszelte) {
    const zelt = vereinszeltIds.includes(eintrag.id) ? vereinszelt(eintrag) : null;
    if (zelt) zelte.push(zelt);
  }

  return { zelte, ohneGroesse, angemeldet, schlafplaetze };
}
