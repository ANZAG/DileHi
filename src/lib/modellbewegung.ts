import { AnimationMixer, Mesh, type AnimationAction, type AnimationClip, type Object3D } from "three";

/**
 * Lässt ein Modell von einer benannten Gestalt in die andere übergehen.
 *
 * Das Modell bringt seine Bewegungen selbst mit: Animationen, deren Zeit sagt,
 * wie weit etwas ist, und am obersten Knoten unter `gestalten`, welche Zeit zu
 * welcher Gestalt gehört. Knoten mit `blende` werden unterwegs durchsichtig.
 */
export interface Modellbewegung {
  /** Setzt das Ziel; ohne oder mit unbekanntem Namen ist es der Anfang. */
  zu: (gestalt: string | undefined) => void;
  /** Rückt auf das Ziel zu und sagt, ob noch etwas unterwegs ist. */
  ruecke: (sekunden: number) => boolean;
  springe: () => void;
  /** Führt `messen` aus, als wäre das Ziel schon erreicht. */
  amZiel: <T>(messen: () => T) => T;
  /** Wie weit es noch bis zu dieser Gestalt ist, in Sekunden. */
  bis: (gestalt: string | undefined) => number;
  /** Flach vor der Wand ausgelegt und dann angezogen: ein Gewand an einem Menschen. */
  gewand: boolean;
  /** Wie sehr das Modell noch flach vor der Wand hängt: 1 ganz, 0 steht es frei im Raum. */
  wand: () => number;
}

/** Stützpunkte aus Zeit und Deckkraft. */
type Kurve = [zeit: number, deckung: number][];

/** Angaben am obersten Knoten des Modells. */
interface Angaben {
  gestalten?: Record<string, Record<string, number>>;
  /** Je Sekunde dieser Anteil des restlichen Wegs, also schnell los und sanft aus. Ohne Angabe läuft die Zeit gleichmäßig. */
  federt?: number;
  /** Nur bei Modellen, die flach vor der Wand beginnen. */
  wand?: Record<string, Kurve>;
}

const ANGEKOMMEN = 0.002;

const deckungBei = (kurve: Kurve, zeit: number): number => {
  const nach = kurve.findIndex(([z]) => z > zeit);
  if (nach < 0) return kurve[kurve.length - 1]?.[1] ?? 1;
  if (nach === 0) return kurve[0][1];
  const [z0, d0] = kurve[nach - 1];
  const [z1, d1] = kurve[nach];
  return d0 + ((d1 - d0) * (zeit - z0)) / (z1 - z0);
};

const blende = (objekt: Object3D, deckung: number) => {
  objekt.visible = deckung > 0.01;
  objekt.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const m of [o.material].flat()) {
      const durchsichtig = deckung < 0.99;
      // Der Shader schreibt die Deckkraft nur mit, wenn er dafür übersetzt ist.
      if (m.transparent !== durchsichtig) m.needsUpdate = true;
      m.transparent = durchsichtig;
      m.opacity = deckung;
      m.depthWrite = deckung > 0.5;
    }
  });
};

/**
 * @param modell Jeder Knoten mit `blende` braucht darin eigene Materialien.
 * @returns `null`, wenn das Modell keine Gestalten nennt.
 */
export function bewegungVon(modell: Object3D, clips: AnimationClip[]): Modellbewegung | null {
  let angaben: Angaben | null = null;
  const blenden: { objekt: Object3D; kurven: [string, Kurve][] }[] = [];
  modell.traverse((o) => {
    if (o.userData.gestalten) angaben ??= o.userData as Angaben;
    if (o.userData.blende) blenden.push({ objekt: o, kurven: Object.entries(o.userData.blende as Record<string, Kurve>) });
  });
  if (!angaben || !clips.length) return null;
  const { gestalten = {}, federt, wand }: Angaben = angaben;

  const mischer = new AnimationMixer(modell);
  const aktionen = new Map<string, AnimationAction>();
  for (const clip of clips) {
    const aktion = mischer.clipAction(clip).play();
    aktion.paused = true;
    aktionen.set(clip.name, aktion);
  }
  let ziel = new Map<string, number>([...aktionen.keys()].map((name) => [name, 0]));
  let jetzt = new Map(ziel);

  const wertBei = (kurven: [string, Kurve][]) => Math.min(...kurven.map(([name, kurve]) => deckungBei(kurve, jetzt.get(name) ?? 0)));
  const stelle = () => {
    for (const [name, aktion] of aktionen) aktion.time = jetzt.get(name) ?? 0;
    mischer.update(0);
    for (const { objekt, kurven } of blenden) blende(objekt, wertBei(kurven));
  };
  const springe = () => {
    jetzt = new Map(ziel);
    stelle();
  };
  const abstand = (zeiten: Map<string, number>) => Math.max(0, ...[...zeiten].map(([name, z]) => Math.abs(z - (jetzt.get(name) ?? 0))));
  const zeitenVon = (gestalt: string | undefined) => new Map([...aktionen.keys()].map((name) => [name, gestalten[gestalt ?? ""]?.[name] ?? 0]));
  stelle();

  return {
    zu: (gestalt) => { ziel = zeitenVon(gestalt); },
    ruecke: (sekunden) => {
      if (!abstand(ziel)) return false;
      for (const [name, z] of ziel) {
        const weg = z - (jetzt.get(name) ?? 0);
        const schritt = federt ? Math.abs(weg) * (1 - Math.exp(-sekunden * federt)) : sekunden;
        jetzt.set(name, Math.abs(weg) <= (federt ? ANGEKOMMEN : schritt) ? z : z - weg + Math.sign(weg) * schritt);
      }
      stelle();
      return abstand(ziel) > 0;
    },
    springe,
    amZiel: (messen) => {
      const vorher = jetzt;
      springe();
      const ergebnis = messen();
      jetzt = vorher;
      stelle();
      return ergebnis;
    },
    bis: (gestalt) => abstand(zeitenVon(gestalt)),
    gewand: !!wand,
    wand: () => (wand ? wertBei(Object.entries(wand)) : 0),
  };
}
