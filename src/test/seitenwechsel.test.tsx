import { Suspense, lazy } from "react";
import { act, render, screen } from "@testing-library/react";
import { BrowserRouter, Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Seitenwechsel from "@/components/Seitenwechsel";
import { ladeVoraus } from "@/lib/nachladen";
import { zeigtDieselbeSeite } from "@/lib/seitenwechsel";

/**
 * Beim Wechsel auf eine Seite, deren Programmteil noch lädt, bleibt die alte
 * Seite stehen. Ohne Zeichen sieht das aus, als sei der Klick nicht
 * angekommen.
 */
describe("Zeichen beim Seitenwechsel", () => {
  it("steht, solange die neue Seite lädt, und geht danach", async () => {
    let fertig: (m: { default: () => JSX.Element }) => void = () => undefined;
    const Spaet = lazy(() => new Promise<{ default: () => JSX.Element }>((r) => { fertig = r; }));
    let gehe: ReturnType<typeof useNavigate> = () => undefined;
    const Start = () => { gehe = useNavigate(); return <p>Start</p>; };

    window.history.replaceState(null, "", "/");
    render(
      <BrowserRouter>
        <Seitenwechsel />
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Start />} />
            <Route path="/spaet" element={<Spaet />} />
          </Routes>
        </Suspense>
      </BrowserRouter>,
    );
    expect(screen.queryByRole("status")).toBeNull();

    await act(async () => { await gehe("/spaet"); });
    expect(screen.getByText("Start")).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();

    await act(async () => { fertig({ default: () => <p>Spät</p> }); });
    expect(await screen.findByText("Spät")).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("hält dieselbe Adresse in zwei Schreibweisen für dieselbe Seite", () => {
    const da = "https://verein.example/intern/bibliothek/seite/%C3%BCbung?reiter=a#oben";
    expect(zeigtDieselbeSeite("/intern/bibliothek/seite/übung?reiter=a", da)).toBe(true);
    expect(zeigtDieselbeSeite("/intern/bibliothek/seite/übung?reiter=b", da)).toBe(false);
    expect(zeigtDieselbeSeite("/intern", da)).toBe(false);
  });

  it("liest die Seite hinter der Raute, wenn der Router sie dort führt", () => {
    const da = "https://verein.example/entwurf/index.html#/intern/forum";
    expect(zeigtDieselbeSeite("#/intern/forum", da)).toBe(true);
    expect(zeigtDieselbeSeite("#/intern", da)).toBe(false);
  });
});

describe("Seiten vorab holen", () => {
  const netz = (angaben: object | undefined) =>
    Object.defineProperty(navigator, "connection", { value: angaben, configurable: true });

  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); netz(undefined); });

  it("wartet, bis die aufgerufene Seite steht, und holt dann eine nach der anderen", () => {
    const a = { vorladen: vi.fn() }, b = { vorladen: vi.fn() };
    ladeVoraus([a, b]);
    vi.advanceTimersByTime(2000);
    expect(a.vorladen).not.toHaveBeenCalled();
    vi.advanceTimersByTime(600);
    expect(a.vorladen).toHaveBeenCalledTimes(1);
    expect(b.vorladen).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(b.vorladen).toHaveBeenCalledTimes(1);
  });

  it("lässt es bei Datensparsamkeit und im langsamen Netz", () => {
    const a = { vorladen: vi.fn() };
    netz({ saveData: true });
    ladeVoraus([a]);
    netz({ effectiveType: "2g" });
    ladeVoraus([a]);
    vi.advanceTimersByTime(10_000);
    expect(a.vorladen).not.toHaveBeenCalled();
  });

  it("bricht ab, wenn jemand den Mitgliederbereich verlässt", () => {
    const a = { vorladen: vi.fn() };
    ladeVoraus([a])();
    vi.advanceTimersByTime(10_000);
    expect(a.vorladen).not.toHaveBeenCalled();
  });
});
