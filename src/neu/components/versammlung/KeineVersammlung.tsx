/** Steht anstelle der nächsten Versammlung, solange kein Termin im Kalender ist. */
export function KeineVersammlung() {
  return (
    <section className="keine-versammlung">
      <h2>Noch keine Versammlung geplant</h2>
      <p>Steht der Termin, findest du hier die Einladung mit der Tagesordnung, deine Zusage, die Abstimmungen und danach das Protokoll.</p>
    </section>
  );
}
