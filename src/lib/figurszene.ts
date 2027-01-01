import { Group, MathUtils, Mesh, Vector3, type Material, type Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Blick, Figurdaten, Punkt } from "@/lib/bibliothekKapitel";
import { nurEingebettetes } from "@/lib/modellszene";
import { BLICKWINKEL, eigeneMaterialien, richteRaumEin, wenigBewegung } from "@/lib/raum3d";

/** Was die Figur zeigen soll; die Szene geht von selbst dorthin über. */
export interface Figuransicht {
  getragen: string[];
  /** Je Stück die Form, in der es im Modell zu sehen ist. */
  formen: Record<string, string>;
  blick: Blick;
  /** 0 angezogen, 1 ganz auseinandergerückt. */
  zerlegt: number;
}

/** Die Bedienung der Figur. */
export interface Figurszene {
  zeige: (ansicht: Figuransicht) => void;
  /** Dreht um so viel Bogenmaß weiter. */
  drehe: (um: number) => void;
  /** Über 1 rückt näher heran, unter 1 weiter weg. */
  naeher: (faktor: number) => void;
  /** Wählt, ob Ziehen den Ausschnitt verschiebt statt zu drehen. */
  schiebe: (an: boolean) => void;
  /** Wo das Schild eines Stücks ansetzt, in Bildpunkten der Fläche. */
  stelle: (stueck: string) => [number, number];
  /** Gibt Grafikspeicher und Zeichenfläche frei; danach ist die Szene unbrauchbar. */
  schliessen: () => void;
}

/** Die Maße der Szene sind Zentimeter, ein Modell misst in Metern. */
const MASSSTAB = 100;
const NEIGUNG = 0.07;
/** Im Hochformat rücken die Stücke weniger weit zur Seite, sonst lägen sie außerhalb. */
const SCHMAL = 0.62;

const begrenze = MathUtils.clamp;
const weich = MathUtils.smoothstep;

/** Ein Stück der Figur mit seinen Formen und wie weit es schon angezogen ist. */
interface Stueck {
  gruppe: Group;
  formen: Map<string, { knoten: Object3D; materialien: { material: Material; klar: boolean }[] }>;
  da: number;
  soll: number;
}

/** Sortiert die Knoten `stück/form` des Modells nach Stücken. */
function stueckeAus(modell: Object3D, figur: Group): Map<string, Stueck> {
  const stuecke = new Map<string, Stueck>();
  modell.updateMatrixWorld(true);
  const knoten: Object3D[] = [];
  // Der Lader nimmt Schrägstriche aus `name`; der volle Name steht in `userData`.
  modell.traverse((o) => { if (/^[\w-]+\/[\w-]+$/.test(String(o.userData.name ?? ""))) knoten.push(o); });
  for (const o of knoten) {
    const [id, form] = String(o.userData.name).split("/");
    let stueck = stuecke.get(id);
    if (!stueck) {
      stueck = { gruppe: new Group(), formen: new Map(), da: 0, soll: 0 };
      stuecke.set(id, stueck);
      figur.add(stueck.gruppe);
    }
    const rahmen = new Group();
    if (o.parent) rahmen.applyMatrix4(o.parent.matrixWorld);
    rahmen.position.multiplyScalar(MASSSTAB);
    rahmen.scale.multiplyScalar(MASSSTAB);
    rahmen.add(o);
    stueck.gruppe.add(rahmen);
    rahmen.traverse((teil) => { teil.userData.stueck = id; });
    stueck.formen.set(form, { knoten: rahmen, materialien: eigeneMaterialien(rahmen).map((material) => ({ material, klar: material.transparent })) });
  }
  return stuecke;
}

/** Teile, die sich nach einem anderen Stück richten, mit dem Stück, von dem sie abhängen. */
function abhaengige(figur: Group) {
  const teile: { objekt: Object3D; art: "mit" | "ohne" | "haltung"; stueck: string }[] = [];
  figur.traverse((objekt) => {
    for (const art of ["mit", "ohne", "haltung"] as const) {
      const stueck = objekt.userData[art];
      if (typeof stueck === "string") teile.push({ objekt, art, stueck });
    }
  });
  return teile;
}

/**
 * Stellt eine Figur auf, die man Stück für Stück anzieht, dreht und zerlegt.
 *
 * Gezeichnet wird nur, solange sich etwas bewegt und die Fläche zu sehen ist.
 *
 * @param flaeche Bekommt die Zeichenfläche und bestimmt ihre Größe.
 * @param datei   GLB-Datei mit einem Knoten `stück/form` je Form.
 * @param tippen  Wird mit dem Stück gerufen, das jemand antippt.
 * @param nachBild Läuft nach jedem gezeichneten Bild, etwa um Schilder nachzuführen.
 * @throws Wenn die Datei kein lesbares Modell ist oder der Browser kein WebGL kann.
 */
export async function stelleFigurAuf(
  flaeche: HTMLElement,
  datei: ArrayBuffer,
  figurdaten: Figurdaten,
  anfang: Figuransicht,
  { tippen, nachBild }: { tippen: (stueck: string) => void; nachBild: () => void },
): Promise<Figurszene> {
  const { scene: modell } = await new GLTFLoader(nurEingebettetes()).parseAsync(datei, "");
  const figur = new Group();
  const stuecke = stueckeAus(modell, figur);
  const koerper = stuecke.get(figurdaten.koerper);
  if (!koerper) throw new Error(`Dem Modell fehlt der Körper „${figurdaten.koerper}“.`);
  koerper.da = koerper.soll = 1;
  const wege = new Map(figurdaten.stuecke.map((s) => [s.id, { weg: s.weg ?? [0, 0, 0] as Punkt, punkt: s.punkt ?? [0, 100, 0] as Punkt }]));
  const richtetSich = abhaengige(figur);

  const ruhig = wenigBewegung();
  let ansicht = anfang;
  const ort = new Vector3(...anfang.blick.ziel);
  /** Jetziger Stand; der Zielstand steht in `ansicht` und `ziel`. */
  const jetzt = { dreh: anfang.blick.dreh, hoch: anfang.blick.hoch, zerlegt: anfang.zerlegt, eigen: 0, neige: NEIGUNG, nah: 1 };
  const ziel = { eigen: 0, neige: NEIGUNG, nah: 1 };
  const seitlich = () => (raum.kamera.aspect < 0.9 ? SCHMAL : 1);

  const ordne = () => {
    for (const [id, s] of stuecke) {
      s.gruppe.visible = s.da > 0.01;
      if (!s.gruppe.visible) continue;
      const [x, y, z] = wege.get(id)?.weg ?? [0, 0, 0];
      const angekommen = 1 - (1 - s.da) ** 3;
      const weit = weich(jetzt.zerlegt, 0, 1) + (1 - angekommen) * 0.55;
      s.gruppe.position.set(x * seitlich() * weit, y * weit, z * weit);
      const form = s.formen.get(ansicht.formen[id] ?? "standard") ?? s.formen.values().next().value;
      for (const f of s.formen.values()) f.knoten.visible = f === form;
      for (const { material, klar } of form?.materialien ?? []) {
        material.transparent = klar || s.da < 0.98;
        material.opacity = s.da < 0.98 ? begrenze(s.da * 1.6, 0, 1) : 1;
      }
    }
    const angezogen = (id: string) => stuecke.get(id)?.da ?? 0;
    for (const { objekt, art, stueck } of richtetSich) {
      const sitzt = angezogen(stueck) >= 0.6 && jetzt.zerlegt <= 0.25;
      if (art === "mit") objekt.visible = sitzt;
      else if (art === "ohne") objekt.visible = !sitzt;
      else {
        const anteil = weich(angezogen(stueck), 0, 1) * (1 - weich(jetzt.zerlegt, 0, 0.4));
        objekt.traverse((o) => { if (o instanceof Mesh && o.morphTargetInfluences?.length) o.morphTargetInfluences[0] = anteil; });
      }
    }
  };

  const stelle = () => {
    const { kamera } = raum;
    ordne();
    figur.rotation.y = jetzt.dreh + jetzt.eigen;
    const breit = MathUtils.lerp(0.62, kamera.aspect < 0.9 ? 0.72 : 1.02, jetzt.zerlegt) * jetzt.hoch;
    const hoehe = Math.max(jetzt.hoch, breit / kamera.aspect) / jetzt.nah;
    const abstand = hoehe / 2 / Math.tan(MathUtils.degToRad(BLICKWINKEL) / 2);
    kamera.position.set(ort.x, ort.y + Math.sin(jetzt.neige) * abstand, ort.z + Math.cos(jetzt.neige) * abstand);
    kamera.lookAt(ort);
    return abstand;
  };

  const naeher = (faktor: number) => {
    ziel.nah = begrenze(ziel.nah * faktor, 0.7, 6);
    // Wer alles sehen will, will es in der Mitte sehen.
    if (ziel.nah <= 1) raum.zentriere();
  };

  const ruecke = (sekunden: number): boolean => {
    const anteil = ruhig ? 1 : 1 - Math.exp(-sekunden * 4.2);
    let unterwegs = false;
    const zu = (von: number, nach: number, gewicht = 1) => {
      if (Math.abs(nach - von) * gewicht < 0.0008) return nach;
      unterwegs = true;
      return von + (nach - von) * anteil;
    };
    jetzt.zerlegt = zu(jetzt.zerlegt, ansicht.zerlegt);
    jetzt.eigen = zu(jetzt.eigen, ziel.eigen);
    jetzt.neige = zu(jetzt.neige, ziel.neige);
    jetzt.nah = zu(jetzt.nah, ziel.nah);
    jetzt.dreh = zu(jetzt.dreh, ansicht.blick.dreh);
    jetzt.hoch = zu(jetzt.hoch, ansicht.blick.hoch, 0.01);
    const [x, y, z] = ansicht.blick.ziel;
    ort.set(zu(ort.x, x, 0.02), zu(ort.y, y, 0.02), zu(ort.z, z, 0.02));
    for (const s of stuecke.values()) {
      if (s.da === s.soll) continue;
      const schritt = ruhig ? 1 : sekunden * 1.7;
      s.da = s.da < s.soll ? Math.min(s.soll, s.da + schritt) : Math.max(s.soll, s.da - schritt);
      unterwegs = true;
    }
    return unterwegs;
  };

  const trage = () => { for (const [id, s] of stuecke) if (s !== koerper) s.soll = ansicht.getragen.includes(id) ? 1 : 0; };
  trage();
  for (const s of stuecke.values()) s.da = s.soll;

  let griff = { eigen: 0, neige: 0 };
  const raum = richteRaumEin(flaeche, {
    ruecke,
    stelle,
    nah: () => jetzt.nah,
    naeher,
    nachBild,
    greife: () => { griff = { eigen: ziel.eigen, neige: ziel.neige }; },
    ziehe: (rechts, unten, maus) => {
      ziel.eigen = griff.eigen + rechts * 0.009;
      jetzt.eigen = MathUtils.lerp(jetzt.eigen, ziel.eigen, 0.6);
      if (maus) ziel.neige = begrenze(griff.neige + unten * 0.006, -0.5, 1.1);
    },
    tippe: (objekt) => {
      const stueck = objekt?.userData.stueck;
      if (stueck && stueck !== figurdaten.koerper) tippen(stueck);
    },
  });
  raum.inhalt.add(figur);
  raum.wecke();

  const punkt = new Vector3();
  return {
    zeige: (neu) => {
      const vorher = ansicht;
      ansicht = neu;
      trage();
      for (const [id, s] of stuecke) if (!ruhig && s.da > 0.5 && neu.formen[id] !== vorher.formen[id]) s.da = 0.35;
      if (neu.blick !== vorher.blick) {
        // Nach mehreren Umdrehungen nimmt die Figur den kürzesten Weg zurück.
        jetzt.eigen = Math.atan2(Math.sin(jetzt.eigen), Math.cos(jetzt.eigen));
        Object.assign(ziel, { eigen: 0, neige: NEIGUNG, nah: 1 });
        raum.zentriere();
      }
      raum.wecke();
    },
    drehe: (um) => { ziel.eigen += um; raum.wecke(); },
    naeher: (faktor) => { naeher(faktor); raum.wecke(); },
    schiebe: raum.schiebe,
    stelle: (id) => {
      const lage = wege.get(id);
      if (!lage) return [0, 0];
      punkt.set(lage.punkt[0] - lage.weg[0] * (1 - seitlich()), lage.punkt[1], lage.punkt[2]);
      figur.localToWorld(punkt).project(raum.kamera);
      return [((punkt.x + 1) / 2) * flaeche.clientWidth, ((1 - punkt.y) / 2) * flaeche.clientHeight];
    },
    schliessen: raum.schliessen,
  };
}
