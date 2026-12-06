/**
 * Löst Bildplätze `<img data-bild="…">` in gespeichertem Fliesstext auf: Ist
 * ein Bild hinterlegt, bekommt das <img> seine Adresse, sonst einen
 * gestrichelten Platzhalter in derselben Grösse.
 *
 * Eigene Datei statt in den Bausteinen: Dort sollen nur Komponenten stehen,
 * sonst lädt die Entwicklungsumgebung bei jeder Änderung die ganze Seite neu.
 */
export function bildplaetzeAufloesen(
  html: string, bilder: Record<string, { src: string; alt: string }>,
): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  doc.querySelectorAll("img[data-bild]").forEach((img) => {
    const platz = img.getAttribute("data-bild") ?? "";
    const bild = bilder[platz];
    if (bild?.src) {
      img.setAttribute("src", bild.src);
      if (!img.getAttribute("alt")) img.setAttribute("alt", bild.alt);
      return;
    }
    // Der Platzhalter ist selbst ein Bild, kein Kasten: Ein Bild darf in einer
    // Tabelle schmaler werden als seine angegebene Breite, ein Kasten drückte
    // die Spalte auf und zöge die Tabelle auseinander.
    const was = img.getAttribute("alt") || platz;
    img.setAttribute("src", platzhalterBild(
      Number(img.getAttribute("width")) || 0, Number(img.getAttribute("height")) || 0, was,
    ));
    img.setAttribute("alt", `Platzhalter für ein Bild: ${was}`);
    img.classList.add("bildplatz");
  });
  return doc.body.innerHTML;
}

/** Ein gestrichelter Rahmen mit Beschriftung, als SVG in der Grösse des Bildes. */
export function platzhalterBild(breite: number, hoehe: number, text: string): string {
  const b = breite || 300;
  const h = hoehe || Math.round(b * 2 / 3);
  const sicher = text.replace(/[&<>"']/g, (z) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as Record<string, string>
  )[z]);
  const groesse = Math.max(9, Math.min(13, Math.round(b / 12)));
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${b}" height="${h}" viewBox="0 0 ${b} ${h}">` +
    `<rect x="0.5" y="0.5" width="${b - 1}" height="${h - 1}" fill="#f3ebe1" stroke="#b9ad9e" stroke-dasharray="4 3"/>` +
    `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="Arial, sans-serif" ` +
    `font-size="${groesse}" fill="#7d7266">${sicher}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
