import { describe, expect, it } from "vitest";
import { ENTLASTUNGEN, WAHLEN } from "@/neu/components/abstimmung/personen";
import { tagesordnung } from "@/neu/components/versammlung/stand";
import { jhvEinladung, letztesWahljahr, mitNeuemTermin, mitWahlen, satzungshinweis, wahlenFaellig } from "@/neu/components/versammlung/vorlage";

const TERMIN = { tag: "2027-04-17", uhrzeit: "20:00", ort: "https://discord.com/channels/1/2" };
const ABSENDER = { name: "Probe Person", amt: "1. Officiatus", verein: "Probeverein" };
const vorlage = jhvEinladung(TERMIN, ABSENDER);

describe("Einladung zur Jahreshauptversammlung", () => {
  it("nennt Termin, Ort und Absender", () => {
    expect(vorlage).toContain("📅 Am **17.04.2027** ab **20:00 Uhr**\n💬 In Discord – [Kanal beitreten](https://discord.com/channels/1/2)");
    expect(vorlage).toContain("**Probe Person**\n*1. Officiatus*\n*Probeverein*");
  });

  it("nennt jede Abstimmung unter ihrem Titel, damit das Protokoll sie zuordnet", () => {
    const punkte = tagesordnung(mitWahlen(vorlage, true));
    for (const a of [...ENTLASTUNGEN, ...WAHLEN]) expect(punkte).toContain(a.titel);
  });

  it("zieht einen geänderten Termin nach, eigene Zeilen nicht", () => {
    const neu = { ...TERMIN, tag: "2027-04-24", ort: "Bürgerhaus $& Wiesbaden" };
    expect(mitNeuemTermin(vorlage, TERMIN, neu)).toBe(jhvEinladung(neu, ABSENDER));
    const eigener = vorlage.replace("📅 Am", "Wir treffen uns am");
    expect(mitNeuemTermin(eigener, TERMIN, neu)).toBe(eigener);
  });
});

describe("Wahlen in der Tagesordnung", () => {
  it("stehen um die Entlastung des Vorstands und gehen spurlos wieder heraus", () => {
    const mit = mitWahlen(vorlage, true);
    const punkte = tagesordnung(mit);
    const stelle = punkte.indexOf("Entlastung des Vorstands");
    expect(punkte.slice(stelle - 2, stelle + 6)).toEqual([
      "Entlastung des Schatzmeisters", "Wahl des Wahlleiters und der Wahlhelfer", "Entlastung des Vorstands",
      "Wahl des 1. Officiatus", "Wahl des 2. Officiatus", "Wahl des Schatzmeisters", "Wahl der Beisitzer", "Wahl des Revisors",
    ]);
    expect([...mit.matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]))).toEqual(punkte.map((_, i) => i + 1));
    expect(mitWahlen(mit, true)).toBe(mit);
    expect(mitWahlen(mit, false)).toBe(vorlage);
  });

  it("kommen in einer eigenen Tagesordnung vor den Schluss und lassen Unterpunkte stehen", () => {
    const text = "1. Begrüßung\n2. Lager\n    - Zelt\n3. Schlusswort des Vorsitzenden";
    const mit = mitWahlen(text, true);
    expect(mit).toContain("2. Lager\n    - Zelt\n3. Wahl des Wahlleiters");
    expect(tagesordnung(mit).at(-1)).toBe("Schlusswort des Vorsitzenden");
    expect(mitWahlen(mit, false)).toBe(text);
  });

  it("lassen einen Text ohne Tagesordnung in Ruhe", () => {
    expect(mitWahlen("Kommt alle!", true)).toBe("Kommt alle!");
    expect(mitWahlen("", true)).toBe("");
  });
});

describe("Was die Satzung vorgibt", () => {
  const einladung = (title: string, punkt: string) => ({ title, content: `1. Begrüßung\n2. ${punkt}`, created_at: "2025-06-10T10:00:00Z" });

  it("erkennt das letzte Wahljahr und die abgelaufene Amtszeit", () => {
    const zuletzt = letztesWahljahr([einladung("JHV 2026", "Entlastung des Vorstands"), einladung("JHV 2025", "Neuwahl des Vorstands"), einladung("JHV 2023", "Neuwahl des Vorstands")]);
    expect(zuletzt).toBe(2025);
    expect(wahlenFaellig(2027, zuletzt)).toBe(true);
    expect(wahlenFaellig(2026, zuletzt)).toBe(false);
    expect(letztesWahljahr([einladung("Einladung", "Wahl des 1. Officiatus")])).toBe(2025);
    expect(wahlenFaellig(2027, letztesWahljahr([]))).toBe(false);
  });

  it("weist auf Einladungsfrist und April hin", () => {
    const heute = new Date(2027, 2, 20);
    expect(satzungshinweis("2027-04-17", heute)).toBe("");
    expect(satzungshinweis("2027-04-16", heute)).toContain("ab dem 17. April");
    expect(satzungshinweis("2027-06-01", heute)).toBe("Laut Satzung findet sie im April statt.");
  });
});
