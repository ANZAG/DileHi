import type { Eintragsart, Essensgeldstand, Planungseintrag } from "@/daten/planung";
import type { Essensgeld } from "@/neu/components/kueche/essensgeld";
import type { Einkaufsstand, Mahlzeit, Zutat } from "@/neu/components/kueche/kueche";
import type { Packstueck } from "./packliste";
import { FESTE_PUNKTE, istUeblich, type Aufgabe, type EigenerPunkt, type Planung } from "./planung";

/**
 * Übersetzt zwischen den Einträgen der Datenbank und der Planung, mit der die
 * Seiten arbeiten.
 *
 * Die Seiten ändern ganze Listen. Gespeichert wird daraus nur, was sich wirklich
 * unterscheidet, damit niemand überschreibt, was andere inzwischen eingetragen haben.
 */

type Daten = Record<string, unknown>;

/** Setzt die Planung zusammen; die üblichen Aufgaben stehen auch dann darin, wenn sie noch niemand angefasst hat. */
export function lesePlanung(eintraege: Planungseintrag[], uebliche: Aufgabe[] = []): Planung {
  const je = (art: Eintragsart) => eintraege.filter((e) => e.kind === art);
  const zustaendig = (e: Planungseintrag) => e.assigned_to ?? undefined;
  const angabe = <T>(id: string) => je("figure").find((e) => e.item_id === id)?.data as T | undefined;
  const betraege = (art: Eintragsart) => je(art).map((e) => [e.item_id, Number(e.data.betrag)] as const);

  const aufgaben = new Map(je("task").map((e) => [e.item_id, e]));
  return {
    plan_erwartet: angabe("erwartet"),
    plan_haenger: angabe("haenger"),
    plan_freie_plaetze: angabe<{ anzahl: number }>("freie_plaetze")?.anzahl,
    plan_wer: Object.fromEntries(je("owner").flatMap((e) => (e.assigned_to ? [[e.item_id, e.assigned_to]] : []))),
    plan_aufgaben: [
      // Was an einer üblichen Aufgabe geändert wurde, bleibt auch stehen, wenn sie nicht mehr zu den üblichen zählt.
      ...je("task").filter((e) => !uebliche.some((u) => u.id === e.item_id) && e.data.text).map((e) => ({ ...(e.data as unknown as Aufgabe), id: e.item_id, wer: zustaendig(e) })),
      ...uebliche.flatMap((u) => {
        const e = aufgaben.get(u.id);
        if (!e) return [u];
        if (e.data.weg) return [];
        // Wer eine übliche Aufgabe nur übernimmt, legt sie ohne Text an.
        return [{ ...(e.data.text ? {} : u), ...(e.data as unknown as Aufgabe), id: u.id, wer: zustaendig(e) }];
      }),
    ],
    plan_punkte: [...je("point").map((e) => ({ ...(e.data as unknown as EigenerPunkt), id: e.item_id })), ...FESTE_PUNKTE],
    plan_packliste: je("packing").map((e) => ({ ...(e.data as unknown as Packstueck), id: e.item_id, wer: zustaendig(e) })),
    plan_mahlzeiten: je("meal").map((e) => ({ ...(e.data as unknown as Mahlzeit), id: e.item_id, koch: zustaendig(e) })),
    plan_einkauf: {
      eigene: je("shopping_extra").map((e) => ({ ...(e.data as unknown as Zutat), id: e.item_id })),
      da: Object.fromEntries(je("shopping").flatMap((e) => (typeof e.data.da === "number" ? [[e.item_id, e.data.da]] : []))),
      wer: Object.fromEntries(je("shopping").flatMap((e) => (e.assigned_to ? [[e.item_id, e.assigned_to]] : []))),
    },
    plan_essensgeld: {
      ...angabe<Essensgeld>("geld"),
      gezahlt: Object.fromEntries(je("deposit").map((e) => [e.item_id, { betrag: Number(e.data.betrag), name: String(e.data.name ?? "Mitglied"), userId: zustaendig(e) }])),
      beglichen: Object.fromEntries(betraege("settlement")),
      ausgaben: je("expense").map((e) => ({ ...(e.data as unknown as NonNullable<Essensgeld["ausgaben"]>[number]), id: e.item_id, wer: zustaendig(e) })),
    },
  };
}

/** Ergänzt das Essensgeld um die Summen, die auch sehen darf, wer es nicht verwaltet. */
export const mitEssensgeldstand = (geld: Essensgeld = {}, stand: Essensgeldstand): Essensgeld => {
  const meine = (art: "deposit" | "settlement") => stand.meine.filter((m) => m.kind === art);
  return {
    ...geld,
    gezahlt: Object.fromEntries(meine("deposit").map((m) => [m.item_id, { betrag: Number(m.betrag), name: "" }])),
    beglichen: Object.fromEntries(meine("settlement").map((m) => [m.item_id, Number(m.betrag)])),
    ausgaben: stand.ausgaben.map(({ wer, ...a }) => ({ ...a, betrag: Number(a.betrag), wer: wer ?? undefined })),
    gesamt: { eingezahlt: Number(stand.eingezahlt), zahler: Number(stand.zahler) },
  };
};

/** Leere Angaben gehören nicht in die Datenbank. */
const ohneLeere = (daten: object): Daten => Object.fromEntries(Object.entries(daten).filter(([, wert]) => wert !== undefined && wert !== "" && wert !== false));

function alsEintraege(p: Planung): Planungseintrag[] {
  const eintrag = (kind: Eintragsart, item_id: string, daten: object = {}, wer?: string): Planungseintrag => ({
    kind, item_id, assigned_to: wer || null, data: ohneLeere(daten),
  });
  const jeKennung = <T extends { id: string }>(kind: Eintragsart, liste: T[] = [], wer: (t: T) => string | undefined = () => undefined, nicht: (keyof T)[] = []) =>
    liste.map((t) => eintrag(kind, t.id, Object.fromEntries(Object.entries(t).filter(([k]) => k !== "id" && !nicht.includes(k as keyof T))), wer(t)));
  const angabe = (id: string, daten: object | undefined) => (daten && Object.keys(ohneLeere(daten)).length > 0 ? [eintrag("figure", id, daten)] : []);

  const { eigene, da = {}, wer: besorger = {} }: Einkaufsstand = p.plan_einkauf ?? {};
  const { gezahlt = {}, beglichen = {}, ausgaben, gesamt: _summen, ...geld } = p.plan_essensgeld ?? {};
  return [
    ...angabe("erwartet", p.plan_erwartet),
    ...angabe("haenger", p.plan_haenger),
    ...angabe("freie_plaetze", p.plan_freie_plaetze ? { anzahl: p.plan_freie_plaetze } : undefined),
    ...angabe("geld", geld),
    ...Object.entries(p.plan_wer ?? {}).filter(([, wer]) => wer).map(([punkt, wer]) => eintrag("owner", punkt, {}, wer)),
    ...jeKennung("task", p.plan_aufgaben, (a) => a.wer, ["wer"]),
    ...jeKennung("point", p.plan_punkte?.filter((x) => !istUeblich(x.id))),
    ...jeKennung("packing", p.plan_packliste, (x) => x.wer, ["wer"]),
    ...jeKennung("meal", p.plan_mahlzeiten, (m) => m.koch, ["koch"]),
    ...jeKennung("shopping_extra", eigene),
    ...[...new Set([...Object.keys(da), ...Object.keys(besorger).filter((k) => besorger[k])])].map((id) => eintrag("shopping", id, { da: da[id] }, besorger[id])),
    ...Object.entries(gezahlt).map(([id, z]) => eintrag("deposit", id, { betrag: z.betrag, name: z.name }, z.userId)),
    ...Object.entries(beglichen).map(([id, betrag]) => eintrag("settlement", id, { betrag })),
    ...jeKennung("expense", ausgaben, (a) => a.wer, ["wer"]),
  ];
}

const schluessel = (e: Pick<Planungseintrag, "kind" | "item_id">) => `${e.kind} ${e.item_id}`;
const inhalt = (e: Planungseintrag) => JSON.stringify([e.assigned_to, Object.entries(e.data).sort(([a], [b]) => a.localeCompare(b))]);

export interface Aenderungen { neu: Planungseintrag[]; weg: Planungseintrag[] }

/** Was zu speichern ist, damit aus der einen Planung die andere wird. */
export function aenderungen(vorher: Planung, nachher: Planung): Aenderungen {
  const alt = new Map(alsEintraege(vorher).map((e) => [schluessel(e), e]));
  const jetzt = new Map(alsEintraege(nachher).map((e) => [schluessel(e), e]));
  const neu = [...jetzt].filter(([k, e]) => !alt.has(k) || inhalt(alt.get(k)!) !== inhalt(e)).map(([, e]) => e);
  const weg = [...alt].filter(([k]) => !jetzt.has(k)).map(([, e]) => e);
  // Eine übliche Aufgabe käme ohne diesen Vermerk beim nächsten Laden wieder.
  const gestrichen = weg.filter((e) => e.kind === "task" && istUeblich(e.item_id));
  return {
    neu: [...neu, ...gestrichen.map((e) => ({ ...e, assigned_to: null, data: { weg: true } }))],
    weg: weg.filter((e) => !gestrichen.includes(e)),
  };
}

/** Der Stand nach einer Änderung, noch bevor die Datenbank geantwortet hat. */
export function wendeAn(eintraege: Planungseintrag[], { neu, weg }: Aenderungen): Planungseintrag[] {
  const ersatz = new Map(neu.map((e) => [schluessel(e), e]));
  const fort = new Set(weg.map(schluessel));
  const da = new Set(eintraege.map(schluessel));
  return [
    ...eintraege.filter((e) => !fort.has(schluessel(e))).map((e) => ersatz.get(schluessel(e)) ?? e),
    ...neu.filter((e) => !da.has(schluessel(e))),
  ];
}
