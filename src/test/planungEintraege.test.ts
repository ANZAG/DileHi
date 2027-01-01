import { describe, expect, it } from "vitest";
import type { Planungseintrag } from "@/daten/planung";
import { aenderungen, lesePlanung, wendeAn } from "@/neu/components/planung/eintraege";
import type { Aufgabe } from "@/neu/components/planung/planung";

const eintrag = (kind: Planungseintrag["kind"], item_id: string, data: Record<string, unknown> = {}, assigned_to: string | null = null): Planungseintrag =>
  ({ kind, item_id, data, assigned_to });

const FRIST: Aufgabe = { id: "frist-packen", bereich: "packen", text: "Packliste durchgehen", bis: "2027-04-27" };
const BESTAND = [
  eintrag("owner", "kueche", {}, "elsbeth"),
  eintrag("task", "a1", { bereich: "programm", text: "Ablauf schreiben" }, "anna"),
  eintrag("task", "a2", { bereich: "programm", text: "Plakat holen", fertig: true }),
  eintrag("meal", "m1", { tag: "2027-05-04", art: "Abend" }, "elsbeth"),
  eintrag("shopping", "linsen", { da: 600 }, "anna"),
  eintrag("deposit", "r1", { betrag: 21, name: "Anna" }, "anna"),
  eintrag("expense", "x1", { was: "Linsen", betrag: 18.4 }, "anna"),
  eintrag("figure", "erwartet", { leute: 20, zelte: 6 }),
];

/** Lädt, ändert und lädt wieder, wie es die Seite mit der Datenbank tut. */
const nachAenderung = (vorher: Planungseintrag[], aendere: (a: Aufgabe[]) => Aufgabe[]) => {
  const p = lesePlanung(vorher, [FRIST]);
  const a = aenderungen(p, { ...p, plan_aufgaben: aendere(p.plan_aufgaben!) });
  return { ...a, danach: lesePlanung(wendeAn(vorher, a), [FRIST]).plan_aufgaben! };
};

describe("Planung in Einträgen", () => {
  it("speichert nichts, solange sich nichts ändert", () => {
    const p = lesePlanung(BESTAND, [FRIST]);
    expect(aenderungen(p, lesePlanung(BESTAND, [FRIST]))).toEqual({ neu: [], weg: [] });
  });

  it("speichert nur die geänderte Aufgabe", () => {
    const { neu, weg } = nachAenderung(BESTAND, (a) => a.map((x) => (x.id === "a1" ? { ...x, fertig: true } : x)));
    expect(neu).toEqual([eintrag("task", "a1", { bereich: "programm", text: "Ablauf schreiben", fertig: true }, "anna")]);
    expect(weg).toEqual([]);
  });

  it("nimmt einen Haken ohne Rest zurück", () => {
    const { neu } = nachAenderung(BESTAND, (a) => a.map((x) => (x.id === "a2" ? { ...x, fertig: false } : x)));
    expect(neu[0].data).toEqual({ bereich: "programm", text: "Plakat holen" });
  });

  it("löscht eine eigene Aufgabe ganz", () => {
    const { neu, weg } = nachAenderung(BESTAND, (a) => a.filter((x) => x.id !== "a1"));
    expect(neu).toEqual([]);
    expect(weg.map((e) => e.item_id)).toEqual(["a1"]);
  });

  it("merkt sich eine gestrichene übliche Aufgabe, damit sie nicht wiederkommt", () => {
    const { weg, danach } = nachAenderung(BESTAND, (a) => a.filter((x) => x.id !== FRIST.id));
    expect(weg).toEqual([]);
    expect(danach.map((a) => a.id)).toEqual(["a1", "a2"]);
  });

  it("zeigt eine nur übernommene übliche Aufgabe mit Text und Frist", () => {
    const [, , frist] = lesePlanung([...BESTAND, eintrag("task", FRIST.id, { fertig: true }, "bert")], [FRIST]).plan_aufgaben!;
    expect(frist).toEqual({ ...FRIST, fertig: true, wer: "bert" });
  });

  it("behält eine geänderte übliche Aufgabe, auch wenn sie nicht mehr vorgegeben ist", () => {
    const geaendert = [...BESTAND, eintrag("task", FRIST.id, { bereich: "packen", text: FRIST.text, fertig: true })];
    expect(lesePlanung(geaendert, []).plan_aufgaben!.map((a) => a.id)).toContain(FRIST.id);
    expect(lesePlanung(geaendert, [FRIST]).plan_aufgaben!.filter((a) => a.id === FRIST.id)).toHaveLength(1);
  });
});
