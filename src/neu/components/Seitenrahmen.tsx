import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useBreit } from "@/neu/hooks/useBereiche";
import { bandAusPfad } from "@/neu/hooks/useBuch";
import { Buchleiste } from "./bibliothek/Buchleiste";
import { Leiste } from "./Leiste";

/** Start und Verwaltung bringen ihren Rahmen selbst mit. */
const EIGENER_RAHMEN = /^\/intern(\/verwaltung)?\/?$/;

/** Der Seitenbaukasten hat eigene Leisten rechts und links und braucht die ganze Breite. */
const BAUKASTEN = /^\/intern\/seiten\//;

/**
 * Der Rahmen jeder Seite im Mitgliederbereich: links die Leiste, rechts der
 * Inhalt auf reinem Weiß. Ein Band der Bibliothek liest sich über die ganze
 * Breite und hat seine eigene Leiste; Gäste bekommen keine, weil sie nur die
 * Bibliothek sehen.
 */
export default function Seitenrahmen({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { user, loading } = useAuth();
  const breit = useBreit();
  const mitLeiste = breit && (!!user || loading);
  if (EIGENER_RAHMEN.test(pathname)) return <>{children}</>;
  if (BAUKASTEN.test(pathname)) return <section className="start verw baukasten">{children}</section>;
  const band = bandAusPfad(pathname);
  if (band) {
    return (
      <section className="start verw seite buch">
        <Buchleiste id={band} />
        <div className="inhalt flaeche s-bibliothek">{children}</div>
      </section>
    );
  }
  const bereich = pathname.split("/")[2] ?? "";
  return (
    <section className={`start verw seite ${mitLeiste ? "mit-leiste" : ""}`}>
      <div className="rahmen">
        {mitLeiste && <Leiste />}
        <div className={`inhalt flaeche s-${bereich}`}>{children}</div>
      </div>
    </section>
  );
}
