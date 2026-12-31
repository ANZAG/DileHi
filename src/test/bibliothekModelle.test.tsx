import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Modellknopf } from "@/components/bibliothek/Modellknopf";
import { GAST_MERKER } from "@/daten/bibliothekFreigabe";
import { modelleVon, type Bild } from "@/lib/bibliothek";
import { invokeFunction } from "@/lib/functionError";
import { merker } from "@/lib/merker";
import { zeigeModell } from "@/lib/modellszene";

/** 3D-Modelle ansehen – ohne WebGL, das es im Test nicht gibt. */

vi.mock("@/lib/functionError", () => ({ invokeFunction: vi.fn() }));
vi.mock("@/lib/modellszene", () => ({ zeigeModell: vi.fn() }));

const szene = { drehen: vi.fn(), zoomen: vi.fn(), zuruecksetzen: vi.fn(), schliessen: vi.fn() };
const MODELLE = [{ pfad: "TST/T1_m1.glb", titel: "Offen" }, { pfad: "TST/T1_m2.glb", titel: "Zu" }];

const zeige = (modelle = MODELLE) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
    <Modellknopf modelle={modelle} titel="Zirkel" />
  </QueryClientProvider>,
);
const oeffnen = () => fireEvent.click(screen.getByRole("button", { name: "In 3D ansehen" }));

beforeEach(() => {
  vi.clearAllMocks();
  merker.setze(GAST_MERKER, null);
  vi.mocked(invokeFunction).mockImplementation(async () => ({ arrayBuffer: async () => new ArrayBuffer(4) }));
  vi.mocked(zeigeModell).mockResolvedValue(szene);
});

describe("welche Modelle eine Tafel zeigt", () => {
  const verzeichnet = new Map<string, Bild>([["TST/T1_m2.glb", { path: "TST/T1_m2.glb", width: null, height: null }]]);

  it("nur die, deren Datei der Person offensteht", () => {
    const models = [{ datei: "T1_m1.glb", titel: "Offen" }, { datei: "T1_m2.glb", titel: "Zu" }];
    expect(modelleVon({ presentation_id: "TST", models }, verzeichnet)).toEqual([MODELLE[1]]);
  });

  it("ohne Modell gibt es keinen Knopf", () => {
    zeige([]);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("ein Modell ansehen", () => {
  it("lädt erst auf Antippen, wechselt zwischen Fassungen und räumt auf", async () => {
    zeige();
    expect(invokeFunction).not.toHaveBeenCalled();
    oeffnen();
    await waitFor(() => expect(zeigeModell).toHaveBeenCalledTimes(1));
    expect(invokeFunction).toHaveBeenLastCalledWith("library-files", { body: { action: "modell", path: "TST/T1_m1.glb" } });

    fireEvent.click(screen.getByRole("button", { name: "Zu" }));
    await waitFor(() => expect(zeigeModell).toHaveBeenCalledTimes(2));
    expect(invokeFunction).toHaveBeenLastCalledWith("library-files", { body: { action: "modell", path: "TST/T1_m2.glb" } });
    expect(szene.schliessen).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Offen" }));
    await waitFor(() => expect(zeigeModell).toHaveBeenCalledTimes(3));
    expect(invokeFunction).toHaveBeenCalledTimes(2);
  });

  it("lässt sich mit Tasten und Knöpfen bedienen", async () => {
    zeige([MODELLE[0]]);
    oeffnen();
    const zuruecksetzen = await screen.findByRole("button", { name: "Ansicht zurücksetzen" });
    await waitFor(() => expect(zuruecksetzen).toBeEnabled());
    fireEvent.click(zuruecksetzen);
    expect(szene.zuruecksetzen).toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("img"), { key: "ArrowRight" });
    expect(szene.drehen).toHaveBeenCalledWith(15, 0);
    fireEvent.keyDown(screen.getByRole("img"), { key: "+" });
    expect(szene.zoomen).toHaveBeenCalledWith("naeher");
    expect(screen.queryByRole("group", { name: "Modell wählen" })).not.toBeInTheDocument();
  });

  it("schickt als Gast den Freigabelink mit", async () => {
    merker.setze(GAST_MERKER, "abc");
    zeige([MODELLE[0]]);
    oeffnen();
    await waitFor(() => expect(invokeFunction).toHaveBeenCalledWith("library-files", {
      body: { action: "modell", path: "TST/T1_m1.glb", share: "abc" },
    }));
  });

  it("sagt, wenn das Laden oder das Anzeigen scheitert", async () => {
    vi.mocked(invokeFunction).mockRejectedValue(new Error("Dieses 3D-Modell gibt es hier nicht."));
    const { unmount } = zeige([MODELLE[0]]);
    oeffnen();
    expect(await screen.findByText(/konnte nicht geladen werden/)).toBeInTheDocument();
    unmount();

    vi.mocked(invokeFunction).mockImplementation(async () => ({ arrayBuffer: async () => new ArrayBuffer(4) }));
    vi.mocked(zeigeModell).mockRejectedValue(new Error("kein WebGL"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    zeige([MODELLE[0]]);
    oeffnen();
    expect(await screen.findByText(/Das Modell lässt sich hier nicht anzeigen/)).toBeInTheDocument();
  });
});
