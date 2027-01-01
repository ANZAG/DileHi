/** So viel schmaler als sein Schild darf ein Teil sein, bevor das Schild daneben rückt. */
const UEBERSTAND = 0.7;

/**
 * Setzt Schilder mittig an ihre Stellen und hält sie im Bild. Was ein schon
 * gesetztes Schild verdecken würde, rückt darunter; ein Teil, das unter seinem
 * Schild verschwände, bekommt es links daneben.
 */
export function setzeSchilder(breite: number, schilder: { schild: HTMLElement; stelle: [x: number, y: number, breite?: number] }[]) {
  const lagen = schilder.map(({ schild, stelle: [x, y, breit = Infinity] }) => {
    const [b, h] = [schild.offsetWidth, schild.offsetHeight];
    const daneben = breit < b * UEBERSTAND;
    schild.toggleAttribute("data-daneben", daneben);
    const links = daneben ? x - breit / 2 - b - 6 : x - b / 2;
    return { schild, b, h, links: Math.max(8, Math.min(breite - b - 8, links)), oben: Math.max(8, y - h / 2) };
  }).sort((a, b) => a.oben - b.oben);
  lagen.forEach((neu, i) => {
    for (const da of lagen.slice(0, i)) {
      if (neu.links < da.links + da.b && da.links < neu.links + neu.b && neu.oben < da.oben + da.h + 3) neu.oben = da.oben + da.h + 3;
    }
    neu.schild.style.transform = `translate(${Math.round(neu.links)}px, ${Math.round(neu.oben)}px)`;
  });
}
