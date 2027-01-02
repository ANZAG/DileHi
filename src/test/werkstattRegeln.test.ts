import { describe, expect, it } from "vitest";
import type { Antrag, Vorgang, Wahlquelle } from "@/daten/werkstatt";
import { absatzweise, kapitelbloecke } from "@/lib/bibliothekKapitel";
import { anteil, kurztitel, lage, liegtStill, liestGerade, mitProtokoll, passendeQuellen, pruefeAdresse, unveroeffentlicht, warumNicht, wortlaut, zeichenhinweis } from "@/lib/werkstatt";

/** Wer in der Bücherwerkstatt an der Reihe ist und was ein Antrag annimmt. */

const vorgang = (x: Partial<Vorgang>) => ({
  id: "v", kind: "book", title: "Am Tisch", status: "review", step: 0, requested_by: "anna", requester_name: "Anna", second_reader: null, reader_name: null,
  presentation_id: "TISCH", plate_id: null, chapters_done: 2, chapters_total: 10, chapters_passed: 1, open_question: false, involved: true, ...x,
}) as Vorgang;
const anna = { id: "anna", leitet: false };
const bernd = { id: "bernd", leitet: false };
const leitung = { id: "chef", leitet: true };

describe("Wer dran ist", () => {
  it("prüft der Antragsteller, entscheidet die Freigabe", () => {
    expect(lage(vorgang({}), anna).dran).toBe("Prüfen");
    expect(lage(vorgang({}), bernd).dran).toBeUndefined();
    expect(lage(vorgang({ status: "requested" }), leitung).dran).toBe("Entscheiden");
    expect(lage(vorgang({ status: "requested" }), anna).dran).toBeUndefined();
  });

  it("geht eine offene Rückfrage nur den Antragsteller an", () => {
    const v = vorgang({ status: "building", open_question: true });
    expect(lage(v, anna).dran).toBe("Antworten");
    expect(lage(v, leitung).dran).toBeUndefined();
  });

  it("liest gegen, wen der Antragsteller gewählt hat", () => {
    const v = vorgang({ status: "second_reading", second_reader: "bernd" });
    expect([anna, bernd, leitung].map((ich) => liestGerade(v, ich))).toEqual([false, true, false]);
  });

  it("übernimmt die Freigabe, wenn das Konto des Antragstellers gelöscht ist", () => {
    expect(liestGerade(vorgang({ requested_by: null }), leitung)).toBe(true);
    expect(liestGerade(vorgang({ requested_by: null }), bernd)).toBe(false);
  });

  it("gilt erst als fertig, wenn es zum Prüfen kommt", () => {
    expect(anteil(vorgang({ status: "building", chapters_done: 10 }))).toBe(0.9);
    expect(anteil(vorgang({}))).toBe(1);
  });

  it("gehört ein Buch erst nach dem Veröffentlichen ins Regal", () => {
    expect([...unveroeffentlicht([vorgang({}), vorgang({ presentation_id: "ALT", status: "published" })])]).toEqual(["TISCH"]);
  });
});

describe("Was ein Antrag annimmt", () => {
  it("schlägt Quellen zum Thema vor, den Titel vor dem Inhalt", () => {
    const quelle = (id: string, titel: string, inhalt = "", epoche = "mittelalter") => ({ id, titel, inhalt, epoche, ordner: "" }) as Wahlquelle;
    const quellen = [quelle("a", "Zelte"), quelle("b", "Küche", "Löffel aus Holz"), quelle("c", "Löffel und Messer"), quelle("d", "Löffel", "", "wk1")];
    expect(passendeQuellen(quellen, "Löffel", "mittelalter").map((q) => q.id)).toEqual(["c", "b"]);
    expect(passendeQuellen(quellen, "", null)).toEqual([]);
  });

  it("erkennt Internetadressen und macht aus allem anderen keine", () => {
    for (const gut of ["https://www.pinterest.de/x/", "museum-wiesbaden.de/a"]) expect(pruefeAdresse(gut), gut).toBeNull();
    for (const schlecht of ["javascript:alert(1)", "mein Buch", "file:///a.b"]) expect(pruefeAdresse(schlecht), schlecht).not.toBeNull();
    expect(mitProtokoll("javascript:alert(1)")).toMatch(/^https:/);
  });

  it("sagt bei OneNote, wie es doch geht", () => {
    expect(warumNicht({ name: "Lager.one", size: 1 })).toContain("als PDF");
    expect(warumNicht({ name: "Notizen.docx", size: 1 })).toBeNull();
    expect(warumNicht({ name: "programm.exe", size: 1 })).toContain("können wir nicht lesen");
    expect(warumNicht({ name: "buch.pdf", size: 60 * 1024 * 1024 })).toContain("50 MB");
  });
});

describe("Stellen im Text", () => {
  it("macht jeden Absatz für sich antippbar und lässt nichts weg", () => {
    const text = "Erster Absatz.\n\nZweiter\nmit Umbruch.\n\n- a\n- b\n\n### Zwischentitel\n\nDritter.";
    const bloecke = absatzweise(kapitelbloecke(text));
    expect(bloecke.map(wortlaut)).toEqual(["Erster Absatz.", "Zweiter mit Umbruch.", "- a - b", "Zwischentitel", "Dritter."]);
  });
});

describe("Ein 3D-Wunsch in eigenen Worten", () => {
  it("bekommt seine Überschrift aus der ersten Zeile, am Wortende gekürzt", () => {
    expect(kurztitel("  Öllampe aus Ton\nmit Henkel")).toBe("Öllampe aus Ton");
    const lang = kurztitel("Bitte alle bekannte Keramik und Löffel als 3D Modell erstellen, die wir für 1280 bis 1310 kennen");
    expect(lang).toBe("Bitte alle bekannte Keramik und Löffel als 3D Modell …");
    expect(kurztitel("x".repeat(200)).length).toBeLessThanOrEqual(90);
    expect(kurztitel("  ")).toBe("");
  });

  it("sagt erst, wie viel noch passt, wenn es knapp wird", () => {
    expect(zeichenhinweis(100, 4000)).toBeNull();
    expect(zeichenhinweis(3800, 4000)).toBe("Noch 200 Zeichen");
    expect(zeichenhinweis(90, 90)).toMatch(/voll/);
  });
});

it("liegt still, wenn lange kein Lauf daran gearbeitet hat", () => {
  const jetzt = Date.parse("2027-01-02T12:00:00Z");
  const v = (status: Antrag["status"], seit: string, worked_at: string | null = null) => ({ status, worked_at, dates: { [status]: seit } });
  expect(liegtStill(v("waiting", "2027-01-02T11:00:00Z"), jetzt)).toBe(true);
  expect(liegtStill(v("waiting", "2027-01-02T11:55:00Z"), jetzt)).toBe(false);
  expect(liegtStill(v("building", "2027-01-02T09:00:00Z", "2027-01-02T11:55:00Z"), jetzt)).toBe(false);
  expect(liegtStill(v("review", "2027-01-02T09:00:00Z"), jetzt)).toBe(false);
});
