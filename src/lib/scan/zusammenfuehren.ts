import type { Aufnahme, Sitzung } from "./speicher";

/**
 * Ein Buch, an dem zwei Geräte arbeiten, zu einem Stand zusammenführen.
 *
 * Verglichen wird mit dem Stand, den beide zuletzt gemeinsam hatten: Was nur
 * ein Gerät geändert hat, gilt. Aufnahmen gehen dabei nie verloren – es fehlt
 * nur, was jemand ausdrücklich gelöscht hat (`Sitzung.geloescht`).
 */

const gleich = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Der Wert, den ein Gerät geändert hat; haben es beide, der von hier. */
const gewaehlt = <T>(basis: T | undefined, hier: T, dort: T): T => (gleich(hier, basis) ? dort : hier);

const bilder = (a: Aufnahme | undefined) => a?.seiten.map((s) => s.bildId);

/** Lesewerte übernehmen, die nur das andere Gerät für dasselbe Bild schon hat. */
function mitLesbarkeit(gilt: Aufnahme, andere: Aufnahme): Aufnahme {
  let neu = false;
  const seiten = gilt.seiten.map((s) => {
    const wert = andere.seiten.find((x) => x.bildId === s.bildId)?.befund?.lesbarkeit;
    if (!s.befund || s.befund.lesbarkeit !== undefined || wert === undefined) return s;
    neu = true;
    return { ...s, befund: { ...s.befund, lesbarkeit: wert } };
  });
  return neu ? { ...gilt, seiten } : gilt;
}

/** Dieselbe Aufnahme auf beiden Geräten. */
function eineAufnahme(basis: Aufnahme | undefined, hier: Aufnahme, dort: Aufnahme): Aufnahme {
  if (gleich(hier, dort) || gleich(hier, basis)) return dort;
  if (gleich(dort, basis)) return hier;
  const neuHier = !gleich(bilder(hier), bilder(basis)), neuDort = !gleich(bilder(dort), bilder(basis));
  let gilt = neuHier ? hier : dort;
  if (neuHier && neuDort) {
    // Von Hand neu zugeschnitten geht vor; sonst hat nur die
    // Bildverarbeitung neu gerechnet, dann zählt ihr neuerer Stand.
    const vonHand = !gleich(hier.zuschnitt, basis?.zuschnitt);
    const dortVonHand = !gleich(dort.zuschnitt, basis?.zuschnitt);
    gilt = vonHand || (!dortVonHand && (hier.stand ?? 0) > (dort.stand ?? 0)) ? hier : dort;
  }
  return mitLesbarkeit(gilt, gilt === hier ? dort : hier);
}

/**
 * Die Reihenfolge beider Geräte verbinden: Eine führt, die Aufnahmen, die nur
 * das andere Gerät hat, kommen hinter ihre bisherige Vorgängerin. Haben
 * beide hinten angehängt, steht zuerst, was schon gesichert ist.
 */
function reihenfolge(basis: string[], hier: string[], dort: string[]): string[] {
  const inBasis = new Set(basis), inHier = new Set(hier), inDort = new Set(dort);
  const gemeinsam = (ids: string[]) => ids.filter((id) => inBasis.has(id) && inHier.has(id) && inDort.has(id));
  const hierSortiert = !gleich(gemeinsam(hier), gemeinsam(basis)) && gleich(gemeinsam(dort), gemeinsam(basis));
  const [fuehrt, folgt] = hierSortiert ? [hier, dort] : [dort, hier];
  const imFuehrenden = hierSortiert ? inHier : inDort, imFolgenden = hierSortiert ? inDort : inHier;
  const liste = [...fuehrt];
  folgt.forEach((id, i) => {
    if (imFuehrenden.has(id)) return;
    // Alles davor steht schon in der Liste, auch die eben eingefügten.
    let stelle = i ? liste.indexOf(folgt[i - 1]) + 1 : 0;
    if (!hierSortiert) while (stelle < liste.length && !imFolgenden.has(liste[stelle])) stelle++;
    liste.splice(stelle, 0, id);
  });
  return liste;
}

/**
 * @param basis Der letzte gemeinsame Stand; fehlt er, gelten bei
 *              Unterschieden die Angaben von hier.
 * @param hier  Der Stand auf diesem Gerät.
 * @param dort  Der gesicherte Stand des anderen Geräts.
 * @returns Der gemeinsame Stand. Hat dieses Gerät nichts beizutragen, gleicht
 *          er `dort` bis auf den Zuschnitt der Kamera – sonst schrieben zwei
 *          offene Geräte ihn sich endlos gegenseitig neu.
 */
export function zusammenfuehren(basis: Sitzung | undefined, hier: Sitzung, dort: Sitzung): Sitzung {
  const geloescht = [...new Set([...(dort.geloescht ?? []), ...(hier.geloescht ?? [])])];
  const weg = new Set(geloescht);
  const nachId = (s: Sitzung | undefined) => new Map((s?.aufnahmen ?? []).filter((a) => !weg.has(a.id)).map((a) => [a.id, a]));
  const b = nachId(basis), h = nachId(hier), d = nachId(dort);
  const aufnahmen = reihenfolge([...b.keys()], [...h.keys()], [...d.keys()]).map((id) => {
    const vonHier = h.get(id), vonDort = d.get(id);
    return vonHier && vonDort ? eineAufnahme(b.get(id), vonHier, vonDort) : (vonHier ?? vonDort)!;
  });

  const angaben = { ...dort.angaben };
  for (const k of ["titel", "autor", "jahr", "zaehlung"] as const) {
    const wert = gewaehlt(basis?.angaben?.[k], hier.angaben?.[k], dort.angaben?.[k]);
    if (wert === undefined) delete angaben[k];
    else Object.assign(angaben, { [k]: wert });
  }

  return {
    ...dort,
    zuschnitt: hier.zuschnitt,
    projekt: hier.projekt,
    weiche: gewaehlt(basis?.weiche, hier.weiche, dort.weiche),
    schriftWahl: gewaehlt(basis?.schriftWahl, hier.schriftWahl, dort.schriftWahl),
    schrift: gewaehlt(basis?.schrift, hier.schrift, dort.schrift),
    aufnahmen,
    ...(hier.angaben || dort.angaben ? { angaben } : {}),
    ...(geloescht.length ? { geloescht } : {}),
  };
}

/** Die Sitzung ohne diese Aufnahme; das andere Gerät löscht sie beim Zusammenführen auch. */
export const aufnahmeStreichen = (s: Sitzung, id: string): Sitzung => ({
  ...s, aufnahmen: s.aufnahmen.filter((a) => a.id !== id), geloescht: [...(s.geloescht ?? []), id],
});
