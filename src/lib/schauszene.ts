import { Box3, Group, LineSegments, MathUtils, Mesh, MeshStandardMaterial, Vector3, type Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Modellblick } from "@/lib/bibliothekKapitel";
import { bewegungVon, type Modellbewegung } from "@/lib/modellbewegung";
import { freigeben, nurEingebettetes } from "@/lib/modellszene";
import { BLICKWINKEL, eigeneMaterialien, richteRaumEin, wenigBewegung } from "@/lib/raum3d";

/** Die Bedienung der Bühne, auf der Geräte und Gewänder stehen. */
export interface Schauszene {
  /**
   * Stellt ein Modell auf oder wechselt seine Gestalt.
   *
   * @throws Wenn die Datei kein lesbares Modell ist.
   */
  zeige: (ansicht: Modellblick, datei: ArrayBuffer) => Promise<void>;
  /** Lässt von `alle` nur die gewählten Teile hell, damit man sieht, wo sie sitzen; ohne Auswahl sind alle gleich. */
  hebeHervor: (gewaehlt: string[], alle: string[]) => void;
  drehe: (um: number) => void;
  /** Über 1 rückt näher heran, unter 1 weiter weg. */
  naeher: (faktor: number) => void;
  /** Wählt, ob Ziehen den Ausschnitt verschiebt statt zu drehen. */
  schiebe: (an: boolean) => void;
  /** Wo die Teile mit diesem Namen liegen und wie breit sie sind, in Bildpunkten der Fläche. */
  stellen: (knoten: string) => [x: number, y: number, breite: number][];
  /** Wie deutlich die Schilder zu sehen sind: 1, solange die Teile dort liegen, wo `stellen` sie nennt, unterwegs 0. */
  schilderdeckung: () => number;
  /** Gibt Grafikspeicher und Zeichenfläche frei; danach ist die Szene unbrauchbar. */
  schliessen: () => void;
}

/** Größte Ausdehnung auf der Bühne: Ein Nagel und ein Kran füllen das Bild gleich gut und werfen gleich scharfe Schatten. */
const HOECHST = 90;
const SCHRAEG = { dreh: -0.5, neige: 0.36 };
/** Was aufrecht steht wie ein Mensch, sieht man auf Augenhöhe an. */
const AUFRECHT = { dreh: -0.35, neige: 0.08 };
/** Was lang und schmal ist, verschwindet von schräg oben fast. */
const LAENGS = { dreh: -0.22, neige: 0.1 };
const VORN = { dreh: 0, neige: 0.04 };
const LUFT = 1.1;
/** Ein Mensch darf das Bild fast ganz füllen, ausgestreckte Arme machen ihn sonst klein. */
const MENSCH_FUELLT = 1.08;
const GEDIMMT = 0.42;
/** Flach vor der Wand fällt das Licht streifend ein; was dort hängt, ist deshalb heller angelegt. */
const WANDLICHT = 1.45;
/** Werkzeuge drehen sich flink ins Bild, Gewänder ruhig. */
const TEMPO = { geraet: 9, gewand: 4 };
const BODENSCHATTEN = 0.2;

/** Was gerade auf der Bühne steht. */
interface Aufgestellt {
  datei: ArrayBuffer;
  gruppe: Group;
  knoten: Map<string, Object3D[]>;
  /** Fehlt bei Modellen, die sich nicht verwandeln. */
  bewegung: Modellbewegung | null;
}

/** Wohin das Modell rückt, damit es mittig auf dem Boden steht, und wie groß es dann ist. */
interface Rahmen {
  x: number;
  z: number;
  boden: number;
  hoch: number;
  breit: number;
  tief: number;
  /** In dieser Höhe steht die Bildmitte. */
  mitte: number;
}

/** Alles Gezeichnete an einem Objekt: Flächen und Linien, etwa Nähte. */
const netze = (o: Object3D): (Mesh | LineSegments)[] => {
  const alle: (Mesh | LineSegments)[] = [];
  o.traverse((teil) => { if (teil instanceof Mesh || teil instanceof LineSegments) alle.push(teil); });
  return alle;
};

/** Die obersten Knoten, die nicht nur alles zusammenhalten. */
const einzelteile = (o: Object3D): Object3D[] => (o.children.length === 1 && !(o.children[0] instanceof Mesh) ? einzelteile(o.children[0]) : [...o.children]);

/** Der Name aus der Datei; der Lader macht gleiche Namen sonst verschieden. */
const nameVon = (o: Object3D) => String(o.userData.name ?? o.name);

/**
 * Richtet die Bühne ein. Alle Modelle stehen nacheinander im selben Raum.
 *
 * @param flaeche Bekommt die Zeichenfläche und bestimmt ihre Größe.
 * @throws Wenn der Browser kein WebGL kann.
 */
export function richteSchauEin(flaeche: HTMLElement, { tippen, nachBild }: { tippen: (knoten: string | null) => void; nachBild: () => void }): Schauszene {
  const ruhig = wenigBewegung();
  let steht: Aufgestellt | null = null;
  let ansicht: Modellblick | null = null;
  /** Was wirklich dasteht; `ansicht` kann noch laden. */
  let zuletzt: Modellblick | null = null;
  let auswahl: { gewaehlt: string[]; alle: string[] } = { gewaehlt: [], alle: [] };
  /** Wo die Teile in der Gestalt liegen, in der sie Schilder tragen. */
  let lagen = new Map<string, { mitte: Vector3; rechts: number }[]>();
  let beschriftet: Modellblick | null = null;
  const ziel = { ...SCHRAEG, nah: 1, fuellt: 1, x: 0, z: 0, boden: 0, hoch: HOECHST, breit: HOECHST, tief: 0, mitte: HOECHST / 2 };
  const jetzt = { ...ziel };
  let griff = { dreh: 0, neige: 0 };

  /** Misst die Zielgestalt, ohne dass sie schon zu sehen ist. */
  const miss = (gruppe: Group): Rahmen => {
    const alle = netze(gruppe);
    const huelle = new Box3();
    gruppe.position.set(0, 0, 0);
    gruppe.updateMatrixWorld(true);
    const drehung = raum.inhalt.rotation.y;
    raum.inhalt.rotation.y = 0;
    raum.inhalt.updateMatrixWorld(true);
    // Linien misst three.js ohne ihre Gestalt; sie liegen ohnehin auf den Flächen.
    for (const n of alle) if (n instanceof Mesh && istZuSehen(n)) huelle.expandByObject(n, true);
    if (ansicht?.schilder) {
      beschriftet = ansicht;
      lagen = new Map([...(steht?.knoten ?? [])].map(([name, objekte]) => [name, objekte.map((o) => {
        const teil = new Box3();
        for (const n of netze(o)) if (n instanceof Mesh) teil.expandByObject(n, true);
        return { mitte: teil.getCenter(new Vector3()), rechts: teil.max.x };
      })]));
    }
    raum.inhalt.rotation.y = drehung;
    const { x, y, z } = huelle.getSize(new Vector3());
    const vonVorn = ansicht?.vorn || ansicht?.laengs || steht?.bewegung?.gewand;
    const [laenge, hoehe, tiefe] = ansicht?.auf ?? [0.5, 0.5, 0.5];
    return { x: -huelle.min.x - x * laenge, z: -huelle.min.z - z * tiefe, mitte: y * hoehe, boden: -huelle.min.y, hoch: y, breit: vonVorn ? x : Math.hypot(x, z), tief: vonVorn ? z : Math.min(x, z) };
  };
  const istZuSehen = (o: Object3D | null): boolean => !o || (o.visible && istZuSehen(o.parent));

  const faerbe = () => {
    const wand = steht?.bewegung?.wand() ?? 0;
    for (const [name, objekte] of steht?.knoten ?? []) {
      if (!auswahl.alle.includes(name)) continue;
      const licht = MathUtils.lerp(1, WANDLICHT, wand) * (auswahl.gewaehlt.length && !auswahl.gewaehlt.includes(name) ? GEDIMMT : 1);
      for (const m of objekte.flatMap(netze).flatMap((n) => n.material)) {
        if (!(m instanceof MeshStandardMaterial)) continue;
        m.userData.farbe ??= m.color.clone();
        m.color.copy(m.userData.farbe).multiplyScalar(licht);
      }
    }
    raum.boden.material.opacity = BODENSCHATTEN * (1 - wand);
  };

  const naeher = (faktor: number) => {
    ziel.nah = MathUtils.clamp(ziel.nah * faktor, 0.6, 5);
    if (ziel.nah <= 1) raum.zentriere();
  };
  const raum = richteRaumEin(flaeche, {
    ruecke: (sekunden) => {
      const anteil = ruhig ? 1 : 1 - Math.exp(-sekunden * (steht?.bewegung ? TEMPO.gewand : TEMPO.geraet));
      let unterwegs = false;
      for (const feld of Object.keys(ziel) as (keyof typeof ziel)[]) {
        const rest = ziel[feld] - jetzt[feld];
        const fertig = Math.abs(rest) < 0.001 * Math.max(1, Math.abs(ziel[feld]));
        jetzt[feld] = fertig ? ziel[feld] : jetzt[feld] + rest * anteil;
        unterwegs ||= !fertig;
      }
      if (ruhig) steht?.bewegung?.springe();
      return steht?.bewegung?.ruecke(sekunden) || unterwegs;
    },
    stelle: () => {
      const { kamera, inhalt } = raum;
      faerbe();
      inhalt.rotation.y = jetzt.dreh;
      steht?.gruppe.position.set(jetzt.x, jetzt.boden, jetzt.z);
      const halb = Math.tan(MathUtils.degToRad(BLICKWINKEL) / 2);
      const hoch = jetzt.hoch * Math.cos(jetzt.neige) + jetzt.breit * Math.abs(Math.sin(jetzt.neige));
      const abstand = ((Math.max(hoch, jetzt.breit / kamera.aspect) / 2 / halb) * LUFT + jetzt.tief / 2) / jetzt.nah / jetzt.fuellt;
      const { mitte } = jetzt;
      kamera.position.set(0, mitte + Math.sin(jetzt.neige) * abstand, Math.cos(jetzt.neige) * abstand);
      kamera.lookAt(0, mitte, 0);
      return abstand;
    },
    nah: () => jetzt.nah,
    naeher,
    nachBild,
    greife: () => { griff = { dreh: ziel.dreh, neige: ziel.neige }; },
    ziehe: (rechts, unten, maus) => {
      ziel.dreh = griff.dreh + rechts * 0.009;
      jetzt.dreh = MathUtils.lerp(jetzt.dreh, ziel.dreh, 0.6);
      if (maus) ziel.neige = MathUtils.clamp(griff.neige + unten * 0.006, 0.02, 1.4);
    },
    tippe: (objekt) => {
      let o: Object3D | null = objekt ?? null;
      while (o && !steht?.knoten.has(nameVon(o))) o = o.parent;
      tippen(o && nameVon(o));
    },
  });

  const stelleAuf = async (datei: ArrayBuffer): Promise<Aufgestellt> => {
    const { scene: modell, animations } = await new GLTFLoader(nurEingebettetes()).parseAsync(datei, "");
    const huelle = new Box3().setFromObject(modell);
    if (huelle.isEmpty()) throw new Error("Das Modell ist leer.");
    const groesse = huelle.getSize(new Vector3());
    modell.scale.multiplyScalar(HOECHST / Math.max(groesse.x, groesse.y, groesse.z));
    const knoten = new Map<string, Object3D[]>();
    modell.traverse((o) => { if (nameVon(o)) knoten.set(nameVon(o), [...(knoten.get(nameVon(o)) ?? []), o]); });
    for (const o of einzelteile(modell)) eigeneMaterialien(o);
    return { datei, gruppe: new Group().add(modell), knoten, bewegung: bewegungVon(modell, animations) };
  };

  const punkt = new Vector3();
  return {
    zeige: async (neu, datei) => {
      const warGewand = !!steht?.bewegung?.gewand;
      ansicht = neu;
      const frisch = steht?.datei === datei ? null : await stelleAuf(datei);
      // Wer schnell weiterblättert, bekommt nur das zuletzt Gewählte zu sehen.
      if (ansicht !== neu) {
        if (frisch) freigeben(frisch.gruppe);
        return;
      }
      if (frisch) {
        if (steht) {
          raum.inhalt.remove(steht.gruppe);
          freigeben(steht.gruppe);
        }
        steht = frisch;
        beschriftet = null;
        raum.inhalt.add(frisch.gruppe);
      }
      if (!steht) return;
      for (const [name, objekte] of steht.knoten) objekte.forEach((o) => { o.visible = !neu.verborgen?.includes(name); });
      const { gruppe, bewegung } = steht;
      bewegung?.zu(neu.gestalt);
      const rahmen = bewegung ? bewegung.amZiel(() => miss(gruppe)) : miss(gruppe);
      const blick = bewegung?.gewand || rahmen.hoch > rahmen.breit * 1.5 ? AUFRECHT : SCHRAEG;
      const fuellt = neu.fuellt ?? (bewegung?.gewand && !neu.vorn ? MENSCH_FUELLT : 1);
      // Wer Gewänder durchschaltet, vergleicht sie und behält dabei Blickrichtung und Ausschnitt.
      const gleicherBlick = warGewand && !!bewegung?.gewand && zuletzt?.gestalt === neu.gestalt;
      zuletzt = neu;
      Object.assign(ziel, rahmen, { fuellt });
      if (!gleicherBlick) {
        Object.assign(ziel, neu.vorn ? VORN : neu.laengs ? LAENGS : blick, { nah: 1 });
        raum.zentriere();
      }
      jetzt.dreh = Math.atan2(Math.sin(jetzt.dreh), Math.cos(jetzt.dreh));
      if (frisch) {
        Object.assign(jetzt, ziel, { dreh: ziel.dreh - (ruhig || gleicherBlick ? 0 : 0.5) });
        bewegung?.springe();
      }
      raum.wecke();
    },
    hebeHervor: (gewaehlt, alle) => { auswahl = { gewaehlt, alle }; raum.wecke(); },
    drehe: (um) => { ziel.dreh += um; raum.wecke(); },
    naeher: (faktor) => { naeher(faktor); raum.wecke(); },
    schiebe: raum.schiebe,
    stellen: (name) => (lagen.get(name) ?? []).map(({ mitte, rechts }) => {
      const inBild = (p: Vector3) => raum.inhalt.localToWorld(p.add(steht?.gruppe.position ?? punkt.set(0, 0, 0))).project(raum.kamera);
      const rand = inBild(mitte.clone().setX(rechts)).x;
      const { x, y } = inBild(mitte.clone());
      return [((x + 1) / 2) * flaeche.clientWidth, ((1 - y) / 2) * flaeche.clientHeight, (rand - x) * flaeche.clientWidth];
    }),
    schilderdeckung: () => (beschriftet ? MathUtils.clamp(1 - 5 * (steht?.bewegung?.bis(beschriftet.gestalt) ?? 0), 0, 1) : 0),
    schliessen: raum.schliessen,
  };
}
