import { differenceInCalendarDays, parseISO } from "date-fns";
import { alsAntwort, type AnwesenheitsAntwort, type FormAnswer, type FormField, type FormResponse, type HelperTask, type ZeltAntwort } from "@/lib/formularfelder";
import { findFieldByRole, findFieldsByRole } from "@/components/event-forms/fieldRoles";

/** Eine Anmeldung, auf das verkürzt, was die Planung wissen will. */
export interface Person {
  id: string;
  name: string;
  /** Fehlt bei Gästen. */
  userId?: string | null;
  /** Anwesenheitstage, yyyy-MM-dd, aufsteigend. */
  tage: string[];
  auto: boolean;
  /** Plätze im Auto ohne den eigenen. */
  mitnehmen: number;
  kupplung: boolean;
  anhaenger: boolean;
  /** Schlafplätze im mitgebrachten Zelt, der eigene eingerechnet; 0 ohne Zelt. */
  betten: number;
  aufgaben: string[];
}

type Anmeldung = Pick<FormResponse, "id" | "respondent_name" | "user_id"> & { answers?: FormAnswer[] };

export function lesePersonen(fields: FormField[], anmeldungen: Anmeldung[]): Person[] {
  const tageFeld = findFieldByRole(fields, "attendance.days");
  const zeltFeld = findFieldByRole(fields, "lodging.tent");
  const helferFeld = findFieldByRole(fields, "helper.tasks");
  return anmeldungen.map((r) => {
    const wert = (f?: FormField) => f && r.answers?.find((a) => a.field_id === f.id)?.value;
    const ja = (rolle: string) => findFieldsByRole(fields, rolle).some((f) => wert(f) === true);
    const zelt = alsAntwort<ZeltAntwort>(wert(zeltFeld));
    const zelte = zelt?.tents ?? (zelt?.has_tent ? [zelt] : []);
    const auto = ja("transport.own_car");
    const sitze = findFieldsByRole(fields, "transport.seats").reduce((s, f) => s + (Number(wert(f)) || 0), 0);
    const aufgaben = wert(helferFeld);
    return {
      id: r.id, name: r.respondent_name, userId: r.user_id,
      tage: [...new Set(alsAntwort<AnwesenheitsAntwort>(wert(tageFeld))?.days ?? [])].sort(),
      auto,
      // Die Frage zählt den Fahrersitz mit.
      mitnehmen: auto ? Math.max(0, sitze - 1) : 0,
      kupplung: auto && ja("transport.can_tow"),
      anhaenger: ja("transport.trailer"),
      betten: zelte.reduce((s, z) => s + (z.tent_type ? Number(z.capacity) || 1 : 0), 0),
      aufgaben: Array.isArray(aufgaben) ? aufgaben.map(String) : [],
    };
  });
}

export interface Tag { tag: string; da: number; kommen: number; gehen: number }

/** Wie viele an jedem Tag da sind, neu dazukommen und an ihm wieder fahren. */
export function tagesverlauf(personen: Person[]): Tag[] {
  const alle = [...new Set(personen.flatMap((p) => p.tage))].sort();
  return alle.map((tag) => ({
    tag,
    da: personen.filter((p) => p.tage.includes(tag)).length,
    kommen: personen.filter((p) => p.tage[0] === tag).length,
    gehen: personen.filter((p) => p.tage.at(-1) === tag).length,
  }));
}

export interface Nacht { von: string; bis: string; schlafen: number; betten: number; fehlen: number }

/**
 * Bedarf an Schlafplätzen je Nacht. Übernachtet, wer an beiden Tagen da ist; und
 * ein Zelt steht erst, wenn sein Besitzer da ist. Der stärkste Tag allein zählt
 * Tagesgäste mit und übersieht, dass am ersten Abend noch Zelte fehlen.
 */
export function naechte(personen: Person[]): Nacht[] {
  const tage = tagesverlauf(personen).map((t) => t.tag);
  return tage.slice(1).flatMap((bis, i) => {
    const von = tage[i];
    if (differenceInCalendarDays(parseISO(bis), parseISO(von)) !== 1) return [];
    const da = personen.filter((p) => p.tage.includes(von) && p.tage.includes(bis));
    const betten = da.reduce((s, p) => s + p.betten, 0);
    return [{ von, bis, schlafen: da.length, betten, fehlen: Math.max(0, da.length - betten) }];
  });
}

export interface Fahrt { tag: string; richtung: "hin" | "zurueck"; suchen: Person[]; frei: number; fahrer: number; fehlen: number }

/** Mitfahrbedarf je Reisetag: Ein freier Platz am Samstag hilft niemandem, der am Sonntag kommt. */
export function fahrten(personen: Person[]): Fahrt[] {
  const je = (richtung: Fahrt["richtung"], tagVon: (p: Person) => string | undefined) =>
    [...new Set(personen.map(tagVon).filter((t): t is string => !!t))].sort().map((tag) => {
      const reisende = personen.filter((p) => tagVon(p) === tag);
      const suchen = reisende.filter((p) => !p.auto);
      const frei = reisende.reduce((s, p) => s + p.mitnehmen, 0);
      return { tag, richtung, suchen, frei, fahrer: reisende.filter((p) => p.auto).length, fehlen: Math.max(0, suchen.length - frei) };
    });
  return [...je("hin", (p) => p.tage[0]), ...je("zurueck", (p) => p.tage.at(-1))];
}

/** Wer sich für eine Aufgabe gemeldet hat, an deren Tag aber nicht da ist. */
export function widersprueche(personen: Person[], aufgaben: HelperTask[]): { name: string; aufgabe: string; tag: string }[] {
  const tage = new Set(personen.flatMap((p) => p.tage));
  return aufgaben.flatMap((a) => {
    const tag = a.when?.slice(0, 10);
    // Vor- und Nacharbeiten außerhalb der Veranstaltung fragt niemand nach Anwesenheit.
    if (!tag || !tage.has(tag)) return [];
    return personen
      .filter((p) => p.aufgaben.includes(a.key) && p.tage.length > 0 && !p.tage.includes(tag))
      .map((p) => ({ name: p.name, aufgabe: a.label, tag }));
  });
}
