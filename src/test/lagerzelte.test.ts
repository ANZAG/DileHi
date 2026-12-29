import { describe, expect, it } from "vitest";
import type { FormAnswer, FormField } from "@/lib/formularfelder";
import { mitArt, zeltAus } from "@/components/evaluation/freierPlan";
import { sammleZelte, vereinszelt, type Profilzelt } from "@/components/evaluation/lagerzelte";

const feld = { id: "zelt", type: "tent" } as FormField;
const anmeldung = (id: string, name: string, value: unknown) =>
  ({ id, respondent_name: name, answers: [{ id: `a${id}`, response_id: id, field_id: "zelt", value } as FormAnswer] });
const profil = (rest: Partial<Profilzelt> = {}): Profilzelt =>
  ({ id: "p1", name: "Rundzelt", tent_type: "speichenrad", shape: "circle", diameter: 4, guy_rope: 1.5, ...rest });
const sammle = (responses: ReturnType<typeof anmeldung>[], rest: Partial<Parameters<typeof sammleZelte>[0]> = {}) =>
  sammleZelte({ responses, tentField: feld, profilzelte: [], poolIds: [], vereinszelte: [], ...rest });

describe("sammleZelte", () => {
  it("nimmt die Seillänge aus dem Profil, sonst die der Zeltart", () => {
    const eintrag = { tent_type: "speichenrad", diameter: "4", capacity: 2 };
    const mit = sammle([anmeldung("1", "A", { tents: [{ ...eintrag, member_tent_id: "p1" }] })], { profilzelte: [profil()] });
    expect(mit.zelte[0]).toMatchObject({ w: 7, innerW: 4, guyRope: 1.5 });
    expect(sammle([anmeldung("1", "A", { tents: [eintrag] })]).zelte[0]).toMatchObject({ w: 6, guyRope: 1 });
  });

  it("zählt ein gemeinsam angegebenes Zelt nur einmal", () => {
    const eintrag = { tent_type: "speichenrad", diameter: 4, member_tent_id: "p1" };
    const r = sammle(
      [anmeldung("1", "A", { tents: [{ ...eintrag, capacity: 1 }] }), anmeldung("2", "B", { tents: [{ ...eintrag, capacity: 2 }] })],
      { profilzelte: [profil()], poolIds: ["p1"] }
    );
    expect(r.zelte).toHaveLength(1);
    expect(r.schlafplaetze).toBe(2);
  });

  it("nennt Zelte ohne Größe, statt sie mit 0 m² mitzurechnen", () => {
    const r = sammle([anmeldung("1", "A", { tents: [{ tent_type: "a_tent", length: 3, width: "", capacity: 1 }] })]);
    expect(r).toMatchObject({ zelte: [], ohneGroesse: ["A"], schlafplaetze: 1 });
  });

  it("vergibt Kennungen, die eine weitere Anmeldung nicht verschiebt", () => {
    const b = anmeldung("2", "B", { tents: [{ tent_type: "kegelzelt", diameter: 4, capacity: 1 }] });
    const a = anmeldung("1", "A", { tents: [{ tent_type: "kegelzelt", diameter: 4, capacity: 1 }] });
    const allein = sammle([b]).zelte[0];
    expect(sammle([a, b]).zelte[1].id).toBe(allein.id);
    expect(allein.alteId).toBe("resp-B-0");
  });

  it("liest auch Anmeldungen mit einem einzelnen Zelt ohne Liste", () => {
    expect(sammle([anmeldung("1", "A", { has_tent: true, tent_type: "a_tent", length: 3, width: 2 })]).zelte).toHaveLength(1);
  });
});

it("vereinszelt rechnet die Seile auf beiden Seiten dazu", () => {
  expect(vereinszelt("scheune")).toMatchObject({ w: 11, h: 11, category: "group_tent" });
  expect(vereinszelt("gibt-es-nicht")).toBeNull();
});

describe("Von Hand eingetragene Zelte", () => {
  const eingabe = { art: "rund", name: "", laenge: "4,5", breite: "", seile: "1" };

  it("stehen neben den angemeldeten im Plan", () => {
    const eigenes = zeltAus({ ...eingabe, name: " Gastgruppe " }, "g1", 1)!;
    expect(sammle([], { eigene: [eigenes] }).zelte).toMatchObject([{ id: "eigen-g1", label: "Gastgruppe", innerW: 4.5, w: 6.5, shape: "circle" }]);
  });

  it("brauchen beim eckigen Zelt beide Maße", () => {
    const eckig = mitArt(eingabe, "eckig");
    expect(eckig.laenge).toBe("4,5");
    expect(zeltAus(eckig, "g1", 1)).toBeNull();
    expect(zeltAus({ ...eckig, breite: "3" }, "g1", 1)).toMatchObject({ length: 4.5, width: 3, guyRope: 0.5 });
  });

  it("bekommen ohne Namen Art und Nummer", () => {
    expect(zeltAus(eingabe, "g1", 3)?.name).toBe("Zelt rund 3");
    expect(zeltAus({ ...eingabe, art: "speichenrad" }, "g1", 1)?.name).toBe("Speichenrad 1");
  });
});
