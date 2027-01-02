import { afterEach, describe, expect, it, vi } from "vitest";
import { mitFesterFensterhoehe } from "../../scripts/festeFensterhoehe.mjs";
import { fensterhoeheFesthalten } from "@/lib/fensterhoehe";

describe("mitFesterFensterhoehe", () => {
  it.each([
    ["210vh", "calc(210*var(--fest-vh,1vh))"],
    ["min(680px,calc(100svh - 150px))", "min(680px,calc(calc(100*var(--fest-svh,1svh)) - 150px))"],
    ["clamp(20px,3.4vh,40px)", "clamp(20px,calc(3.4*var(--fest-vh,1vh)),40px)"],
  ])("%s rechnet mit der festgehaltenen Höhe", (vorher, nachher) => {
    expect(mitFesterFensterhoehe(vorher)).toBe(nachher);
  });

  it.each(["100dvh", "100lvh", "50vw", "url(bild-10vh.png)"])("%s bleibt", (wert) => {
    expect(mitFesterFensterhoehe(wert)).toBe(wert);
  });
});

describe("fensterhoeheFesthalten", () => {
  const wurzel = document.documentElement;
  let hoehe = 660;

  afterEach(() => {
    wurzel.removeAttribute("style");
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function einrichten(touch: boolean) {
    hoehe = 660;
    vi.stubGlobal("innerWidth", 393);
    vi.stubGlobal("matchMedia", () => ({ matches: touch }));
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ height: hoehe }) as DOMRect);
    fensterhoeheFesthalten();
  }
  const fest = () => wurzel.style.getPropertyValue("--fest-svh");

  it("folgt der Adressleiste nicht, wohl aber dem Drehen", () => {
    einrichten(true);
    expect(fest()).toBe("6.6px");
    hoehe = 740;
    window.dispatchEvent(new Event("resize"));
    expect(fest()).toBe("6.6px");
    hoehe = 340;
    vi.stubGlobal("innerWidth", 852);
    window.dispatchEvent(new Event("resize"));
    expect(fest()).toBe("3.4px");
  });

  it("lässt Geräte mit Maus in Ruhe", () => {
    einrichten(false);
    expect(fest()).toBe("");
  });
});
