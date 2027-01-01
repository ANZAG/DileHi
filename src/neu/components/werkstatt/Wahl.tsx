/** Eine Frage mit wenigen Antworten zum Antippen. */
export function Wahl<T extends string>({ frage, werte, wert, onWahl }: { frage: string; werte: [T, string][]; wert: T | null | undefined; onWahl: (w: T) => void }) {
  return (
    <fieldset className="auswahl">
      <legend>{frage}</legend>
      <div>{werte.map(([k, t]) => <button key={k} type="button" aria-pressed={wert === k} onClick={() => onWahl(k)}>{t}</button>)}</div>
    </fieldset>
  );
}
