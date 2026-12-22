import { describe, expect, it, vi } from "vitest";
import { render, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactElement, ReactNode } from "react";
import { Auftritte, Karten, Knopf, Logos } from "@/components/sitebuilder/bausteine";
import { Aktionskaesten } from "@/components/sitebuilder/bausteineStartseite";
import { Hinweiskasten } from "@/components/sitebuilder/Hinweiskasten";
import { useSiteMenu } from "@/hooks/useSiteMenu";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ order: () => Promise.resolve({ data: [], error: null }) }),
        order: () => Promise.resolve({ data: [], error: null }),
      }),
    }),
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
  },
}));

const SKRIPT = "javascript:alert(document.cookie)";

vi.mock("@/daten/website", async (original) => ({
  ...(await original<typeof import("@/daten/website")>()),
  ladeMenuezeilen: async () => [
    { id: "1", label: "Böse", page_id: null, href: SKRIPT, parent_id: null, sort_order: 1, is_visible: true, opens_new: false, area: "header" },
    { id: "2", label: "Kontakt", page_id: null, href: "/kontakt", parent_id: null, sort_order: 2, is_visible: true, opens_new: false, area: "header" },
  ],
  ladeSeitenadressen: async () => new Map(),
}));

/**
 * Die Bausteine und das Menü selbst: Steht als Ziel ein Skript, darf keine
 * Adresse daraus werden.
 */
function mitRahmen({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <MemoryRouter>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </MemoryRouter>
  );
}

function adressen(element: ReactElement): string[] {
  const { container } = render(element, { wrapper: mitRahmen });
  return [...container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
}

const ohneSkript = (hrefs: string[]) => hrefs.every((h) => !/script:/i.test(h));

describe("Bausteine mit einem Skript als Ziel", () => {
  it("Knopf", () => {
    expect(ohneSkript(adressen(<Knopf beschriftung="Los" ziel={SKRIPT} art="gefuellt" ausrichtung="links" />))).toBe(true);
  });

  it("Karten", () => {
    expect(ohneSkript(adressen(<Karten spalten="zwei" karten={[{ titel: "Eins", text: "", ziel: SKRIPT }]} />))).toBe(true);
  });

  it("Hinweiskasten", () => {
    expect(ohneSkript(adressen(<Hinweiskasten symbol="info" ueberschrift="Hinweis" inhalt="" knopf="Mehr" ziel={SKRIPT} />))).toBe(true);
  });

  it("Aktionskästen", () => {
    expect(ohneSkript(adressen(<Aktionskaesten kaesten={[{ titel: "Mit", text: "", knopf: "Los", ziel: SKRIPT }]} />))).toBe(true);
  });

  it("Auftritte", () => {
    expect(adressen(<Auftritte auftritte={[{ titel: "Fest", name: "Burgverein", ziel: SKRIPT }]} />)).toEqual([]);
  });

  it("Logos", () => {
    expect(adressen(<Logos logos={[{ bildSchluessel: "logo", name: "Verein", ziel: SKRIPT }]} groesse="mittel" />)).toEqual([]);
  });

  it("lässt gewöhnliche Ziele stehen", () => {
    expect(adressen(<Knopf beschriftung="Los" ziel="https://example.org" art="gefuellt" ausrichtung="links" />))
      .toContain("https://example.org");
    expect(adressen(<Karten spalten="zwei" karten={[{ titel: "Eins", text: "", ziel: "/kontakt" }]} />))
      .toContain("/kontakt");
  });
});

describe("Menü mit einem Skript als Adresse", () => {
  it("lässt den Punkt weg und behält die übrigen", async () => {
    const { result } = renderHook(() => useSiteMenu("header"), { wrapper: mitRahmen });
    await waitFor(() => expect(result.current.map((e) => e.label)).toEqual(["Kontakt"]));
  });
});
