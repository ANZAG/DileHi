import { useEffect, useRef, useState } from "react";

const DAUER = 1200;

/** Aus „Ja, löschen“ wird „Zum Löschen gedrückt halten“; ein voller Satz bleibt, wie er ist. */
const satzAus = (was: string) => {
  if (/\bhalten\b/.test(was)) return was;
  const wort = was.replace(/^Ja, /, "").split(" ").pop()!;
  return `Zum ${wort[0].toUpperCase()}${wort.slice(1)} gedrückt halten`;
};

/**
 * Knopf für alles, was sich nicht zurückholen lässt: löst erst aus, wenn er gedrückt bleibt, bis er voll ist.
 *
 * Mit der Tastatur halten Leertaste oder Eingabe ihn gedrückt. Vorlesesoftware
 * meldet nur einen fertigen Klick, ohne Dauer; für sie gilt der zweite Klick.
 */
export default function HalteKnopf({ was = "Ja, löschen", onGehalten, disabled, breit }: {
  /** Was geschieht, z. B. „Ja, löschen“, oder der ganze Satz auf dem Knopf. */
  was?: string;
  onGehalten: () => void; disabled?: boolean;
  /** Füllt die ganze Breite. */
  breit?: boolean;
}) {
  const [haelt, setHaelt] = useState(false);
  const [zuKurz, setZuKurz] = useState(false);
  const uhr = useRef<number>();
  const vorgemerkt = useRef(false);
  useEffect(() => () => clearTimeout(uhr.current), []);

  const los = () => {
    if (disabled || haelt) return;
    setHaelt(true);
    uhr.current = window.setTimeout(() => { setHaelt(false); setZuKurz(false); onGehalten(); }, DAUER);
  };
  const ab = () => {
    if (!haelt) return;
    clearTimeout(uhr.current);
    setHaelt(false);
    setZuKurz(true);
  };
  const taste = (e: React.KeyboardEvent) => e.key === " " || e.key === "Enter";
  const satz = satzAus(was);
  return (
    <button type="button" className={`halteknopf ${haelt ? "haelt" : ""} ${breit ? "breit" : ""}`} disabled={disabled} aria-label={satz}
      onPointerDown={(e) => e.button === 0 && los()} onPointerUp={ab} onPointerLeave={ab} onPointerCancel={ab} onBlur={ab}
      onKeyDown={(e) => { if (taste(e)) { e.preventDefault(); if (!e.repeat) los(); } }}
      onKeyUp={(e) => { if (taste(e)) { e.preventDefault(); ab(); } }}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail !== 0) return;
        if (vorgemerkt.current) onGehalten();
        vorgemerkt.current = !vorgemerkt.current;
        setZuKurz(true);
      }}>
      <i aria-hidden />
      {/* Beide Sätze liegen übereinander, damit der Knopf seine Breite behält. */}
      <span aria-hidden={zuKurz || undefined}>{satz}</span><span aria-hidden={!zuKurz || undefined}>Länger halten</span>
      <em className="sr-only" role="status">{zuKurz ? "Länger halten oder noch einmal drücken" : ""}</em>
    </button>
  );
}
