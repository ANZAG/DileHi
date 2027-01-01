import { describe, expect, it } from "vitest";
import { satzFuer } from "@/neu/components/kasse/beitragssatz";
import { ergebnisInWorten, protokollblatt, tagesordnung } from "@/neu/components/versammlung/stand";

const zeile = (candidate_name: string, vote_count: number) => ({ candidate_name, vote_count });

describe("Protokoll einer Versammlung", () => {
  it("liest die Tagesordnung aus den nummerierten Zeilen der Einladung", () => {
    expect(tagesordnung("Hallo,\n\n1. Begrüßung\n2. Kassenbericht \n\nBis dann")).toEqual(["Begrüßung", "Kassenbericht"]);
  });

  it("nimmt Abstimmungen auf, die nicht auf der Tagesordnung stehen", () => {
    const blatt = protokollblatt({
      termin: { title: "Mitgliederversammlung", start_date: "2027-02-17T18:00:00Z", location: null },
      tagesordnung: ["Begrüßung"], eroeffnung: ["13 von 14 Stimmen sind da"], texte: {},
      wahlen: [{ titel: "Neues Zelt?", begruendung: null, ergebnis: "Angenommen. Ja 9, Nein 2" }],
    });
    expect(blatt.items.map((p) => p.titel)).toEqual(["Begrüßung", "Neues Zelt?"]);
    expect(blatt.items[1].bekannt).toContain("Angenommen. Ja 9, Nein 2");
  });

  it("zählt Enthaltungen bei der Mehrheit nicht mit", () => {
    expect(ergebnisInWorten([zeile("Anna", 4), zeile("Bert", 3), zeile("Enthaltung", 6)], true)).toMatch(/^Gewählt ist Anna\./);
    expect(ergebnisInWorten([zeile("Anna", 3), zeile("Bert", 3)], true)).toMatch(/^Niemand hat die Mehrheit\./);
  });

  it("lehnt bei Stimmengleichheit ab", () => {
    expect(ergebnisInWorten([zeile("Ja", 5), zeile("Nein", 5)])).toMatch(/^Abgelehnt\./);
  });
});

describe("Beitragssatz eines Jahres", () => {
  const satz = (year: number, category: string, amount: number) => ({ id: category, year, category, amount, updated_at: "", updated_by: null });

  it("fällt ohne eigenen Satz der Mitgliedsart auf den ersten des Jahres zurück", () => {
    const saetze = [satz(2026, "aktiv", 36), satz(2026, "student", 18)];
    expect(satzFuer(saetze, 2026, "student")).toBe(18);
    expect(satzFuer(saetze, 2026, "neu")).toBe(36);
  });

  it("unterscheidet kein Satz von einem Satz über null", () => {
    expect(satzFuer([satz(2026, "aktiv", 0)], 2026, "aktiv")).toBe(0);
    expect(satzFuer([], 2027, "aktiv")).toBeNull();
  });
});
