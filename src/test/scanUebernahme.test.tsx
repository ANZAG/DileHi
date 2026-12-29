import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { bilderAuswaehlen, dateiKennung, restzeit, type Uebernahme } from "@/lib/scan/uebernahme";
import { ersetzenIn } from "@/lib/scan/ersetzen";
import type { Aufnahme } from "@/lib/scan/speicher";
import { BilderUebernahme } from "@/components/scan/BilderUebernahme";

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
