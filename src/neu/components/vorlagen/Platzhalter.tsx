import { useEffect, useRef, useState } from "react";
import { Braces, ChevronDown } from "lucide-react";
import { useBranding } from "@/hooks/useBranding";

export type Platzhalter = { name: string; titel: string; beispiel: string };

/** Was beim Versand an die Stelle des Platzhalters tritt. Was der Verein selbst hergibt, kommt aus dessen Angaben. */
const KATALOG: Record<string, Omit<Platzhalter, "name">> = {
  verein: { titel: "Name des Vereins", beispiel: "" },
  vereinKurz: { titel: "Kurzform des Vereinsnamens", beispiel: "" },
  vereinsmail: { titel: "Mailadresse des Vereins", beispiel: "" },
  webseiteName: { titel: "Adresse der Website", beispiel: "" },
  webseite: { titel: "Adresse der Website mit https://", beispiel: "" },
  vorname: { titel: "Vorname des Mitglieds", beispiel: "Beate" },
  name: { titel: "Name der Person", beispiel: "Beate Beispiel" },
  anrede: { titel: "Name nach „Guten Tag“", beispiel: "Guten Tag Beate Beispiel" },
  rolle: { titel: "Rolle, mit der jemand eingeladen wird", beispiel: "Mitglied" },
  veranstaltung: { titel: "Name der Veranstaltung", beispiel: "Lagerwochenende Frauenstein" },
  neuigkeiten: { titel: "Zahl der Neuigkeiten in Worten", beispiel: "drei Neuigkeiten" },
  neuigkeitenGross: { titel: "Zahl der Neuigkeiten am Satzanfang", beispiel: "Drei Neuigkeiten" },
  anzahl: { titel: "Zahl der Neuigkeiten als Ziffer", beispiel: "3" },
  versandweg: { titel: "Womit die Mail verschickt wurde", beispiel: "SMTP" },
  zeitpunkt: { titel: "Datum und Uhrzeit des Versands", beispiel: "28.12.2026, 22:30" },
  block: { titel: "Fertige Aufstellung", beispiel: "Tabelle oder Liste, passend zur Mail" },
};
const UEBERALL = ["verein", "vereinKurz", "vereinsmail", "webseiteName", "webseite"];
/** Was es nur in einer bestimmten Mail gibt; anderswo bliebe die Stelle leer. */
const JE_MAIL: Record<string, string[]> = {
  einladung: ["rolle"], willkommen: ["vorname"], veranstaltung_anmeldung: ["name", "veranstaltung", "block"], kontakt_eingang: ["name", "block"],
  kontakt_antwort: ["anrede", "block"], zusammenfassung: ["name", "neuigkeiten", "neuigkeitenGross", "anzahl", "block"], probeversand: ["versandweg", "zeitpunkt"],
};
const WAS_IST_BLOCK: Record<string, string> = {
  veranstaltung_anmeldung: "Alle Antworten der Anmeldung", kontakt_eingang: "Die Nachricht mit Absender", kontakt_antwort: "Eure Antwort", zusammenfassung: "Die Liste der Neuigkeiten",
};

/** Die Platzhalter einer Mail: zuerst ihre eigenen, dann die überall gültigen. */
export const platzhalterDerMail = (key: string, gemeldet: string[] = []): { eigene: Platzhalter[]; ueberall: Platzhalter[] } => {
  const mach = (name: string): Platzhalter => {
    const k = KATALOG[name] ?? { titel: name, beispiel: "" };
    return { name, titel: name === "block" ? WAS_IST_BLOCK[key] ?? k.titel : k.titel, beispiel: k.beispiel };
  };
  const eigene = [...new Set([...(JE_MAIL[key] ?? []), ...gemeldet])].filter((n) => !UEBERALL.includes(n));
  return { eigene: eigene.map(mach), ueberall: UEBERALL.map(mach) };
};

/** Die Angaben des Vereins, wie sie in einer Mail stünden. */
function useVereinsbeispiele(): Record<string, string | null> {
  const { org_name, org_short_name, org_email, website_url } = useBranding();
  return {
    verein: org_name, vereinKurz: org_short_name, vereinsmail: org_email,
    webseite: website_url, webseiteName: website_url?.replace(/^https?:\/\//, "").replace(/\/$/, "") ?? null,
  };
}

/**
 * Knopf mit der Liste aller Platzhalter. Ein Klick setzt den Platzhalter an die
 * Stelle, an der zuletzt geschrieben wurde.
 *
 * @param ziel Name des Felds, in das eingefügt wird.
 */
export function PlatzhalterMenue({ eigene, ueberall, ziel, onWahl }: { eigene: Platzhalter[]; ueberall: Platzhalter[]; ziel: string; onWahl: (name: string) => void }) {
  const [auf, setAuf] = useState(false);
  const vereinsbeispiele = useVereinsbeispiele();
  const huelle = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!auf) return;
    const draussen = (e: PointerEvent) => { if (!huelle.current?.contains(e.target as Node)) setAuf(false); };
    document.addEventListener("pointerdown", draussen);
    return () => document.removeEventListener("pointerdown", draussen);
  }, [auf]);
  const gruppe = (titel: string, liste: Platzhalter[]) => liste.length > 0 && (
    <>
      <h4>{titel}</h4>
      {liste.map((p) => {
        const beispiel = vereinsbeispiele[p.name] || p.beispiel;
        return (
        // Ohne preventDefault verlöre das Textfeld den Cursor, bevor der Klick ankommt.
        <button key={p.name} type="button" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={() => { onWahl(p.name); setAuf(false); }}>
          <span><b>{p.titel}</b>{beispiel && <small>{beispiel}</small>}</span><code>{`{{${p.name}}}`}</code>
        </button>
        );
      })}
    </>
  );
  return (
    <div className="platzhalter" ref={huelle} onKeyDown={(e) => { if (e.key === "Escape" && auf) { e.stopPropagation(); setAuf(false); } }}>
      <button type="button" className="oeffner" aria-haspopup="menu" aria-expanded={auf} onMouseDown={(e) => e.preventDefault()} onClick={() => setAuf(!auf)}>
        <Braces size={18} aria-hidden />Platzhalter einfügen<ChevronDown size={18} aria-hidden />
      </button>
      {auf && (
        <div role="menu" aria-label="Platzhalter">
          <p>Beim Versand steht dort der echte Inhalt. Eingefügt wird bei <b>„{ziel}“</b>, wo du zuletzt geschrieben hast.</p>
          {gruppe("Nur in dieser Mail", eigene)}
          {gruppe(eigene.length ? "In jeder Mail" : "Zur Auswahl", ueberall)}
        </div>
      )}
    </div>
  );
}
