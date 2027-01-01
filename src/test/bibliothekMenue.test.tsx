import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import { MemoryRouter } from "react-router-dom";
import remarkGfm from "remark-gfm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Thema } from "@/lib/bibliothek";
import { spaltenBenennen } from "@/lib/tabellenspalten";
import { Inhaltsverzeichnis } from "@/neu/components/bibliothek/Inhaltsverzeichnis";
import { Seitengruppe } from "@/neu/components/bibliothek/Seitengruppe";
import { kurztitelAller } from "@/neu/hooks/useBuch";

/** Wege durch einen Band: Inhaltsverzeichnis, Reiter einer Seitengruppe und Tabellen am Handy. */

const seite = (id: string, title: string, parent_id: string | null = null) => ({ id, title, parent_id }) as Thema;

describe("Kurze Titel für die Reiter", () => {
  it("nimmt, was vor dem Doppelpunkt steht", () => {
    expect(kurztitelAller(["Schachbrett: Felder, Farben, Größe", "Mantel"])).toEqual(["Schachbrett", "Mantel"]);
  });
  it("kürzt lange Titel am Komma und ohne Klammern", () => {
    expect(kurztitelAller(["Zustand der Kleidung, Verschleiß und Flicken", "Beinlinge (caligae) und Fußlinge (pedules)", "Rock, Weste und Knöpfe"]))
      .toEqual(["Zustand der Kleidung", "Beinlinge und Fußlinge", "Rock, Weste und Knöpfe"]);
  });
  it("hält gleiche Anfänge auseinander", () => {
    expect(kurztitelAller(["Wurfzabel (Tricktrack): Brett, Zugrichtung", "Wurfzabel (Tricktrack): Kaiser, Puff"]))
      .toEqual(["Wurfzabel: Brett", "Wurfzabel: Kaiser"]);
  });
});

describe("Seitengruppe", () => {
  it("zeigt Überblick und Unterseiten und hebt die offene Seite hervor", () => {
    render(<MemoryRouter><Seitengruppe ueberblick={seite("T-a", "Ausrüstung im Überblick")} unterseiten={[seite("T-b", "Mantel", "T-a")]} offen="T-b" /></MemoryRouter>);
    expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual(["Überblick", "Mantel"]);
    expect(screen.getByRole("link", { current: "page" })).toHaveTextContent("Mantel");
  });
  it("bleibt weg, wenn es keine Unterseiten gibt", () => {
    const { container } = render(<MemoryRouter><Seitengruppe ueberblick={seite("T-a", "Region")} unterseiten={[]} offen="T-a" /></MemoryRouter>);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("Inhaltsverzeichnis", () => {
  beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
  it("klappt das Kapitel auf, in dem man liest, und auf Wunsch ein anderes", () => {
    const kapitel = [
      { nr: 1, titel: "Region", themen: [seite("T-r", "Der Main")] },
      { nr: 8, titel: "Ausrüstung", themen: [seite("T-a", "Im Überblick"), seite("T-b", "Mantel", "T-a")] },
    ];
    render(<MemoryRouter><Inhaltsverzeichnis id="T" kapitel={kapitel} aktiv={8} seite="T-b" onGewaehlt={() => {}} /></MemoryRouter>);
    expect(screen.getByRole("link", { current: "page" })).toHaveTextContent("Mantel");
    expect(screen.queryByText("Der Main")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Seiten von Kapitel 1" }));
    expect(within(screen.getAllByRole("list")[0]).getByText("Der Main")).toBeInTheDocument();
    expect(screen.queryByText("Mantel")).toBeNull();
  });
});

describe("Tabellen", () => {
  const html = (text: string) => renderToStaticMarkup(<ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[spaltenBenennen]}>{text}</ReactMarkdown>);
  it("nennt in jeder Zelle ihre Spalte und merkt breite Tabellen an", () => {
    const breit = html("| Stück | Menge | Wichtig | Seite |\n|---|---|---|---|\n| Brett | 1 | rot | [dort](/a) |");
    expect(breit).toContain('class="viele-spalten"');
    expect(breit).toContain('<td data-spalte="Menge">1</td>');
    expect(html("| A | B |\n|---|---|\n| 1 | 2 |")).not.toContain("viele-spalten");
  });
});
