import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

/**
 * Bildadressen: die Vorschau aus der eigenen Ablage, die ganze Datei nur, wenn
 * sie gebraucht wird, und die nächste Seite nach den Bildern der offenen.
 */

const aufruf = vi.hoisted(() => vi.fn());
vi.mock("@/lib/functionError", () => ({ invokeFunction: aufruf }));
vi.mock("@/daten/bibliothekFreigabe", () => ({ gastSchluessel: async () => null }));
vi.mock("@/hooks/useBibliothekFreigabe", () => ({ useGastzugang: () => ({}) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ hasPermission: () => true }) }));

import { useAdressenVoraus, useBildAdresse } from "@/hooks/useBibliothek";

interface Frage { paths: string[]; nur?: string }
const gefragt = () => aufruf.mock.calls.map(([, { body }]: [string, { body: Frage }]) => `${body.nur ?? "ganz"}: ${body.paths.join(" ")}`);
const warten = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** Bilder, die es nur in SharePoint gibt. */
let ohneVorschau: string[];

beforeEach(() => {
  vi.useFakeTimers();
  ohneVorschau = [];
  aufruf.mockReset().mockImplementation(async (_name: string, { body: { paths, nur } }: { body: Frage }) => {
    // SharePoint braucht länger als die eigene Ablage.
    if (!nur) await new Promise((f) => setTimeout(f, 500));
    const klein = (p: string) => (ohneVorschau.includes(p) ? null : `https://klein/${p}`);
    return { urls: Object.fromEntries(paths.filter((p) => !nur || klein(p))
      .map((p) => [p, { full: nur ? null : `https://voll/${p}`, preview: klein(p) }])) };
  });
});
afterEach(() => vi.useRealTimers());

interface Anzeige { bild: string; voraus?: string[]; gross?: "vorschau" | "ganz" }
const seite = (groesse: "vorschau" | "ganz", anfang: Anzeige) => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(({ bild, voraus = [], gross = groesse }: Anzeige) => {
    useAdressenVoraus(voraus);
    return useBildAdresse(bild, gross);
  }, { wrapper, initialProps: anfang });
};

it("fragt für eine Vorschau nicht bei SharePoint, erst wenn jemand das Bild öffnet", async () => {
  const { result, rerender } = seite("vorschau", { bild: "a.jpg" });
  await warten(1000);
  expect(result.current).toEqual({ preview: "https://klein/a.jpg", full: null });
  expect(gefragt()).toEqual(["vorschau: a.jpg"]);

  rerender({ bild: "a.jpg", gross: "ganz" });
  await warten(1000);
  expect(result.current).toEqual({ preview: "https://klein/a.jpg", full: "https://voll/a.jpg" });
  expect(gefragt()).toEqual(["vorschau: a.jpg", "ganz: a.jpg"]);
});

it("zeigt die Vorschau schon, während die Adresse der ganzen Datei noch fehlt", async () => {
  const { result } = seite("ganz", { bild: "a.jpg" });
  await warten(100);
  expect(result.current).toEqual({ preview: "https://klein/a.jpg", full: null });
  await warten(1000);
  expect(result.current?.full).toBe("https://voll/a.jpg");
});

it("nimmt das Bild aus SharePoint, solange es keine Vorschau gibt", async () => {
  ohneVorschau = ["neu.jpg"];
  const { result } = seite("vorschau", { bild: "neu.jpg" });
  await warten(100);
  await warten(1000);
  expect(result.current).toEqual({ preview: null, full: "https://voll/neu.jpg" });
});

it("holt erst die eigenen Bilder, dann die der nächsten Seite, und fragt dort nicht noch einmal", async () => {
  const { result, rerender } = seite("vorschau", { bild: "a.jpg", voraus: ["b.jpg", "c.jpg"] });
  await warten(100);
  expect(gefragt()).toEqual(["vorschau: a.jpg"]);
  await warten(1000);
  expect(gefragt()).toEqual(["vorschau: a.jpg", "vorschau: b.jpg c.jpg"]);

  rerender({ bild: "b.jpg" });
  expect(result.current?.preview).toBe("https://klein/b.jpg");
  await warten(1000);
  expect(gefragt()).toHaveLength(2);
});

it("fragt für die nächste Seite nicht, wenn vorher weitergeblättert wird", async () => {
  const { rerender } = seite("vorschau", { bild: "a.jpg", voraus: ["b.jpg", "c.jpg"] });
  await warten(100);
  rerender({ bild: "d.jpg" });
  await warten(1000);
  expect(gefragt()).toEqual(["vorschau: a.jpg", "vorschau: d.jpg"]);
});
