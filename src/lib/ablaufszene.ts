import {
  AnimationMixer, BufferAttribute, BufferGeometry, Group, LineBasicMaterial, LineSegments, MathUtils, SkinnedMesh, Vector3,
  type AnimationAction, type Object3D,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { freigeben, nurEingebettetes } from "@/lib/modellszene";
import { pulverdampf, type Schuss } from "@/lib/pulverdampf";
import { BLICKWINKEL, eigeneMaterialien, richteRaumEin, wenigBewegung } from "@/lib/raum3d";

export type Blickrichtung = "schraeg" | "vorn" | "links" | "rechts" | "hinten" | "oben";

/** Die Bedienung der Bühne, auf der Menschen etwas vormachen. */
export interface Ablaufszene {
  /**
   * Stellt ein Modell auf und spult eine seiner Bewegungen an den Anfang.
   *
   * @throws Wenn die Datei kein lesbares Modell ist oder die Bewegung nicht enthält.
   */
  zeige: (bewegung: string, datei: ArrayBuffer) => Promise<void>;
  dauer: () => number;
  /** Springt zu einer Zeit in Sekunden und hält dort an. */
  springe: (zeit: number) => void;
  /** Spielt ab der gegenwärtigen Zeit bis `bis`. */
  spiele: (bis: number) => void;
  halte: () => void;
  /** 1 ist die Geschwindigkeit im Modell. */
  tempo: (wert: number) => void;
  blicke: (richtung: Blickrichtung) => void;
  drehe: (um: number) => void;
  naeher: (faktor: number) => void;
  schiebe: (an: boolean) => void;
  /** Gibt Grafikspeicher und Zeichenfläche frei; danach ist die Szene unbrauchbar. */
  schliessen: () => void;
}

/** Der Bildausschnitt einer Bewegung in Zentimetern. */
interface Rahmen {
  x: number;
  y: number;
  z: number;
  hoch: number;
  halb: number;
  /** Der Ausschnitt geht mit den Leuten mit. */
  folge?: boolean;
  /** Legt Kreuze in diesem Abstand auf den Boden, damit man die Schritte zählen kann. */
  schritt?: number;
}

interface Aufgestellt {
  datei: ArrayBuffer;
  modell: Object3D;
  mischer: AnimationMixer;
  clips: Map<string, () => AnimationAction>;
  leute: Object3D[];
  rahmen: Record<string, Rahmen>;
  rauch: Record<string, Schuss[]>;
}

const BLICKE: Record<Blickrichtung, { dreh: number; neige: number }> = {
  schraeg: { dreh: -0.55, neige: 0.16 },
  vorn: { dreh: 0, neige: 0.05 },
  links: { dreh: -Math.PI / 2, neige: 0.05 },
  rechts: { dreh: Math.PI / 2, neige: 0.05 },
  hinten: { dreh: Math.PI, neige: 0.05 },
  oben: { dreh: 0, neige: 1.35 },
};
/** Mehrere Glieder verdecken einander; von etwas höher sieht man auch das hinterste. */
const NEIGE_GRUPPE = 0.3;
const LUFT = 1.02;
/** Halbe Breite, die ein Mann mit Gewehr braucht, in Zentimetern. */
const EIN_MANN = 90;
/** In der Gruppe stehen die Vordersten näher an der Kamera; um diesen Anteil der Breite rückt sie zurück. */
const VORDERE = 0.85;
/** So weit reichen die Schatten; breitere Gruppen werden kleiner aufgestellt. */
const PLATZ = 130;
const ZENTIMETER_JE_METER = 100;
const KREUZE = 7;
const KREUZARM = 0.07;

/** Kreuze auf dem Boden, zum Rand hin blasser. Im Abstand 1, die Szene zieht sie auf die Schrittlänge. */
function schrittkreuze(): LineSegments {
  const punkte: number[] = [];
  const farben: number[] = [];
  for (let x = -KREUZE; x <= KREUZE; x++) {
    for (let z = -KREUZE; z <= KREUZE; z++) {
      const deckung = Math.max(0, 1 - Math.hypot(x, z) / KREUZE) ** 0.7;
      for (const [dx, dz] of [[-KREUZARM, 0], [KREUZARM, 0], [0, -KREUZARM], [0, KREUZARM]]) {
        punkte.push(x + dx, 0.005, z + dz);
        farben.push(0.3, 0.26, 0.2, deckung);
      }
    }
  }
  const form = new BufferGeometry();
  form.setAttribute("position", new BufferAttribute(new Float32Array(punkte), 3));
  form.setAttribute("color", new BufferAttribute(new Float32Array(farben), 4));
  return new LineSegments(form, new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }));
}

/**
 * Richtet eine Bühne ein, auf der Menschen Bewegungen vormachen.
 *
 * Bildausschnitt und Schüsse stehen am obersten Knoten des Modells
 * (`extras.rahmen`, `extras.rauch`), die Leute tragen `extras.mann`.
 *
 * @param flaeche  Bekommt die Zeichenfläche und bestimmt ihre Größe.
 * @param beiZeit  Meldet nach jedem Bild die Zeit und ob es noch läuft.
 * @throws Wenn der Browser kein WebGL kann.
 */
export function richteAblaufEin(flaeche: HTMLElement, beiZeit: (zeit: number, laeuft: boolean) => void): Ablaufszene {
  const ruhig = wenigBewegung();
  /** Alles darin misst in Zentimetern. */
  const welt = new Group();
  const kreuze = schrittkreuze();
  welt.add(kreuze);
  let steht: Aufgestellt | null = null;
  let gewuenscht: string | null = null;
  let aktion: AnimationAction | null = null;
  let rahmen: Rahmen = { x: 0, y: 90, z: 0, hoch: 200, halb: 70 };
  let dampf = pulverdampf([]);
  let zeit = 0;
  let bis: number | null = null;
  let tempo = 1;
  const ziel = { ...BLICKE.schraeg, nah: 1 };
  const jetzt = { ...ziel };
  let griff = { dreh: 0, neige: 0 };

  const ende = () => aktion?.getClip().duration ?? 0;
  const stelleLeute = () => {
    if (!steht || !aktion) return;
    // Genau am Ende spränge eine wiederholte Bewegung an den Anfang zurück.
    aktion.time = Math.min(zeit, ende() - 0.001);
    steht.mischer.update(0);
    dampf.stelle(zeit);
  };
  const ort = new Vector3();
  const mitteDerLeute = () => {
    ort.set(0, 0, 0);
    if (!steht || !rahmen.folge) return ort;
    const punkt = new Vector3();
    welt.updateWorldMatrix(true, true);
    for (const mann of steht.leute) ort.add(welt.worldToLocal(mann.getWorldPosition(punkt)));
    return ort.divideScalar(steht.leute.length || 1);
  };

  const naeher = (faktor: number) => {
    ziel.nah = MathUtils.clamp(ziel.nah * faktor, 0.6, 6);
    if (ziel.nah <= 1) raum.zentriere();
  };
  const raum = richteRaumEin(flaeche, {
    ruecke: (sekunden) => {
      const anteil = ruhig ? 1 : 1 - Math.exp(-sekunden * 6);
      let unterwegs = false;
      for (const feld of ["dreh", "neige", "nah"] as const) {
        const rest = ziel[feld] - jetzt[feld];
        const fertig = Math.abs(rest) < 0.001;
        jetzt[feld] = fertig ? ziel[feld] : jetzt[feld] + rest * anteil;
        unterwegs ||= !fertig;
      }
      if (bis !== null) {
        zeit = Math.min(bis, zeit + sekunden * tempo);
        if (zeit >= bis) bis = null;
        stelleLeute();
      }
      return bis !== null || unterwegs;
    },
    stelle: () => {
      const { kamera, inhalt } = raum;
      const mass = Math.min(1, PLATZ / rahmen.halb);
      const { x, z } = mitteDerLeute();
      const [mitteX, mitteZ] = [x + rahmen.x, z + rahmen.z];
      kreuze.visible = !!rahmen.schritt;
      if (rahmen.schritt) {
        kreuze.scale.setScalar(rahmen.schritt);
        kreuze.position.set(Math.round(mitteX / rahmen.schritt), 0, Math.round(mitteZ / rahmen.schritt)).multiplyScalar(rahmen.schritt);
      }
      welt.scale.setScalar(mass);
      welt.position.set(-mitteX * mass, 0, -mitteZ * mass);
      inhalt.rotation.y = jetzt.dreh;
      const halb = Math.tan(MathUtils.degToRad(BLICKWINKEL) / 2);
      const hoch = rahmen.hoch * Math.cos(jetzt.neige) + 2 * rahmen.halb * Math.sin(jetzt.neige);
      const abstand = (((mass * Math.max(hoch / 2, rahmen.halb / kamera.aspect)) / halb) * LUFT + mass * Math.max(0, rahmen.halb - EIN_MANN) * VORDERE) / jetzt.nah;
      const mitte = rahmen.y * mass * Math.cos(jetzt.neige);
      kamera.position.set(0, mitte + Math.sin(jetzt.neige) * abstand, Math.cos(jetzt.neige) * abstand);
      kamera.lookAt(0, mitte, 0);
      return abstand;
    },
    nah: () => jetzt.nah,
    naeher,
    nachBild: () => beiZeit(zeit, bis !== null),
    greife: () => { griff = { dreh: ziel.dreh, neige: ziel.neige }; },
    ziehe: (rechts, unten, maus) => {
      ziel.dreh = griff.dreh + rechts * 0.009;
      jetzt.dreh = MathUtils.lerp(jetzt.dreh, ziel.dreh, 0.6);
      if (maus) ziel.neige = MathUtils.clamp(griff.neige + unten * 0.006, 0.02, 1.4);
    },
    tippe: () => {},
  });
  raum.inhalt.add(welt);

  const stelleAuf = async (datei: ArrayBuffer): Promise<Aufgestellt> => {
    const { scene: modell, animations } = await new GLTFLoader(nurEingebettetes()).parseAsync(datei, "");
    eigeneMaterialien(modell);
    const leute: Object3D[] = [];
    let angaben: Pick<Aufgestellt, "rahmen" | "rauch"> = { rahmen: {}, rauch: {} };
    modell.traverse((o) => {
      // Die Hülle eines bewegten Körpers folgt der Bewegung nicht und blendete ihn am Bildrand aus.
      if (o instanceof SkinnedMesh) o.frustumCulled = false;
      // Getippt wird hier nichts; das Suchen in zwölf bewegten Körpern hielte nur auf.
      o.raycast = () => {};
      if (o.userData.mann) leute.push(o);
      if (o.userData.rahmen) angaben = { rahmen: o.userData.rahmen, rauch: o.userData.rauch ?? {} };
    });
    modell.scale.multiplyScalar(ZENTIMETER_JE_METER);
    const mischer = new AnimationMixer(modell);
    return { datei, modell, mischer, leute, ...angaben, clips: new Map(animations.map((a) => [a.name, () => mischer.clipAction(a)])) };
  };

  const blicke = (richtung: Blickrichtung) => {
    const neu = BLICKE[richtung];
    const weg = neu.dreh - jetzt.dreh;
    Object.assign(ziel, { dreh: jetzt.dreh + Math.atan2(Math.sin(weg), Math.cos(weg)), neige: richtung === "schraeg" && (steht?.leute.length ?? 0) > 1 ? NEIGE_GRUPPE : neu.neige });
    raum.wecke();
  };

  return {
    zeige: async (bewegung, datei) => {
      gewuenscht = bewegung;
      bis = null;
      const frisch = steht?.datei === datei ? null : await stelleAuf(datei);
      // Wer schnell weiterblättert, bekommt nur das zuletzt Gewählte zu sehen.
      if (gewuenscht !== bewegung) {
        if (frisch) freigeben(frisch.modell);
        return;
      }
      if (frisch) {
        if (steht) {
          welt.remove(steht.modell);
          freigeben(steht.modell);
        }
        steht = frisch;
        welt.add(frisch.modell);
      }
      const starte = steht?.clips.get(bewegung);
      if (!starte) throw new Error(`Die Bewegung „${bewegung}“ fehlt im Modell.`);
      aktion?.stop();
      aktion = starte().reset().play();
      rahmen = steht?.rahmen[bewegung] ?? rahmen;
      welt.remove(dampf.gruppe);
      dampf.schliessen();
      dampf = pulverdampf(steht?.rauch[bewegung] ?? []);
      welt.add(dampf.gruppe);
      zeit = 0;
      stelleLeute();
      ziel.nah = 1;
      raum.zentriere();
      if (frisch) {
        blicke("schraeg");
        Object.assign(jetzt, ziel);
      }
      raum.wecke();
    },
    dauer: ende,
    springe: (neu) => { bis = null; zeit = MathUtils.clamp(neu, 0, ende()); stelleLeute(); raum.wecke(); },
    spiele: (neu) => { bis = Math.min(neu, ende()); raum.wecke(); },
    halte: () => { bis = null; raum.wecke(); },
    tempo: (wert) => { tempo = wert; },
    blicke,
    drehe: (um) => { ziel.dreh += um; raum.wecke(); },
    naeher: (faktor) => { naeher(faktor); raum.wecke(); },
    schiebe: raum.schiebe,
    schliessen: () => { dampf.schliessen(); raum.schliessen(); },
  };
}
