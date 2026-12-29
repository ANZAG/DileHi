// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error -- Bauskript ohne Typangaben
import { MIT_JS, mitVorab, seitenDokument } from "../../scripts/vorabSeiten.mjs";

/**
 * Die Content-Security-Policy in public/.htaccess lässt nur Skripte von der
 * eigenen Adresse zu. Was das HTML selbst an Skripten enthält, muss sie kennen –
 * sonst bliebe es auf der Website stumm liegen, ohne dass der Bau scheitert.
 */

const regel = /Header set Content-Security-Policy "([^"]+)"/.exec(readFileSync("public/.htaccess", "utf-8"))?.[1] ?? "";
const skripte = /script-src ([^;]+)/.exec(regel)?.[1].split(" ") ?? [];

describe("Skriptsperre der Website", () => {
  it("erlaubt eigene Dateien und das eine eingebettete Skript, sonst nichts", () => {
    const summe = createHash("sha256").update(MIT_JS).digest("base64");
    expect(skripte).toEqual(["'self'", "'wasm-unsafe-eval'", `'sha256-${summe}'`]);
  });

  it("die gebauten Seiten enthalten kein weiteres eingebettetes Skript", () => {
    const vorlage = mitVorab(readFileSync("index.html", "utf-8"), { branding: { org_name: "Beispiel" } });
    const seite = { slug: "verein", title: "Über uns", content: { content: [] }, seo_type: "ueber_uns", noindex: false };
    const html = seitenDokument(vorlage, { seite, marke: { org_name: "Beispiel", website_url: "https://example.org" }, menue: { zeilen: [], seiten: {} }, bilder: {} });
    const eingebettet = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
      .filter(([, angaben]) => !/\bsrc=|type="application\/(ld\+)?json"/.test(angaben))
      .map(([, , inhalt]) => inhalt);
    expect(eingebettet).toEqual([MIT_JS]);
    expect(html).not.toMatch(/\son[a-z]+="/);
  });
});
