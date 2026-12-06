import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LESEBREITE, REIHE, REIHE_BUENDIG, SEITE, SPALTE, ZWEISPALTIG } from "@/lib/layout";
import { erscheinungsbildQuelltext } from "./hilfe/erscheinungsbild";

const seiten = readdirSync("src/pages/intern")
  .filter((f) => f.endsWith(".tsx"))
  .map((f) => ({ name: f, inhalt: readFileSync(`src/pages/intern/${f}`, "utf-8") }));

describe("Seitenbreiten", () => {
  it("kennt genau eine Breite", () => {
    expect(SEITE).toContain("max-w-");
  });

  it("hält lange Fliesstexte trotzdem lesbar", () => {
    // Der Rahmen ist fuer alle gleich, sonst springt er beim Seitenwechsel.
    // Ein Forumsbeitrag ueber die volle Breite waere aber unlesbar, also
    // begrenzt der Text sich selbst.
    const beitrag = readFileSync("src/components/forum/PostBody.tsx", "utf-8");
    expect(beitrag).toContain(LESEBREITE.replace("max-w-", "max-w-"));
    expect(beitrag).not.toContain("max-w-none");
  });

  it("findet die Seiten überhaupt", () => {
    // Schützt vor dem stillen Gegenteil: Wenn der Ordner einmal anders heisst,
    // liefe die Prüfung unten über eine leere Liste und wäre grün.
    expect(seiten.length).toBeGreaterThan(10);
  });

  it("lässt keine Seite ihre eigene Breite erfinden", () => {
    // Sonst springt der Inhalt beim Seitenwechsel.
    //
    // Ausgenommen sind die schmalen Platzhalter („Lade …“, „nicht gefunden“),
    // die mittig auf leerer Seite stehen und keine Inhaltsbreite brauchen.
    const abweichend = seiten.flatMap((s) =>
      [...s.inhalt.matchAll(/className="container [^"]*max-w-[^"]*"/g)]
        .map((m) => `${s.name}: ${m[0]}`)
        .filter((z) => !z.includes("text-center"))
    );
    expect(abweichend).toEqual([]);
  });

  it("benutzt die Breiten aus einer Datei", () => {
    const mitContainer = seiten.filter((s) => s.inhalt.includes("className={SEITE"));
    expect(mitContainer.length).toBeGreaterThan(10);
    for (const s of mitContainer) {
      expect(s.inhalt).toContain('from "@/lib/layout"');
    }
  });
});

describe("Das Profil nutzt die Breite", () => {
  const profil = readFileSync("src/pages/intern/Profile.tsx", "utf-8");

  it("stellt die Kästen ab dem grossen Bildschirm zweispaltig", () => {
    expect(profil).toContain("className={REIHE}");
    expect(REIHE).toContain("lg:grid-cols-2");
    expect(SPALTE).toContain("flex-col");
    // Unterhalb von `lg` laufen die Spalten untereinander, mit Abstand.
    expect(REIHE).toContain("space-y-6");
  });

  it("vergibt die Spalten selbst statt sie ausgleichen zu lassen", () => {
    // `columns` verteilt nach Höhe; welcher Kasten links steht, liesse sich
    // dann nicht bestimmen – und die Kanten träfen sich nirgends.
    expect(profil).not.toContain("ZWEISPALTIG");
  });

  it("lässt die obere Reihe auf einer Linie enden", () => {
    // Persönliche Daten links, Mitgliederkarte und Benachrichtigungen rechts:
    // Der Unterschied ist klein genug, dass der letzte Kasten ihn aufnimmt.
    expect(profil).toContain("className={REIHE_BUENDIG}");
    expect(REIHE_BUENDIG).not.toContain("items-start");
    expect(profil).toContain("lg:flex-1");
  });

  it("beginnt mit den persönlichen Daten und endet bei der Mitgliedschaft", () => {
    // Die Reihenfolge im Quelltext ist die Reihenfolge auf dem Handy: oben,
    // was man oft ändert, unten die gesperrten Felder.
    //
    // Gesucht wird nach den Ankern, nicht nach den Überschriften: Die heissen
    // je nach Organisationsform verschieden („Mitgliedschaft“ oder „Dabei
    // sein"), die Anker nicht — an ihnen hängen auch die Touren.
    const reihenfolge = [
      ">Deine Angaben</h2>",
      'data-tour="profil-daten"',
      'data-tour="profil-mitgliedschaft"',
      ">Sofort gespeichert</h2>",
      'data-tour="profil-zelte"',
      ">Zugang und Unterlagen</h2>",
    ];
    const stellen = reihenfolge.map((t) => profil.indexOf(t));
    expect(stellen.every((i) => i > 0)).toBe(true);
    expect([...stellen].sort((a, b) => a - b)).toEqual(stellen);
  });

  it("trennt die Kästen, die der Knopf schreibt, von denen, die sofort gelten", () => {
    // Beide Arten standen vorher gemischt in einer Spalte; man sah einem
    // Kasten nicht an, welcher er ist.
    const sofort = profil.indexOf(">Sofort gespeichert</h2>");
    for (const kasten of ["<MeineNachweise />", "<MeineEinwilligungen />", "<PersonaEditor />"]) {
      expect(profil.indexOf(kasten)).toBeGreaterThan(sofort);
    }
    // Die Überschrift darf nicht allein stehen, wenn der Verein alle vier
    // Module abgeschaltet hat.
    expect(profil).toContain("{sofortGruppe && (");
  });

  it("lässt E-Mail und Passwort nicht im Profil stehen", () => {
    // Zugangsdaten sind keine Mitgliedsdaten: eigene Seite, eigener Knopf.
    expect(profil).not.toContain('id="profile-new-password"');
    expect(profil).toContain('to="/intern/konto"');
    const konto = readFileSync("src/pages/intern/Konto.tsx", "utf-8");
    expect(konto).toContain('id="konto-neues-passwort"');
  });
});

describe("Zwei Spalten aus Kästen", () => {
  it("geben jedem Kasten Abstand, nicht nur dem ersten", () => {
    // `lg:space-y-0` setzt in Tailwind auch den unteren Rand auf null und
    // gewinnt mit dem längeren Selektor gegen `[&>*]:mb-6`. Dann kleben alle
    // Kästen ab dem zweiten aneinander.
    expect(ZWEISPALTIG).toContain("lg:[&>*]:mb-6");
    expect(ZWEISPALTIG.split(" ")).not.toContain("lg:space-y-0");

    const erscheinungsbild = erscheinungsbildQuelltext();
    expect(erscheinungsbild).toContain("className={ZWEISPALTIG}");
    const selbstGebaut = [...seiten.map((x) => x.inhalt), erscheinungsbild]
      .filter((inhalt) => inhalt.includes("lg:space-y-0 lg:columns-2"));
    expect(selbstGebaut).toEqual([]);
  });
});
