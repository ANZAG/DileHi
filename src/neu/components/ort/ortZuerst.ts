/** Für `onEscapeKeyDown` der Terminfenster: Sind Ortsvorschläge offen, schließt Escape nur sie und nicht das ganze Fenster. */
export const ortZuerst = (e: KeyboardEvent) => { if (document.querySelector(".ort-vorschlaege")) e.preventDefault(); };
