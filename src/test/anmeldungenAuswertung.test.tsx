import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import EventFormEvaluation from "@/pages/intern/EventFormEvaluation";
import EvalResponsesTable from "@/components/evaluation/EvalResponsesTable";
import type { FormField } from "@/components/event-forms/types";

const felder = [
  { id: "f-allergie", label: "Allergien", type: "text", sort_order: 1, settings: {}, options: null },
  { id: "f-essen", label: "Ernährung", type: "text", sort_order: 2, settings: {}, options: null },
] as unknown as FormField[];

const anmeldung = (id: string, name: string, allergie: string) => ({
  id,
  form_id: "form-1",
  respondent_name: name,
  respondent_email: null,
  user_id: null,
  created_at: "2026-11-20T10:00:00",
  answers: [{ id: `${id}-a`, response_id: id, field_id: "f-allergie", value: allergie }],
});

const daten = vi.hoisted(() => ({ anmeldungen: [] as unknown[] }));

vi.mock("@/daten/veranstaltungen", () => ({
  ladeAnmeldungen: () => Promise.resolve(daten.anmeldungen),
  loescheAnmeldung: vi.fn(),
  ordneAnmeldungZu: vi.fn(),
  useFormular: () => ({ data: { id: "form-1", public_token: "tok", settings: {} }, isLoading: false }),
  useFormularFelder: () => ({ data: felder }),
  useVeranstaltung: () => ({ data: { id: "ev-1", title: "Winterlager", created_by: "nutzer-1" } }),
  veranstaltungSchluessel: { anmeldungen: (id?: string) => ["anmeldungen", id] },
}));
vi.mock("@/daten/mitglieder", () => ({
  ladeAlleZelte: () => Promise.resolve([]),
  mitgliedSchluessel: { alleZelte: () => ["zelte"] },
  useMitgliederverzeichnis: () => ({ data: [] }),
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "nutzer-1" }, hasPermission: () => true }),
}));
// Lageplan und Flächenrechner brauchen eine Zeichenfläche; ohne Modul bleiben sie weg.
vi.mock("@/hooks/useModule", () => ({
  useModule: () => ({ data: [{ key: "camp_logistics", active: false }] }),
  moduleOn: (m: { key: string; active: boolean }[] | undefined, key?: string) =>
    m?.find((x) => x.key === key)?.active ?? true,
}));
vi.mock("@/components/event-forms/formSettings", () => ({
  readFormSettings: () => ({}),
  useFormSettings: () => ({ mutate: vi.fn() }),
}));

function zeichneSeite() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/intern/veranstaltungen/ev-1/auswertung"]}>
        <Routes>
          <Route path="/intern/veranstaltungen/:eventId/auswertung" element={<EventFormEvaluation embedded />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  daten.anmeldungen = [];
});

/** Auswertung der Anmeldungen (pages/intern/EventFormEvaluation.tsx). */
describe("EventFormEvaluation", () => {
  it("zeigt vor der ersten Anmeldung in der Übersicht nur Verantwortliche und Links", async () => {
    zeichneSeite();
    // Jeder Reiter zeigt den Hinweis; sichtbar ist nur der in der Übersicht.
    const hinweise = await screen.findAllByText(/Noch keine Anmeldungen\. Sobald die ersten eingehen/);
    expect(hinweise.filter((h) => h.checkVisibility?.() ?? !h.closest("[hidden]"))).toHaveLength(1);
    expect(screen.getByRole("tab", { name: "Übersicht" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Verantwortliche" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Links" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /CSV/ })).toBeNull();
  });

  it("verteilt die Auswertung auf flache Reiter und nennt nur echte Allergien", async () => {
    daten.anmeldungen = [anmeldung("r1", "Anna", "Nüsse"), anmeldung("r2", "Ben", "–")];
    zeichneSeite();

    expect(await screen.findByText(/Eine Person nennt Allergien/)).toBeVisible();
    const teilnehmende = screen.getByRole("tab", { name: /Teilnehmende/ });
    expect(teilnehmende).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("button", { name: "Als Tabelle herunterladen (CSV)", hidden: true })).not.toBeVisible();

    fireEvent.click(teilnehmende);
    expect(teilnehmende).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Als Tabelle herunterladen (CSV)" })).toBeVisible();

    // Pfeiltaste nach rechts: nächster Reiter, und der Fokus wandert mit.
    fireEvent.keyDown(teilnehmende, { key: "ArrowRight" });
    const versorgung = screen.getByRole("tab", { name: "Versorgung & Lager" });
    expect(versorgung).toHaveAttribute("aria-selected", "true");
    expect(versorgung).toHaveFocus();
  });
});

/** Anmeldungen als Karten am Handy (components/evaluation/EvalResponsesTable.tsx). */
describe("EvalResponsesTable", () => {
  it("bietet neben der Tabelle aufklappbare Karten mit allen Antworten", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <EvalResponsesTable fields={felder} responses={[anmeldung("r1", "Anna", "Nüsse")] as never} canDelete onDelete={() => {}} />
      </QueryClientProvider>,
    );
    const karten = screen.getAllByRole("listitem");
    expect(karten).toHaveLength(1);
    const kopf = within(karten[0]).getByRole("button", { expanded: false });
    fireEvent.click(kopf);
    expect(kopf).toHaveAttribute("aria-expanded", "true");
    const karte = within(karten[0]);
    expect(karte.getByText("Allergien").tagName).toBe("DT");
    expect(karte.getByText("Nüsse").tagName).toBe("DD");
    expect(karte.getByRole("button", { name: "Anmeldung von Anna löschen" })).toBeInTheDocument();
    // Die Tabelle bleibt für breitere Bildschirme im Dokument.
    expect(screen.getByRole("table")).toBeInTheDocument();
  });
});
