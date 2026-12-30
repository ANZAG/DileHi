import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Bibliothekszugang from "@/components/bibliothek/Bibliothekszugang";
import BibliothekFreigabe from "@/pages/BibliothekFreigabe";
import { GAST_MERKER, oeffneFreigabe } from "@/daten/bibliothekFreigabe";
import { merker } from "@/lib/merker";

/** Wer mit und ohne Freigabelink in die Bibliothek kommt. */

const konto = { user: null as { id: string } | null, loading: false, hasPermission: () => false };
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => konto }));
vi.mock("@/hooks/useModule", () => ({ useModule: () => ({ data: undefined, isLoading: false }) }));
vi.mock("@/components/SEO", () => ({ default: () => null }));
vi.mock("@/daten/bibliothekFreigabe", async (original) => ({
  ...(await original<typeof import("@/daten/bibliothekFreigabe")>()),
  oeffneFreigabe: vi.fn(),
}));

function zeige(adresse: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <HelmetProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[adresse]}>
          <Routes>
            <Route path="/login" element={<p>Anmeldung</p>} />
            <Route path="/freigabe/:token" element={<BibliothekFreigabe />} />
            <Route path="/intern/bibliothek" element={<Bibliothekszugang><p>Alle Bände</p></Bibliothekszugang>} />
            <Route path="/intern/bibliothek/:band" element={<Bibliothekszugang><p>Ein Band</p></Bibliothekszugang>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

beforeEach(() => {
  konto.user = null;
  merker.setze(GAST_MERKER, null);
});
afterEach(() => vi.mocked(oeffneFreigabe).mockReset());

describe("Zugang zur Bibliothek", () => {
  it("ohne Konto und ohne Link zur Anmeldung", async () => {
    zeige("/intern/bibliothek");
    expect(await screen.findByText("Anmeldung")).toBeInTheDocument();
  });

  it("ein Link öffnet die Bibliothek und bleibt gemerkt", async () => {
    vi.mocked(oeffneFreigabe).mockResolvedValue({ presentation_id: null, expires_at: "2027-01-27T22:59:59Z" });
    zeige("/freigabe/abc");
    expect(await screen.findByText("Alle Bände")).toBeInTheDocument();
    expect(screen.getByText(/Du liest als Gast mit\. Dein Link gilt bis 27\.01\.2027/)).toBeInTheDocument();
    expect(merker.lies(GAST_MERKER)).toBe("abc");
  });

  it("ein Link für einen Band führt direkt dorthin", async () => {
    vi.mocked(oeffneFreigabe).mockResolvedValue({ presentation_id: "PI21", expires_at: null });
    zeige("/freigabe/abc");
    expect(await screen.findByText("Ein Band")).toBeInTheDocument();
  });

  it("ein abgelaufener Link sagt, dass er abgelaufen ist", async () => {
    vi.mocked(oeffneFreigabe).mockResolvedValue(null);
    zeige("/freigabe/abc");
    expect(await screen.findByText("Dieser Link gilt nicht mehr")).toBeInTheDocument();
    expect(merker.lies(GAST_MERKER)).toBeNull();
  });

  it("läuft er zwischendurch ab, erfährt der Gast das statt einer leeren Seite", async () => {
    merker.setze(GAST_MERKER, "abc");
    vi.mocked(oeffneFreigabe).mockResolvedValue(null);
    zeige("/intern/bibliothek");
    expect(await screen.findByText("Dieser Link gilt nicht mehr")).toBeInTheDocument();
  });

  it("wer sich anmeldet, liest mit seinem Konto weiter", async () => {
    merker.setze(GAST_MERKER, "abc");
    konto.user = { id: "1" };
    zeige("/intern/bibliothek");
    expect(await screen.findByText("Alle Bände")).toBeInTheDocument();
    expect(screen.queryByText(/als Gast/)).not.toBeInTheDocument();
    await waitFor(() => expect(merker.lies(GAST_MERKER)).toBeNull());
    expect(oeffneFreigabe).not.toHaveBeenCalled();
  });
});
