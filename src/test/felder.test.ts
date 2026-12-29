import { describe, expect, it } from "vitest";
import { speichereFelder } from "@/daten/felder";
import type { FormField } from "@/lib/formularfelder";
import { datenbank, filterVon } from "./hilfe/nachbau";

const feld = (id: string, label: string): FormField => ({
  id, type: "text", label, description: null, required: false, sort_order: 99, options: [], settings: {},
});

describe("Die Felder eines Baukastens speichern", () => {
  it("schreibt alle in einem Aufruf, nummeriert nach der Reihenfolge im Entwurf, und löscht danach, was fehlt", async () => {
    const aufrufe = datenbank();
    await speichereFelder("event_form_fields", ["a", "b", "c"], [feld("c", "Zelt"), feld("new-7", "Anreise"), feld("a", "Name")], {
      zusatz: { form_id: "form" },
    });
    expect(aufrufe.map((a) => a.was)).toEqual(["upsert event_form_fields", "delete event_form_fields"]);
    expect(aufrufe[0].wert).toMatchObject([
      { id: "c", form_id: "form", sort_order: 10 },
      { id: "7", form_id: "form", sort_order: 20 },
      { id: "a", form_id: "form", sort_order: 30 },
    ]);
    expect(filterVon(aufrufe[1])).toEqual(['id in ["b"]']);
  });

  it("rührt die Kopplung an Spalten und Bereiche nicht an", async () => {
    const aufrufe = datenbank();
    await speichereFelder("application_fields", ["kern"], [feld("kern", "Vorname"), feld("new-1", "Woher kennst du uns?")]);
    for (const zeile of aufrufe[0].wert as object[]) expect(zeile).not.toHaveProperty("column_name");
  });

  it("stellt eigene Felder hinter die fertigen Bereiche", async () => {
    const aufrufe = datenbank();
    await speichereFelder("profile_fields", [], [feld("new-1", "Spitzname")], { ab: 1000 });
    expect(aufrufe[0].wert).toMatchObject([{ sort_order: 1010 }]);
  });

  it("löscht nichts, wenn das Speichern scheitert", async () => {
    const aufrufe = datenbank({ "upsert event_form_fields": { error: { message: "verboten" } } });
    await expect(speichereFelder("event_form_fields", ["weg"], [feld("a", "Name")])).rejects.toMatchObject({ message: "verboten" });
    expect(aufrufe.map((a) => a.was)).toEqual(["upsert event_form_fields"]);
  });
});
