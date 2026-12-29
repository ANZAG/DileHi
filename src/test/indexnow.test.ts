// @vitest-environment node
import { describe, expect, it } from "vitest";
// @ts-expect-error -- Bauskript ohne Typangaben
import { geaenderteAdressen, meldung, onlineStand, pruefsumme, schluesselVon } from "../../scripts/indexnow.mjs";

/**
 * IndexNow: geänderte Seiten nach dem Hochladen an Bing & Co. melden.
 */
describe("IndexNow", () => {
  it("leitet den Schlüssel fest aus der Website-Adresse ab", () => {
    const a = schluesselVon("https://dilehi.de");
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(schluesselVon("https://dilehi.de/")).toBe(a);
    expect(schluesselVon("https://example.org")).not.toBe(a);
    expect(schluesselVon("")).toBe("");
  });

  it("zählt neue Programmteile und den Vorabstand nicht als Änderung", () => {
    const seite = (js: string, vorab: string, text: string) =>
      `<head><script type="application/json" id="vorab">{"bilder":${vorab}}</script><script type="module" src="/assets/${js}"></script>`
      + `<link rel="modulepreload" crossorigin href="/assets/x-${js}"></head><body><p>${text}</p></body>`;
    expect(pruefsumme(seite("index-AAAA.js", "{}", "Text"))).toBe(pruefsumme(seite("index-BBBB.js", '{"neu":1}', "Text")));
    expect(pruefsumme(seite("index-AAAA.js", "{}", "Text"))).not.toBe(pruefsumme(seite("index-AAAA.js", "{}", "Neuer Text")));
  });

  it("meldet neue und geänderte Adressen, ohne Stand alle", () => {
    const neu = { "https://x.de/": "1", "https://x.de/verein": "2", "https://x.de/en": "3" };
    expect(geaenderteAdressen(neu, { "https://x.de/": "1", "https://x.de/verein": "alt" })).toEqual(["https://x.de/en", "https://x.de/verein"]);
    expect(geaenderteAdressen(neu, null)).toHaveLength(3);
  });

  it("setzt bei unerreichbarer Seite aus, statt alles zu melden", async () => {
    const antwort = (status: number, body = "{}") => async () => new Response(body, { status });
    expect(await onlineStand("https://x.de", antwort(404))).toBeNull();
    expect(await onlineStand("https://x.de", antwort(401))).toBeUndefined();
    expect(await onlineStand("https://x.de", async () => { throw new Error("weg"); })).toBeUndefined();
    expect(await onlineStand("https://x.de", antwort(200, '{"https://x.de/":"1"}'))).toEqual({ "https://x.de/": "1" });
  });

  it("schickt nur Adressen der eigenen Domain", () => {
    const m = meldung({ basis: "https://x.de", schluessel: "abc", adressen: ["https://x.de/", "https://x.de/verein", "https://y.de/"] });
    expect(m).toEqual({
      host: "x.de", key: "abc", keyLocation: "https://x.de/abc.txt",
      urlList: ["https://x.de/", "https://x.de/verein"],
    });
  });
});
