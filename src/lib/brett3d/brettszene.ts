import {
  CanvasTexture, CircleGeometry, CylinderGeometry, Color, ExtrudeGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, Path, Quaternion, SRGBColorSpace, Shape, ShapeGeometry, TorusGeometry, Vector3,
  type Object3D,
} from "three";
import { freigeben } from "@/lib/modellszene";
import { BLICKWINKEL, richteRaumEin, wenigBewegung } from "@/lib/raum3d";
import { OHNE_GEDRAENGE, SIEBENECK, ZABEL, brettVon, istFlaeche, istHausbrett, siebeneckEcke, type Brettart } from "@/lib/spiele/bretter";
import { ablagehoehe, hatRand, istZuSehen, liegtDaneben, steinlagen } from "@/lib/spiele/lage";
import { HAND, aufBrett, type Farbe, type Sache, type Stein } from "@/lib/spiele/typen";
import { LIEGT, figurform, rundform, sachform, steinhoehe, wuerfelform, type Teil } from "./formen";

/** Was die Bühne zeigen soll; dieselben Angaben wie für das gezeichnete Brett. */
export interface Brettstand {
  art: Brettart;
  steine: readonly Stein[];
  /** Zwei Steine eines Hauses liegen aufeinander. */
  paarweise?: boolean;
  /** Diese Farbe ist der Hase der Hasenjagd. */
  hase?: Farbe;
  /** Platz neben dem Brett für Steine in der Hand und geschlagene. */
  ablage?: boolean;
  zeige?: readonly string[];
  blass?: readonly string[];
  gewaehlt?: string;
  tippbar?: ReadonlySet<string>;
  /** Die Würfel und der wievielte Wurf es ist; eine neue Zahl lässt sie rollen. */
  wuerfel?: { augen: readonly number[]; wurf: number };
  /** Auf dem Tisch liegen nur Würfel, groß in der Mitte. */
  nurWuerfel?: boolean;
}

/** Die Bedienung eines Spielbretts in 3D. */
export interface Brettszene {
  /**
   * Stellt das Brett auf oder zieht die Steine an ihren neuen Ort.
   *
   * @param zeichnung Das leere Brett als Zeichnung; sie wird zur Oberfläche.
   */
  zeige: (stand: Brettstand, zeichnung: SVGSVGElement) => void;
  drehe: (um: number) => void;
  /** Über 1 rückt näher heran, unter 1 weiter weg. */
  naeher: (faktor: number) => void;
  /** Wählt, ob Ziehen den Ausschnitt verschiebt statt zu drehen. */
  schiebe: (an: boolean) => void;
  /** Gibt Grafikspeicher und Zeichenfläche frei; danach ist die Szene unbrauchbar. */
  schliessen: () => void;
}

/** So breit steht das größte Maß eines Bretts im Raum, damit Licht und Schatten passen. */
const RAUMMASS = 190;
const DICKE = 5;
const LUFT = 1.04;
const BLICK = { dreh: 0, neige: 0.86 };
const NEIGE = { min: 0.22, max: 1.5 };
const DREHTEMPO = 7;
const MAUS_DREHT = 0.008;
const FINGER_DREHT = 0.009;

const FARBWERT: Record<Farbe, string> = {
  hell: "#ecd9b0", dunkel: "#4a3226", gruen: "#5f8f4e", rot: "#a63a2b", schwarz: "#2c2622", weiss: "#f7f3ea",
  saturn: "#2c2622", jupiter: "#5f8f4e", mars: "#b9402f", sonne: "#f0bb35", venus: "#7c5aa6", merkur: "#e08fa8", mond: "#f7f3ea",
};
const DUNKLE: readonly Farbe[] = ["dunkel", "gruen", "rot", "schwarz", "saturn", "jupiter", "mars", "venus"];
const GOLD = "#ffc124";

/** Wie weit sich etwas beim Ziehen hebt: gar nicht, wie ein Spielstein, oder geworfen. */
const ROLLT: readonly Sache[] = ["Kugel", "Ziel", "Kreisel"];
const FLIEGT: readonly Sache[] = ["Ball", "Münze", "Feldstein", "Bohne", "Ringlein", "Knöchel", "Kranz"];
const GEHT: readonly Sache[] = ["Mensch", "Kind", "Reiter", "Blinder", "Hirsch"];

function bogen(stein: Stein, weit: number): (t: number) => number {
  const { sache } = stein;
  const wurf = (hoch: number) => (t: number) => hoch * 4 * t * (1 - t);
  if (!sache) return wurf(Math.min(26, 5 + weit * 0.14));
  if (ROLLT.includes(sache)) return () => 0;
  if (FLIEGT.includes(sache)) return wurf(Math.min(46, weit * 0.42));
  if (GEHT.includes(sache)) return (t) => Math.abs(Math.sin(t * Math.PI * Math.max(2, Math.round(weit / 14)))) * 1.8;
  return wurf(Math.min(8, weit * 0.15));
}

/** Ein Stein auf dem Weg von einem Ort zum anderen. */
interface Spielding {
  gestalt: string;
  gruppe: Group;
  /** Dreht sich beim Rollen für sich. */
  innen: Group;
  von: Vector3;
  nach: Vector3;
  drehVon: Quaternion;
  drehNach: Quaternion;
  hoch: (t: number) => number;
  /** 0 am Anfang des Wegs, 1 am Ziel. */
  anteil: number;
  dauer: number;
  rollradius: number;
}

interface Rollwuerfel {
  gruppe: Group;
  von: Vector3;
  nach: Vector3;
  ende: Quaternion;
  achse: Vector3;
  umdrehungen: number;
  anteil: number;
  /** Wartet so lange, damit die Würfel nicht im Gleichschritt rollen. */
  wartet: number;
}

const weich = (t: number) => t * t * (3 - 2 * t);
/** Wie hoch ein geworfener Würfel noch springt: dreimal, jedes Mal niedriger. */
const sprunghoehe = (t: number) => (t < 0.5 ? 3.2 * Math.sin((Math.PI * t) / 0.5) : t < 0.78 ? 0.9 * Math.sin((Math.PI * (t - 0.5)) / 0.28) : t < 0.93 ? 0.25 * Math.sin((Math.PI * (t - 0.78)) / 0.15) : 0);

const AUS_DER_ZEICHNUNG = ["fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "opacity", "font-size", "font-weight", "text-anchor"] as const;
const BILDPUNKTE = 1800;

/** Macht aus der Zeichnung des leeren Bretts ein Bild; ihre Farben stehen sonst nur im Stylesheet der Seite. */
async function alsOberflaeche(zeichnung: SVGSVGElement): Promise<CanvasTexture> {
  const kopie = zeichnung.cloneNode(true) as SVGSVGElement;
  const [echte, neue] = [zeichnung, kopie].map((z) => [...z.querySelectorAll<SVGElement>("*")]);
  echte.forEach((teil, i) => {
    const stil = getComputedStyle(teil);
    for (const was of AUS_DER_ZEICHNUNG) neue[i].style.setProperty(was, stil.getPropertyValue(was));
    neue[i].style.setProperty("font-family", "sans-serif");
  });
  const { width, height } = zeichnung.viewBox.baseVal;
  const mal = BILDPUNKTE / Math.max(width, height);
  const flaeche = document.createElement("canvas");
  flaeche.width = Math.round(width * mal);
  flaeche.height = Math.round(height * mal);
  kopie.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  kopie.setAttribute("width", String(flaeche.width));
  kopie.setAttribute("height", String(flaeche.height));
  kopie.removeAttribute("class");
  kopie.removeAttribute("style");
  const bild = new Image();
  bild.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(kopie))}`;
  await bild.decode();
  flaeche.getContext("2d")!.drawImage(bild, 0, 0, flaeche.width, flaeche.height);
  const oberflaeche = new CanvasTexture(flaeche);
  oberflaeche.colorSpace = SRGBColorSpace;
  oberflaeche.anisotropy = 8;
  return oberflaeche;
}

/** Der Umriss eines Bretts von oben, die Mitte auf 0. */
function umriss(art: Brettart): Shape {
  const { breite, hoehe } = brettVon(art);
  if (art === "welt" || art === "sphaeren") return new Shape().absarc(0, 0, breite / 2 - 1.5, 0, Math.PI * 2, false) as Shape;
  const form = new Shape();
  if (art === "planeten") {
    const mitte = SIEBENECK.mass / 2;
    Array.from({ length: SIEBENECK.seiten }, (_, n) => siebeneckEcke(n)).forEach((e, n) => (n ? form.lineTo(e.x - mitte, mitte - e.y) : form.moveTo(e.x - mitte, mitte - e.y)));
    form.closePath();
    return form;
  }
  const [x, y, r] = [breite / 2, hoehe / 2, 4];
  const pfad: Path = form;
  pfad.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  return form;
}

function brettkoerper(art: Brettart): { gruppe: Group; oben: Mesh<ShapeGeometry, MeshStandardMaterial> } {
  const { breite, hoehe } = brettVon(art);
  const form = umriss(art);
  const seite = new MeshStandardMaterial({ color: art === "platz" ? "#93a26d" : "#9a7246", roughness: 0.75 });
  const koerper = new Mesh(new ExtrudeGeometry(form, { depth: DICKE - 0.3, bevelEnabled: false, curveSegments: 48 }).rotateX(-Math.PI / 2), seite);
  koerper.castShadow = true;
  const flaeche = new ShapeGeometry(form, 48);
  const [ort, uv] = [flaeche.attributes.position, flaeche.attributes.uv];
  for (let i = 0; i < ort.count; i++) uv.setXY(i, ort.getX(i) / breite + 0.5, ort.getY(i) / hoehe + 0.5);
  const oben = new Mesh(flaeche.rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: art === "platz" ? "#e9eedb" : "#f1e4c9", roughness: 0.82 }));
  oben.position.y = DICKE;
  oben.receiveShadow = true;
  const gruppe = new Group();
  gruppe.add(koerper, oben);
  return { gruppe, oben };
}

/** So viele Steine liegen neben dem Brett aufeinander. */
const STAPEL = 3;
/** So viel weiter vom Brett weg als gezeichnet, in Millimetern: Der vordere Stapel verdeckte sonst die erste Reihe. */
const ABGERUECKT = 7;

interface Platz {
  x: number;
  y: number;
  z: number;
  dreh: number;
}

/**
 * Wo jeder Stein steht, in Millimetern um die Mitte des Bretts. Was in der
 * Zeichnung übereinanderragt, liegt hier wirklich aufeinander.
 */
function plaetze({ art, steine, paarweise }: Brettstand): Map<string, Platz> {
  const { breite, hoehe, stein: r, punkte, ablagen } = brettVon(art);
  const h = steinhoehe(r);
  const gruppen = new Map<string, Stein[]>();
  for (const s of steine) if (istZuSehen(art, s)) { const ort = liegtDaneben(s) ? `${s.ort === HAND} ${s.ort === "weg"} ${s.farbe}` : s.ort; gruppen.set(ort, [...(gruppen.get(ort) ?? []), s]); }
  const gezeichnet = steinlagen(art, steine, paarweise);
  const wo = new Map<string, Platz>();
  for (const gruppe of gruppen.values()) {
    const daneben = liegtDaneben(gruppe[0]);
    const erster = gezeichnet.get(gruppe[0].id)!;
    const eigene = ablagen?.[gruppe[0].farbe];
    const richtung = Math.sign(eigene ? breite / 2 - erster.x : erster.x < breite / 2 ? 1 : -1);
    gruppe.forEach((s, i) => {
      const { x, y, dreh = 0 } = gezeichnet.get(s.id)!;
      const platz = { x: x - breite / 2, y: daneben ? 0 : DICKE, z: y - hoehe / 2, dreh: MathUtils.degToRad(dreh) };
      if (daneben) {
        const hintereinander = s.art ? i : Math.floor(i / STAPEL);
        const jeReihe = Math.max(1, Math.floor((breite * 0.46) / (2 * r + 1)));
        platz.x = erster.x - breite / 2 + richtung * (hintereinander % jeReihe) * (2 * r + 1);
        const nachAussen = Math.floor(hintereinander / jeReihe) * (2 * r + 1) + (erster.y > hoehe / 2 ? ABGERUECKT : 0);
        platz.z = erster.y - hoehe / 2 + Math.sign(erster.y - hoehe / 2) * nachAussen;
        if (!s.art) platz.y = (i % STAPEL) * h;
      } else if (istHausbrett(art) && !s.ort.endsWith("+")) {
        const { x: px, y: py, innen } = punkte.get(s.ort) ?? {};
        const jeLage = paarweise ? 1 : OHNE_GEDRAENGE[art];
        const weit = r + (i % jeLage) * 2 * r;
        // Wer auf den Wiedereinstieg wartet, steht auf keinem Haus.
        if (innen) Object.assign(platz, { x: px! + innen[0] * weit - breite / 2, z: py! + innen[1] * weit - hoehe / 2, y: DICKE + Math.floor(i / jeLage) * h });
      }
      wo.set(s.id, platz);
    });
  }
  return wo;
}

const AUFRECHT = new Vector3(0, 1, 0);
const NACH_VORN = new Vector3(0, 0, 1);

/**
 * Ein Spielbrett zum Drehen, mit Steinen, die gehoben und gesetzt werden.
 *
 * @param flaeche Bekommt die Zeichenfläche und bestimmt ihre Größe.
 * @param tippe Jemand hat einen Punkt des Bretts angetippt, der sich antippen lässt.
 * @throws Wenn der Browser kein WebGL kann.
 */
export function richteBrettEin(flaeche: HTMLElement, tippe: (ort: string) => void): Brettszene {
  const stoffe = new Map<string, MeshStandardMaterial>();
  const stoff = (farbe: string, rau = 0.55) => {
    const da = stoffe.get(farbe) ?? new MeshStandardMaterial({ color: new Color(farbe), roughness: rau });
    stoffe.set(farbe, da);
    return da;
  };
  const gold = new MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.35, roughness: 0.4 });
  const weiss = new MeshStandardMaterial({ color: "#ffffff", roughness: 0.5 });
  const unsichtbar = new MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const baue = (teile: readonly Teil[], farbe: Farbe) => {
    const g = new Group();
    for (const t of teile) {
      const netz = new Mesh(t.form, stoff(t.farbe ?? (t.nut ? (DUNKLE.includes(farbe) ? "#d8bf98" : "#8a6b4a") : FARBWERT[farbe])));
      netz.castShadow = netz.receiveShadow = true;
      g.add(netz);
    }
    return g;
  };

  const blick = { dreh: BLICK.dreh, neige: BLICK.neige, nah: 1 };
  const soll = { ...blick };
  let griff = { dreh: 0, neige: 0 };
  let stand: Brettstand | null = null;
  let brett: ReturnType<typeof brettkoerper> | null = null;
  let maske = 0;
  const dinge = new Map<string, Spielding>();
  let wuerfel: Rollwuerfel[] = [];
  let letzterWurf = "";
  const alles = new Group();
  const zeichen = new Group();

  /** Der Platz, den Brett, Ablage und Würfel zusammen einnehmen, von der Mitte aus. */
  const rahmen = { x: 1, vorn: 1, hinten: 1, hoch: 1 };

  const stelle = () => {
    const { kamera } = raum;
    const richtung = new Vector3(Math.sin(blick.dreh) * Math.cos(blick.neige), Math.sin(blick.neige), Math.cos(blick.dreh) * Math.cos(blick.neige));
    const rechts = new Vector3(Math.cos(blick.dreh), 0, -Math.sin(blick.dreh));
    const auf = new Vector3().crossVectors(richtung, rechts);
    const halbHoch = Math.tan(MathUtils.degToRad(BLICKWINKEL) / 2);
    const mitte = new Vector3(0, 0, (rahmen.vorn - rahmen.hinten) / 2).multiplyScalar(alles.scale.x);
    let weit = 60;
    for (const x of [-rahmen.x, rahmen.x]) for (const y of [0, rahmen.hoch]) for (const z of [-rahmen.hinten, rahmen.vorn]) {
      const p = new Vector3(x, y, z).multiplyScalar(alles.scale.x).sub(mitte);
      weit = Math.max(weit, p.dot(richtung) + Math.max(Math.abs(p.dot(rechts)) / (halbHoch * kamera.aspect), Math.abs(p.dot(auf)) / halbHoch));
    }
    const abstand = (weit * LUFT) / blick.nah;
    kamera.position.copy(mitte).addScaledVector(richtung, abstand);
    kamera.lookAt(mitte);
    return abstand;
  };

  const rueckeDing = (d: Spielding, sekunden: number) => {
    if (d.anteil >= 1) return false;
    d.anteil = wenigBewegung() ? 1 : Math.min(1, d.anteil + sekunden / d.dauer);
    const t = weich(d.anteil);
    d.gruppe.position.lerpVectors(d.von, d.nach, t);
    d.gruppe.position.y += d.hoch(t);
    d.gruppe.quaternion.slerpQuaternions(d.drehVon, d.drehNach, t);
    if (d.rollradius) {
      const weg = d.nach.clone().sub(d.von);
      const achse = new Vector3(weg.z, 0, -weg.x).normalize();
      d.innen.position.y = d.rollradius;
      d.innen.quaternion.setFromAxisAngle(achse, (weg.length() * t) / d.rollradius);
      d.innen.children[0].position.y = -d.rollradius;
    }
    return d.anteil < 1;
  };
  const WURFDAUER = 0.95;
  const rueckeWuerfel = (w: Rollwuerfel, sekunden: number) => {
    if (w.anteil >= 1) return false;
    if (w.wartet > 0) { w.wartet -= sekunden; w.gruppe.visible = false; return true; }
    w.gruppe.visible = true;
    w.anteil = wenigBewegung() ? 1 : Math.min(1, w.anteil + sekunden / WURFDAUER);
    const s = 1 - (1 - w.anteil) ** 2;
    w.gruppe.position.lerpVectors(w.von, w.nach, s);
    w.gruppe.position.y += sprunghoehe(w.anteil) * w.nach.y * 2;
    w.gruppe.quaternion.setFromAxisAngle(w.achse, (1 - s) * w.umdrehungen * Math.PI).multiply(w.ende);
    return w.anteil < 1;
  };

  const raum = richteRaumEin(flaeche, {
    ruecke: (sekunden) => {
      const anteil = wenigBewegung() ? 1 : 1 - Math.exp(-sekunden * DREHTEMPO);
      let unterwegs = false;
      for (const was of ["dreh", "neige", "nah"] as const) {
        const rest = soll[was] - blick[was];
        blick[was] = Math.abs(rest) < 0.001 ? soll[was] : blick[was] + rest * anteil;
        unterwegs ||= blick[was] !== soll[was];
      }
      for (const d of dinge.values()) unterwegs = rueckeDing(d, sekunden) || unterwegs;
      for (const w of wuerfel) unterwegs = rueckeWuerfel(w, sekunden) || unterwegs;
      return unterwegs;
    },
    stelle,
    nah: () => soll.nah,
    naeher: (faktor) => { soll.nah = MathUtils.clamp(soll.nah * faktor, 0.8, 4); },
    nachBild: () => {},
    greife: () => { griff = { dreh: soll.dreh, neige: soll.neige }; },
    ziehe: (rechts, unten, maus) => {
      soll.dreh = griff.dreh - rechts * (maus ? MAUS_DREHT : FINGER_DREHT);
      // Auf dem Handy scrollt senkrechtes Wischen die Seite, deshalb kippt dort nichts.
      if (maus) soll.neige = MathUtils.clamp(griff.neige + unten * MAUS_DREHT, NEIGE.min, NEIGE.max);
    },
    tippe: (objekt) => {
      for (let o: Object3D | null | undefined = objekt; o; o = o.parent) {
        const ort = o.userData.ort as string | undefined;
        if (ort !== undefined) { if (stand?.tippbar?.has(ort)) tippe(ort); return; }
      }
    },
  });
  alles.add(zeichen);
  raum.inhalt.add(alles);

  const stelleBrettAuf = (neu: Brettstand, zeichnung: SVGSVGElement) => {
    if (brett) { alles.remove(brett.gruppe); freigeben(brett.gruppe); }
    for (const d of dinge.values()) alles.remove(d.gruppe);
    dinge.clear();
    brett = brettkoerper(neu.art);
    alles.add(brett.gruppe);
    const { breite, hoehe } = brettVon(neu.art);
    alles.scale.setScalar(RAUMMASS / Math.max(breite, hoehe));
    Object.assign(blick, BLICK);
    Object.assign(soll, BLICK, { nah: 1 });
    const nummer = ++maske;
    const { material } = brett.oben;
    alsOberflaeche(zeichnung).then((bild) => {
      if (nummer !== maske) return bild.dispose();
      material.map = bild;
      material.color.set("#ffffff");
      material.needsUpdate = true;
      raum.wecke();
    }, () => { /* Ohne Zeichnung bliebe das Brett leer, die Steine stehen trotzdem richtig. */ });
  };

  const gestaltVon = (s: Stein, { art, hase }: Brettstand) => (s.art ?? s.sache ?? (s.farbe === hase ? "Hase" : `rund ${brettVon(art).stein}`));
  const baueDing = (s: Stein, neu: Brettstand): { gruppe: Group; innen: Group } => {
    const r = brettVon(neu.art).stein;
    const istHase = !s.art && !s.sache && s.farbe === neu.hase;
    const bau = baue(s.art ? figurform(s.art) : s.sache ? sachform(s.sache) : rundform(r), s.farbe);
    if (istHase) { const tier = baue(sachform("Hase"), s.farbe); tier.position.y = steinhoehe(r); bau.add(tier); }
    // Dunkle Ritter sehen den hellen entgegen.
    if (s.art && s.farbe === "hell") bau.rotation.y = Math.PI;
    const innen = new Group();
    innen.add(bau);
    const gruppe = new Group();
    gruppe.add(innen);
    return { gruppe, innen };
  };
  const drehungVon = (s: Stein, dreh: number) => (s.sache && !LIEGT.includes(s.sache) ? new Quaternion().setFromAxisAngle(NACH_VORN, -dreh) : new Quaternion().setFromAxisAngle(AUFRECHT, -dreh));
  const KIPPT_AUF = 4.5;

  const stelleSteine = (neu: Brettstand) => {
    const orte = plaetze(neu);
    for (const [id, d] of dinge) if (!orte.has(id)) { alles.remove(d.gruppe); dinge.delete(id); }
    for (const s of neu.steine) {
      const platz = orte.get(s.id);
      if (!platz) continue;
      const gestalt = `${gestaltVon(s, neu)} ${s.farbe}`;
      const liegt = s.sache && !LIEGT.includes(s.sache) ? Math.abs(Math.sin(platz.dreh)) * KIPPT_AUF : 0;
      const nach = new Vector3(platz.x, platz.y + liegt + (s.id === neu.gewaehlt ? 5 : 0), platz.z);
      const drehNach = drehungVon(s, platz.dreh);
      let d = dinge.get(s.id);
      if (d && d.gestalt !== gestalt) { alles.remove(d.gruppe); dinge.delete(s.id); }
      if (!d || d.gestalt !== gestalt) {
        const von = d?.gruppe.position.clone() ?? nach.clone();
        d = { gestalt, ...baueDing(s, neu), von, nach: von.clone(), drehVon: drehNach.clone(), drehNach, hoch: () => 0, anteil: 1, dauer: 1, rollradius: 0 };
        d.gruppe.position.copy(von);
        d.gruppe.quaternion.copy(drehNach);
        alles.add(d.gruppe);
        dinge.set(s.id, d);
      }
      d.gruppe.userData.ort = s.ort.replace(/\+$/, "");
      if (d.nach.distanceToSquared(nach) < 0.01 && d.drehNach.angleTo(drehNach) < 0.01) continue;
      const weit = d.gruppe.position.distanceTo(nach);
      Object.assign(d, {
        von: d.gruppe.position.clone(), nach, drehVon: d.gruppe.quaternion.clone(), drehNach, anteil: 0, hoch: weit > 8 ? bogen(s, weit) : () => 0,
        dauer: weit > 8 ? 0.45 + Math.min(0.5, weit / 320) : 0.25, rollradius: s.sache === "Kugel" ? 5.6 : s.sache === "Ziel" ? 4 : 0,
      });
    }
  };

  const setzeZeichen = ({ art, steine, zeige = [], blass = [], gewaehlt, tippbar }: Brettstand) => {
    for (const z of [...zeichen.children]) { zeichen.remove(z); (z as Mesh).geometry.dispose(); }
    const { punkte, stein: r, breite, hoehe } = brettVon(art);
    const belegt = aufBrett(steine);
    const lege = (netz: Mesh, x: number, y: number, hoch: number) => { netz.position.set(x - breite / 2, DICKE + hoch, y - hoehe / 2); zeichen.add(netz); };
    const marke = (ort: string, material: MeshStandardMaterial) => {
      const p = punkte.get(ort);
      if (!p) return;
      const weit = p.innen && istHausbrett(art) ? 2 * r * OHNE_GEDRAENGE[art] + 5 : 0;
      const ring = !weit && belegt.has(ort);
      const form = ring ? new TorusGeometry(r + 1, 1, 10, 40).rotateX(Math.PI / 2) : new CylinderGeometry(weit ? 3.6 : r * 0.44, weit ? 3.6 : r * 0.44, 1, 28);
      const netz = new Mesh(form, material);
      netz.userData.ort = ort;
      lege(netz, p.x + (p.innen?.[0] ?? 0) * weit, p.y + (p.innen?.[1] ?? 0) * weit, ring ? 1 : 0.6);
    };
    zeige.forEach((ort) => marke(ort, gold));
    blass.forEach((ort) => marke(ort, weiss));
    const aktiv = steine.find((s) => s.id === gewaehlt);
    const platz = aktiv && !liegtDaneben(aktiv) && dinge.get(aktiv.id)?.nach;
    if (platz) { const netz = new Mesh(new TorusGeometry(r, 1, 10, 40).rotateX(Math.PI / 2), gold); netz.position.set(platz.x, Math.max(DICKE + 0.8, platz.y - 5 + 0.8), platz.z); zeichen.add(netz); }
    for (const ort of tippbar ?? []) {
      const p = punkte.get(ort);
      if (!p) continue;
      const lang = p.innen && istHausbrett(art) ? 2 * r * OHNE_GEDRAENGE[art] + 8 : 0;
      const netz = lang
        ? new Mesh(new CylinderGeometry(1, 1, 1, 4, 1).rotateY(Math.PI / 4).scale((art.startsWith("zabel") ? ZABEL.haus : 2 * r + 2) / Math.SQRT2, 1, lang / Math.SQRT2), unsichtbar)
        : new Mesh(new CircleGeometry(r + 2.5, 20).rotateX(-Math.PI / 2), unsichtbar);
      if (lang) netz.rotation.y = Math.atan2(p.innen![0], p.innen![1]);
      netz.userData.ort = ort;
      lege(netz, p.x + (p.innen?.[0] ?? 0) * (lang / 2 - 4), p.y + (p.innen?.[1] ?? 0) * (lang / 2 - 4), 0.3);
    }
  };

  const wirf = ({ art, ablage, wuerfel: wurf, nurWuerfel }: Brettstand) => {
    const schluessel = wurf ? `${wurf.wurf} ${wurf.augen.join()}` : "";
    if (schluessel === letzterWurf) return;
    letzterWurf = schluessel;
    for (const w of wuerfel) alles.remove(w.gruppe);
    const { breite, hoehe } = brettVon(art);
    const kante = nurWuerfel ? 24 : 15;
    const boden = nurWuerfel ? DICKE : 0;
    const vorn = nurWuerfel ? 0 : hoehe / 2 + (ablage && hatRand(art) ? ablagehoehe(art) + ABGERUECKT : 4) + kante * 0.9;
    wuerfel = (wurf?.augen ?? []).map((zahl, i, alle) => {
      const gruppe = baue(wuerfelform(zahl, kante), "hell");
      const nach = new Vector3((i - (alle.length - 1) / 2) * kante * 1.7, boden + kante / 2, vorn + (i % 2 ? -1 : 1) * kante * 0.16);
      const ende = new Quaternion().setFromAxisAngle(AUFRECHT, 0.35 * Math.sin(wurf!.wurf * 7 + i * 2.3));
      alles.add(gruppe);
      return { gruppe, von: new Vector3(-breite * 0.55, nach.y, vorn + 20), nach, ende, achse: new Vector3(0.5, 0.15 * (i - 1), -0.85).normalize(), umdrehungen: 4 + i, anteil: 0, wartet: wenigBewegung() ? 0 : i * 0.07 };
    });
  };

  const miss = ({ art, ablage, steine, wuerfel: wurf, nurWuerfel }: Brettstand) => {
    const { breite, hoehe } = brettVon(art);
    const rand = ablage && hatRand(art) ? ablagehoehe(art) : 0;
    // Hohe Figuren ganz hinten ragen sonst aus dem Bild.
    const hoch = nurWuerfel ? 30 : steine.some((s) => s.art) ? 30 : istFlaeche(art) ? 26 : 8;
    Object.assign(rahmen, { x: breite / 2, hinten: hoehe / 2 + rand, vorn: hoehe / 2 + rand + (rand && ABGERUECKT) + (wurf && !nurWuerfel ? 26 : 0), hoch });
  };

  return {
    zeige: (neu, zeichnung) => {
      if (stand?.art !== neu.art || !brett) stelleBrettAuf(neu, zeichnung);
      stand = neu;
      miss(neu);
      stelleSteine(neu);
      setzeZeichen(neu);
      wirf(neu);
      raum.wecke();
    },
    drehe: (um) => { soll.dreh += um; raum.wecke(); },
    naeher: (faktor) => { soll.nah = MathUtils.clamp(soll.nah * faktor, 0.8, 4); if (soll.nah <= 1) raum.zentriere(); raum.wecke(); },
    schiebe: raum.schiebe,
    schliessen: () => {
      maske++;
      raum.schliessen();
      for (const m of [gold, weiss, unsichtbar, ...stoffe.values()]) m.dispose();
    },
  };
}
