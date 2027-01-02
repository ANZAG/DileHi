import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { bilderAuswaehlen, bilderMitgeben, dateiKennung, einreihen, mitgebrachteBilder, restzeit, type Uebernahme } from "@/lib/scan/uebernahme";
import { useArbeitLaeuft, useNichtStoeren } from "@/lib/nichtStoeren";
import { ersetzenIn } from "@/lib/scan/ersetzen";
import type { Aufnahme } from "@/lib/scan/speicher";
import { BilderUebernahme } from "@/components/scan/BilderUebernahme";
import { BilderWaehlen } from "@/components/scan/BilderWaehlen";

const bild = (name: string, size = 100, type = "image/jpeg") => ({ name, size, type });

describe("bilderAuswaehlen", () => {
  it("sortiert nach Namen und lässt anderes als Bilder weg", () => {
    const r = bilderAuswaehlen([bild("IMG_10.jpg"), bild("IMG_2.jpg"), bild("liste.pdf", 5, "application/pdf")], []);
    expect(r.neu.map((x) => x.name)).toEqual(["IMG_2.jpg", "IMG_10.jpg"]);
    expect(r.schonDa).toBe(0);
  });

  it("lässt übernommene Bilder weg, auch wenn ihre Aufnahme inzwischen ersetzt ist", () => {
    const alt = { id: "a", rohId: "r", seiten: [{ id: "s" }], dateien: [dateiKennung(bild("1.jpg"))] } as unknown as Aufnahme;
    const neu = { id: "b", rohId: "q", seiten: [{ id: "t" }] } as unknown as Aufnahme;
    const { aufnahmen } = ersetzenIn([alt], { aufnahmeId: "a" }, neu)!;
    const r = bilderAuswaehlen([bild("1.jpg"), bild("1.jpg", 200), bild("2.jpg")], aufnahmen);
    expect(r.neu.map((x) => [x.name, x.size])).toEqual([["1.jpg", 200], ["2.jpg", 100]]);
    expect(r.schonDa).toBe(1);
  });
});

describe("einreihen", () => {
  const aufnahme = (name?: string) => ({ id: name ?? "kamera", ...(name ? { dateien: [`${name}|100`] } : {}) }) as unknown as Aufnahme;
  const folge = (...namen: (string | undefined)[]) => namen.reduce<Aufnahme[]>((s, n) => einreihen(s, aufnahme(n)), []).map((a) => a.id);

  it("ordnet eine spätere Portion mit früheren Seiten davor ein", () => {
    expect(folge("IMG_0200.jpeg", "IMG_0201.jpeg", "IMG_0099.jpeg", "IMG_0100.jpeg", "IMG_0202.jpeg"))
      .toEqual(["IMG_0099.jpeg", "IMG_0100.jpeg", "IMG_0200.jpeg", "IMG_0201.jpeg", "IMG_0202.jpeg"]);
  });

  it("hängt an, was sich nicht vergleichen lässt", () => {
    expect(folge("IMG_9.jpg", undefined, "scan_2.jpg", "image.jpg", "image.jpg")).toEqual(["IMG_9.jpg", "kamera", "scan_2.jpg", "image.jpg", "image.jpg"]);
  });
});

describe("mitgebrachteBilder", () => {
  it("gibt die Bilder nur einmal heraus", () => {
    const datei = new File(["x"], "1.jpg", { type: "image/jpeg" });
    bilderMitgeben([datei]);
    expect(mitgebrachteBilder()).toEqual([datei]);
    expect(mitgebrachteBilder()).toEqual([]);
  });
});

describe("BilderWaehlen", () => {
  afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });
  const feld = () => screen.getByLabelText("Bilder übernehmen");

  it("rät am iPhone zu Geduld nach dem Haken und meldet, wenn nach langem Warten nichts ankommt", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)");
    vi.useFakeTimers();
    render(<BilderWaehlen onBilder={() => undefined} />);
    expect(screen.getByText(/nur einmal tippen/)).toBeInTheDocument();
    fireEvent.click(feld());
    vi.advanceTimersByTime(3_000);
    fireEvent(feld(), new Event("cancel", { bubbles: true }));
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(feld());
    vi.advanceTimersByTime(90_000);
    fireEvent(feld(), new Event("cancel", { bubbles: true }));
    expect(screen.getByRole("alert")).toHaveTextContent("keine Bilder angekommen");
  });

  it("klappt am iPhone den ganzen Hinweis auf und wieder zu", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)");
    render(<BilderWaehlen onBilder={() => undefined} />);
    expect(screen.queryByText(/in mehreren Runden/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mehr lesen" }));
    expect(screen.getByText(/in mehreren Runden/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Weniger" }));
    expect(screen.queryByText(/in mehreren Runden/)).toBeNull();
  });

  it("warnt am Rechner nicht vor dem Warten", () => {
    render(<BilderWaehlen onBilder={() => undefined} />);
    expect(screen.queryByText(/nur einmal tippen/)).toBeNull();
    expect(screen.getByText(/nimmt ein ganzes Buch auf/)).toBeInTheDocument();
  });
});

describe("useArbeitLaeuft", () => {
  it("meldet lange Arbeiten, bis die letzte zu Ende ist", () => {
    const anzeige = renderHook(() => useArbeitLaeuft());
    const eine = renderHook(({ an }) => useNichtStoeren(an), { initialProps: { an: true } });
    const andere = renderHook(() => useNichtStoeren(true));
    expect(anzeige.result.current).toBe(true);
    eine.rerender({ an: false });
    expect(anzeige.result.current).toBe(true);
    andere.unmount();
    expect(anzeige.result.current).toBe(false);
  });
});

describe("restzeit", () => {
  it("schätzt erst nach ein paar Bildern", () => {
    expect(restzeit({ gesamt: 100, erledigt: 2, beginn: 0 }, 10_000)).toBeNull();
    expect(restzeit({ gesamt: 100, erledigt: 10, beginn: 0 }, 40_000)).toBe("noch etwa 6 Minuten");
    expect(restzeit({ gesamt: 100, erledigt: 98, beginn: 0 }, 400_000)).toBe("noch weniger als eine Minute");
  });
});

describe("BilderUebernahme", () => {
  const leer = () => undefined;
  const zeigen = (x: Partial<Parameters<typeof BilderUebernahme>[0]>) => render(
    <BilderUebernahme auswahl={null} onStarten={leer} onAbbrechen={leer} uebernahme={null} onAnhalten={leer} onSchliessen={leer} unscharf={[]} bilder={new Map()} onBilderNoetig={leer} onZeigen={leer} {...x} />,
  );
  const stand: Uebernahme = { zustand: "fertig", gesamt: 3, erledigt: 3, schonDa: 0, misslungen: ["kaputt.heic"], aufnahmen: ["a", "b"], beginn: 0 };

  it("fragt vorweg, was auf den Bildern ist", () => {
    const starten = vi.fn();
    zeigen({ auswahl: { neu: [1, 2], schonDa: 1 }, onStarten: starten });
    expect(screen.getByText(/1 Bild ist schon im Buch/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Aufgeschlagenes Buch"));
    expect(starten).toHaveBeenCalledWith(true);
  });

  it("behält die Auswahl, wenn jemand neben das Fenster tippt", () => {
    const abbrechen = vi.fn();
    zeigen({ auswahl: { neu: [1, 2], schonDa: 0 }, onAbbrechen: abbrechen });
    expect(screen.getByRole("dialog")).toHaveAccessibleName("2 Bilder ausgewählt. Was ist auf jedem Bild?");
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
    expect(abbrechen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Schließen" }));
    expect(abbrechen).toHaveBeenCalledOnce();
  });

  it("zeigt währenddessen den Stand und lässt anhalten", () => {
    const anhalten = vi.fn();
    zeigen({ uebernahme: { ...stand, zustand: "laeuft", gesamt: 249, erledigt: 2 }, onAnhalten: anhalten });
    expect(screen.getByRole("status")).toHaveTextContent("Bild 3 von 249");
    fireEvent.click(screen.getByText("Anhalten"));
    expect(anhalten).toHaveBeenCalledOnce();
  });

  it("warnt, wenn mitgebrachte Bilder auf ein angefangenes Buch treffen", () => {
    zeigen({ auswahl: { neu: [1, 2], schonDa: 0, zuBuchMit: 12 } });
    expect(screen.getByText(/das hier schon angefangen ist/)).toBeInTheDocument();
  });

  it("nennt am Ende unscharfe Seiten und Bilder, die nicht zu lesen waren", () => {
    const seite = vi.fn(), noetig = vi.fn();
    zeigen({ uebernahme: stand, unscharf: [{ aufnahmeId: "b", bildId: "x", nummer: 7 }], onZeigen: seite, onBilderNoetig: noetig });
    expect(screen.getByText("2 Bilder übernommen.")).toBeInTheDocument();
    expect(screen.getByText(/kaputt\.heic/)).toBeInTheDocument();
    expect(noetig).toHaveBeenCalledWith(["x"]);
    fireEvent.click(screen.getByText("S. 7"));
    expect(seite).toHaveBeenCalledWith("b");
  });

  it("sagt nach dem Anhalten, wie es weitergeht", () => {
    zeigen({ uebernahme: { ...stand, zustand: "angehalten", gesamt: 10 } });
    expect(screen.getByText(/dieselben Bilder noch einmal auswählen/)).toBeInTheDocument();
  });
});
