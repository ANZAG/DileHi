/** Öffnet eine Adresse, hinter der ein Download steht; die Seite bleibt stehen. */
export function folgeDownload(adresse: string, name = "") {
  const a = document.createElement("a");
  a.href = adresse;
  a.download = name;
  // Ältere Firefox-Fassungen übergehen den Klick auf einen Link, der nicht in der Seite hängt.
  document.body.append(a);
  a.click();
  a.remove();
}

/** Bietet im Browser erzeugte oder geladene Daten als Datei an. */
export function speichereAls(inhalt: Blob, name: string) {
  const adresse = URL.createObjectURL(inhalt);
  folgeDownload(adresse, name);
  // Safari beginnt den Download erst nach dem Klick; sofort freigegeben, wäre die Adresse schon weg.
  window.setTimeout(() => URL.revokeObjectURL(adresse), 10_000);
}
