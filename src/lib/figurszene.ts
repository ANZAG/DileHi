import {
  CircleGeometry, Color, DirectionalLight, DoubleSide, Group, MathUtils, Mesh, MeshBasicMaterial,
  NeutralToneMapping, Object3D, PCFShadowMap, PMREMGenerator, PerspectiveCamera, PlaneGeometry, Raycaster, Scene,
  ShadowMaterial, Vector2, Vector3, WebGLRenderer, type Material, type WebGLRenderTarget,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Blick, Figurdaten, Punkt } from "@/lib/bibliothekKapitel";
import { freigeben, nurEingebettetes } from "@/lib/modellszene";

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
  /** Wo das Schild eines Stücks ansetzt, in Bildpunkten der Fläche. */
  stelle: (stueck: string) => [number, number];
  /** Gibt Grafikspeicher und Zeichenfläche frei; danach ist die Szene unbrauchbar. */
  schliessen: () => void;
}

/** Die Maße der Szene sind Zentimeter, ein Modell misst in Metern. */
const MASSSTAB = 100;
const BLICKWINKEL = 24;
const NEIGUNG = 0.07;
/** Im Hochformat rücken die Stücke weniger weit zur Seite, sonst lägen sie außerhalb. */
const SCHMAL = 0.62;
const TIPPWEITE = 6;

const begrenze = MathUtils.clamp;
const weich = MathUtils.smoothstep;

/** Ein Stück der Figur mit seinen Formen und wie weit es schon angezogen ist. */
interface Stueck {
  gruppe: Group;
  formen: Map<string, { knoten: Object3D; materialien: { material: Material; klar: boolean }[] }>;
  da: number;
  soll: number;
}

/** Licht aus wenigen großen Flächen, wie in einem Ausstellungsraum. */
function raumlicht(): Scene {
  const raum = new Scene();
  raum.background = new Color("#8c8b86");
  const flaechen: [string, number, number, number, Punkt][] = [
    ["#fff4e2", 7, 9, 5, [-7, 7, 6]], ["#dfe9f5", 3.2, 5, 10, [10, 2, 1]], ["#ffffff", 3.4, 12, 3, [0, 9, -5]], ["#57534a", 1, 30, 30, [0, -6, 0]],
  ];
  for (const [farbe, staerke, breit, hoch, ort] of flaechen) {
    const flaeche = new Mesh(new PlaneGeometry(breit, hoch), new MeshBasicMaterial({ color: new Color(farbe).multiplyScalar(staerke), side: DoubleSide }));
    flaeche.position.set(...ort);
    flaeche.lookAt(0, 0, 0);
    raum.add(flaeche);
  }
  return raum;
}

function sonnenlicht(): DirectionalLight {
  const sonne = new DirectionalLight("#fff1dc", 2.2);
  sonne.position.set(-110, 400, 220);
  sonne.target.position.set(0, 90, 0);
  sonne.castShadow = true;
  sonne.shadow.mapSize.set(2048, 2048);
  sonne.shadow.bias = -0.0006;
  sonne.shadow.normalBias = 0.5;
  sonne.shadow.radius = 5;
  Object.assign(sonne.shadow.camera, { left: -150, right: 150, top: 150, bottom: -130, near: 60, far: 760 });
  return sonne;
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
    stueck.formen.set(form, { knoten: rahmen, materialien: eigeneMaterialien(rahmen, id) });
  }
  return stuecke;
}

/** Gibt einer Form eigene Materialien: Blendet ein Stück ein, sollen andere nicht mitblenden. */
function eigeneMaterialien(form: Object3D, stueck: string): { material: Material; klar: boolean }[] {
  const kopien = new Map<Material, Material>();
  const kopie = (m: Material) => {
    const neu = kopien.get(m) ?? m.clone();
    kopien.set(m, neu);
    return neu;
  };
  form.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.userData.stueck = stueck;
    o.castShadow = o.receiveShadow = true;
    o.material = Array.isArray(o.material) ? o.material.map(kopie) : kopie(o.material);
  });
  return [...kopien.values()].map((material) => ({ material, klar: material.transparent }));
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

  const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const zeichner = new WebGLRenderer({ antialias: true, alpha: true });
  zeichner.toneMapping = NeutralToneMapping;
  zeichner.toneMappingExposure = 1.14;
  zeichner.shadowMap.enabled = true;
  zeichner.shadowMap.type = PCFShadowMap;
  const leinwand = zeichner.domElement;
  // Senkrechtes Wischen scrollt weiter die Seite.
  leinwand.style.touchAction = "pan-y";
  flaeche.append(leinwand);

  const szene = new Scene();
  szene.environmentIntensity = 0.62;
  const sonne = sonnenlicht();
  const kante = new DirectionalLight("#dbe8ff", 1.1);
  kante.position.set(170, 190, -190);
  const boden = new Mesh(new CircleGeometry(400, 64), new ShadowMaterial({ opacity: 0.2 }));
  boden.rotation.x = -Math.PI / 2;
  boden.receiveShadow = true;
  szene.add(figur, sonne, sonne.target, kante, boden);
  const kamera = new PerspectiveCamera(BLICKWINKEL, 1, 20, 2400);

  let umgebung: WebGLRenderTarget | null = null;
  const beleuchten = () => {
    const raum = raumlicht();
    const generator = new PMREMGenerator(zeichner);
    umgebung?.dispose();
    umgebung = generator.fromScene(raum, 0.03);
    szene.environment = umgebung.texture;
    generator.dispose();
    freigeben(raum);
  };
  beleuchten();

  let ansicht = anfang;
  const ort = new Vector3(...anfang.blick.ziel);
  /** Jetziger Stand; der Zielstand steht in `ansicht` und `ziel`. */
  const jetzt = { dreh: anfang.blick.dreh, hoch: anfang.blick.hoch, zerlegt: anfang.zerlegt, eigen: 0, neige: NEIGUNG, nah: 1 };
  const ziel = { eigen: 0, neige: NEIGUNG, nah: 1 };
  const seitlich = () => (kamera.aspect < 0.9 ? SCHMAL : 1);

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

  const zeichne = () => {
    ordne();
    figur.rotation.y = jetzt.dreh + jetzt.eigen;
    const breit = MathUtils.lerp(0.62, kamera.aspect < 0.9 ? 0.72 : 1.02, jetzt.zerlegt) * jetzt.hoch;
    const hoehe = Math.max(jetzt.hoch, breit / kamera.aspect) / jetzt.nah;
    const abstand = hoehe / 2 / Math.tan(MathUtils.degToRad(BLICKWINKEL) / 2);
    kamera.position.set(ort.x, ort.y + Math.sin(jetzt.neige) * abstand, ort.z + Math.cos(jetzt.neige) * abstand);
    kamera.lookAt(ort);
    zeichner.render(szene, kamera);
    nachBild();
  };

  /** Rückt alles ein Stück auf sein Ziel zu. @returns Ob noch etwas unterwegs ist. */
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

  let bild = 0;
  let zuletzt = 0;
  let sichtbar = true;
  const laufe = (zeit: number) => {
    bild = 0;
    if (!sichtbar) return;
    const unterwegs = ruecke(begrenze((zeit - zuletzt) / 1000, 0.001, 0.2));
    zuletzt = zeit;
    zeichne();
    if (unterwegs) bild = requestAnimationFrame(laufe);
  };
  const wecke = () => {
    if (bild || !sichtbar) return;
    zuletzt = performance.now();
    bild = requestAnimationFrame(laufe);
  };

  const anpassen = () => {
    const { clientWidth: breite, clientHeight: hoehe } = flaeche;
    if (!breite || !hoehe) return;
    zeichner.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    zeichner.setSize(breite, hoehe, false);
    kamera.aspect = breite / hoehe;
    kamera.updateProjectionMatrix();
    // Eine neue Größe leert die Fläche; ohne sofortiges Bild flackerte sie.
    zeichne();
  };
  const trage = () => { for (const [id, s] of stuecke) if (s !== koerper) s.soll = ansicht.getragen.includes(id) ? 1 : 0; };
  trage();
  for (const s of stuecke.values()) s.da = s.soll;
  anpassen();
  const groesse = new ResizeObserver(anpassen);
  groesse.observe(flaeche);
  const sicht = new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; wecke(); }, { rootMargin: "100px" });
  sicht.observe(flaeche);

  const strahl = new Raycaster();
  const getroffen = (e: PointerEvent): string | undefined => {
    const r = leinwand.getBoundingClientRect();
    strahl.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), kamera);
    const zuSehen = (o: Object3D | null): boolean => !o || (o.visible && zuSehen(o.parent));
    return strahl.intersectObject(figur, true).find((t) => zuSehen(t.object))?.object.userData.stueck;
  };
  let griff: { x: number; y: number; eigen: number; neige: number; weit: number } | null = null;
  leinwand.addEventListener("pointerdown", (e) => {
    griff = { x: e.clientX, y: e.clientY, eigen: ziel.eigen, neige: ziel.neige, weit: 0 };
    leinwand.setPointerCapture(e.pointerId);
  });
  leinwand.addEventListener("pointermove", (e) => {
    if (!griff) return;
    const x = e.clientX - griff.x;
    const y = e.clientY - griff.y;
    griff.weit = Math.max(griff.weit, Math.hypot(x, y));
    ziel.eigen = griff.eigen + x * 0.009;
    jetzt.eigen = MathUtils.lerp(jetzt.eigen, ziel.eigen, 0.6);
    if (e.pointerType === "mouse") ziel.neige = begrenze(griff.neige + y * 0.006, -0.5, 1.1);
    wecke();
  });
  leinwand.addEventListener("pointerup", (e) => {
    const stueck = griff && griff.weit < TIPPWEITE ? getroffen(e) : undefined;
    griff = null;
    if (stueck && stueck !== figurdaten.koerper) tippen(stueck);
  });
  leinwand.addEventListener("pointercancel", () => { griff = null; });

  // Handys nehmen einer Seite im Hintergrund die Grafik weg; das berechnete Licht ist dann verloren.
  const wiederDa = () => { beleuchten(); wecke(); };
  leinwand.addEventListener("webglcontextrestored", wiederDa);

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
      }
      wecke();
    },
    drehe: (um) => { ziel.eigen += um; wecke(); },
    naeher: (faktor) => { ziel.nah = begrenze(ziel.nah * faktor, 0.7, 4); wecke(); },
    stelle: (id) => {
      const lage = wege.get(id);
      if (!lage) return [0, 0];
      punkt.set(lage.punkt[0] - lage.weg[0] * (1 - seitlich()), lage.punkt[1], lage.punkt[2]);
      figur.localToWorld(punkt).project(kamera);
      return [((punkt.x + 1) / 2) * flaeche.clientWidth, ((1 - punkt.y) / 2) * flaeche.clientHeight];
    },
    schliessen: () => {
      cancelAnimationFrame(bild);
      groesse.disconnect();
      sicht.disconnect();
      leinwand.removeEventListener("webglcontextrestored", wiederDa);
      freigeben(szene);
      umgebung?.dispose();
      zeichner.dispose();
      zeichner.forceContextLoss();
      leinwand.remove();
    },
  };
}
