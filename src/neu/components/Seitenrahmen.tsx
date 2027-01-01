import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useBreit } from "@/neu/hooks/useBereiche";
import { Leiste } from "./Leiste";

/** Start und Verwaltung bringen ihren Rahmen selbst mit. */
const EIGENER_RAHMEN = /^\/intern(\/verwaltung)?\/?$/;

/** Der Seitenbaukasten hat eigene Leisten rechts und links und braucht die ganze Breite. */
const BAUKASTEN = /^\/intern\/seiten\//;

/** Der Rahmen jeder Seite im Mitgliederbereich: links die Leiste, rechts der Inhalt auf reinem Weiß. */
export default function Seitenrahmen({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const mitLeiste = useBreit();
  if (EIGENER_RAHMEN.test(pathname)) return <>{children}</>;
  if (BAUKASTEN.test(pathname)) return <section className="start verw baukasten">{children}</section>;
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
