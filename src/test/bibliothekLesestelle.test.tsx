import { act, fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate, type NavigateFunction } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ScrollToTop from "@/components/ScrollToTop";
import { ZurLesestelle } from "@/components/bibliothek/ZurLesestelle";
import { useRueckweg } from "@/hooks/useLesestelle";

/** Aus dem Buch auf eine Karte und zurück an dieselbe Stelle. */

const B = "/intern/bibliothek";
const Nachschlagen = () => {
  const weg = useRueckweg();
  return <>{weg && <ZurLesestelle weg={weg} />}<Link to={`${B}/quelle/Q-1`}>Quelle</Link><Link to={`${B}/thema/ABC-t`}>Thema</Link><Link to={`${B}/karte/ABC-2`}>Karte 2</Link></>;
};
const Buch = () => <section id="kapitel-3"><p>Text</p><details><summary>Karten</summary></details><Link to={`${B}/karte/ABC-1`}>Karte</Link><Link to={`${B}/thema/ABC-t`}>Thema</Link></section>;

const jetzt = { pathname: "", gehe: (() => {}) as NavigateFunction };
/** Gibt dem Test den Verlauf in die Hand. Der des Speichers schreibt nicht in den des Browsers. */
const Verlauf = () => {
  const { key, pathname } = useLocation();
  window.history.replaceState({ key }, "");
  Object.assign(jetzt, { pathname, gehe: useNavigate() });
  return null;
};
const oeffne = (start: string) => render(
  <MemoryRouter initialEntries={[start]}>
    <Verlauf />
    <ScrollToTop />
    <main>
      <Routes>
        <Route path={B} element={<Link to={`${B}/karte/ABC-1`}>Karte</Link>} />
        <Route path={`${B}/:band`} element={<Buch />} />
        <Route path={`${B}/:art/:id`} element={<Nachschlagen />} />
      </Routes>
    </main>
  </MemoryRouter>,
);
const klick = (name: string) => act(async () => { fireEvent.click(screen.getByRole("link", { name })); });
const rollen = (y: number) => { Object.defineProperty(window, "scrollY", { value: y, configurable: true }); };
const ZURUECK = "Zurück zur Lesestelle";

describe("Lesestelle", () => {
  const scrollTo = vi.fn();
  beforeEach(() => {
    sessionStorage.clear();
    window.history.replaceState(null, "");
    scrollTo.mockClear();
    rollen(0);
    window.scrollTo = scrollTo as typeof window.scrollTo;
    window.scrollBy = vi.fn() as typeof window.scrollBy;
  });

  it("bringt „Zurück“ im Browser an die Stelle und klappt Aufgeklapptes wieder auf", async () => {
    oeffne(`${B}/ABC`);
    rollen(4200);
    document.querySelector("details")!.open = true;
    await klick("Karte");
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "instant" });
    await act(async () => { await jetzt.gehe(-1); });
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 4200, behavior: "instant" });
    expect(document.querySelector("details")!.open).toBe(true);
  });

  it("führt auch nach mehreren Karten und Quellen an dieselbe Stelle", async () => {
    oeffne(`${B}/ABC`);
    rollen(900);
    await klick("Karte");
    rollen(0);
    await klick("Quelle");
    await klick("Karte 2");
    await klick(ZURUECK);
    expect(jetzt.pathname).toBe(`${B}/ABC`);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 900, behavior: "instant" });
  });

  it("geht von der Karte erst zur Themenseite und von dort ins Buch", async () => {
    oeffne(`${B}/ABC`);
    await klick("Thema");
    await klick("Karte 2");
    await klick(ZURUECK);
    expect(jetzt.pathname).toBe(`${B}/thema/ABC-t`);
    await klick(ZURUECK);
    expect(jetzt.pathname).toBe(`${B}/ABC`);
  });

  it("bietet den Rückweg nicht an, wenn man nicht aus dem Buch kommt", async () => {
    oeffne(B);
    await klick("Karte");
    expect(screen.queryByRole("link", { name: ZURUECK })).toBeNull();
  });
});
