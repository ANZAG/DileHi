import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

/** Adressen für die nächste Seite: nach den Bildern der offenen Seite und nur einmal geholt. */

const aufruf = vi.hoisted(() => vi.fn());
vi.mock("@/lib/functionError", () => ({ invokeFunction: aufruf }));
vi.mock("@/daten/bibliothekFreigabe", () => ({ gastSchluessel: async () => null }));
vi.mock("@/hooks/useBibliothekFreigabe", () => ({ useGastzugang: () => ({}) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ hasPermission: () => true }) }));

import { useAdressenVoraus, useBildAdresse } from "@/hooks/useBibliothek";

const gefragt = () => aufruf.mock.calls.map(([, { body }]) => body.paths as string[]);
const warten = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  aufruf.mockReset().mockImplementation(async (_name: string, { body }: { body: { paths: string[] } }) => ({
    urls: Object.fromEntries(body.paths.map((p) => [p, { full: `https://voll/${p}`, preview: null }])),
  }));
});
afterEach(() => vi.useRealTimers());

const seite = () => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(({ bild, voraus }: { bild: string; voraus: string[] }) => {
    useAdressenVoraus(voraus);
    return useBildAdresse(bild);
  }, { wrapper, initialProps: { bild: "a.jpg", voraus: ["b.jpg", "c.jpg"] } });
};

it("holt erst die eigenen Bilder, dann die der nächsten Seite, und fragt dort nicht noch einmal", async () => {
  const { result, rerender } = seite();
  await warten(100);
  expect(gefragt()).toEqual([["a.jpg"]]);
  await warten(1000);
  expect(gefragt()).toEqual([["a.jpg"], ["b.jpg", "c.jpg"]]);

  rerender({ bild: "b.jpg", voraus: [] });
  expect(result.current?.full).toBe("https://voll/b.jpg");
  await warten(1000);
  expect(gefragt()).toHaveLength(2);
});

it("fragt für die nächste Seite nicht, wenn vorher weitergeblättert wird", async () => {
  const { rerender } = seite();
  await warten(100);
  rerender({ bild: "d.jpg", voraus: [] });
  await warten(1000);
  expect(gefragt()).toEqual([["a.jpg"], ["d.jpg"]]);
});
