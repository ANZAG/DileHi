import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { pfadZu, rechtLesbar } from "@/lib/seitenpfad";

vi.mock("@/daten/rollen", () => ({
  rollenSchluessel: { rechtekatalog: () => ["rollen", "rechtekatalog"] },
  ladeRechtekatalog: async () => [{ key: "admin.access", label: "Verwaltungsbereich öffnen", category: "Allgemein" }],
}));

function zeige(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Der gemeinsame Kopf der Seiten im Mitgliederbereich (components/intern/Seitenkopf.tsx). */
describe("Seitenkopf", () => {
  it("setzt den Mitgliederbereich vorne an und den Titel als aktuelle Seite", () => {
    const { pfad, eltern } = pfadZu([{ label: "Forum", to: "/intern/forum" }], "Allgemeines");
    expect(pfad.map((k) => k.label)).toEqual(["Mitgliederbereich", "Forum", "Allgemeines"]);
    expect(eltern).toEqual({ label: "Forum", to: "/intern/forum" });
  });

  it("nimmt eine Krume ohne Ziel als aktuelle Seite und hängt den Titel nicht doppelt an", () => {
    const { pfad, eltern } = pfadZu([{ label: "Forum", to: "/intern/forum" }, { label: "Ungelesen" }], "Forum");
    expect(pfad.map((k) => k.label)).toEqual(["Mitgliederbereich", "Forum", "Ungelesen"]);
    expect(eltern?.to).toBe("/intern/forum");
  });

  it("führt ohne Krumen zurück in den Mitgliederbereich", () => {
    expect(pfadZu([], "Profil").eltern?.to).toBe("/intern");
  });

  it("lässt für Gäste den Mitgliederbereich weg", () => {
    const { pfad, eltern } = pfadZu([{ label: "Wissensbibliothek", to: "/intern/bibliothek" }, { label: "PI21" }], "Pioniere", true);
    expect(pfad.map((k) => k.label)).toEqual(["Wissensbibliothek", "PI21"]);
    expect(eltern?.to).toBe("/intern/bibliothek");
    expect(pfadZu([{ label: "Wissensbibliothek" }], "Wissensbibliothek", true).eltern).toBeUndefined();
  });

  it("hat genau eine Überschrift erster Ordnung und darüber den Weg eine Ebene zurück", () => {
    zeige(<Seitenkopf krumen={[{ label: "Forum", to: "/intern/forum" }]} titel="Allgemeines" untertitel="Für alles" />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Allgemeines");
    expect(screen.getByRole("link", { name: "Forum" })).toHaveAttribute("href", "/intern/forum");
    expect(screen.getByText("Für alles")).toBeInTheDocument();
  });

  it("zeigt die Hauptaktion, zwei Symbole und sammelt den Rest hinter „Mehr“", () => {
    const ordner = vi.fn();
    zeige(
      <Seitenkopf
        titel="Quellensammlung"
        aktion={<button type="button">Quelle hinzufügen</button>}
        weitere={[{ label: "Aktualisieren" }, { label: "Herunterladen" }, { label: "Ordner anlegen", onSelect: ordner }, { label: "Buch scannen", to: "/intern/quellen/scannen" }]}
      />,
    );
    expect(screen.getByRole("button", { name: "Quelle hinzufügen" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Aktualisieren" })).toBeInTheDocument();
    expect(screen.queryByText("Ordner anlegen")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Mehr/ }));
    expect(screen.getByRole("link", { name: /Buch scannen/ })).toHaveAttribute("href", "/intern/quellen/scannen");
    fireEvent.click(screen.getByRole("button", { name: /Ordner anlegen/ }));
    expect(ordner).toHaveBeenCalledOnce();
  });

  it("sagt mit dem Namen aus dem Katalog, welches Recht fehlt", async () => {
    zeige(<Seitenkopf titel="Kein Zugang" aktion={<button type="button">Anlegen</button>} fehlendesRecht="admin.access" />);
    expect(await screen.findByText(/fehlt dir das Recht „Verwaltungsbereich öffnen“\. Wende dich an den Vorstand\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Zum Mitgliederbereich" })).toHaveAttribute("href", "/intern");
    expect(screen.queryByRole("button", { name: "Anlegen" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("nennt mehrere Rechte mit „oder“ und schreibt unbekannte lesbar", async () => {
    zeige(<Seitenkopf titel="Seite" fehlendesRecht={["admin.access", "site.layout_edit"]} />);
    expect(await screen.findByText(/„Verwaltungsbereich öffnen“ oder „site layout edit“/)).toBeInTheDocument();
    expect(rechtLesbar("site.content_edit")).toBe("site content edit");
  });
});
