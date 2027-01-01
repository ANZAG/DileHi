import {
  CircleGeometry, Color, DirectionalLight, DoubleSide, Group, MathUtils, Mesh, MeshBasicMaterial, NeutralToneMapping, PCFShadowMap,
  PMREMGenerator, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, ShadowMaterial, Vector2, WebGLRenderer, type Material,
  type Object3D, type WebGLRenderTarget,
} from "three";
import { freigeben } from "@/lib/modellszene";

/** Ein Raum mit Licht und Boden, in dem Figuren und Geräte auf der Seite stehen. */
export interface Raum {
  /** Was auf dem Boden steht. Die Maße des Raums passen zu etwa 100 bis 200 Einheiten Höhe. */
  inhalt: Group;
  /** Fängt die Schatten auf; unsichtbar, wenn etwas flach vor der Wand hängt. */
  boden: Mesh<CircleGeometry, ShadowMaterial>;
  kamera: PerspectiveCamera;
  /** Bewegt und zeichnet, bis alles am Ziel ist. */
  wecke: () => void;
  /** Wählt, ob Ziehen den Ausschnitt verschiebt statt zu drehen. */
  schiebe: (an: boolean) => void;
  /** Rückt den Ausschnitt wieder in die Mitte. */
  zentriere: () => void;
  /** Gibt Grafikspeicher und Zeichenfläche frei; danach ist der Raum unbrauchbar. */
  schliessen: () => void;
}

/** Was eine Szene im Raum selbst bestimmt. */
export interface Szenenablauf {
  /** Rückt alles ein Stück auf sein Ziel zu und sagt, ob noch etwas unterwegs ist. */
  ruecke: (sekunden: number) => boolean;
  /** Stellt Inhalt und Kamera für das nächste Bild und nennt den Abstand der Kamera zu dem, was sie ansieht. */
  stelle: () => number;
  /** Wie nah die Kamera gerade ist; 1 zeigt alles. */
  nah: () => number;
  /** Über 1 rückt näher heran, unter 1 weiter weg. */
  naeher: (faktor: number) => void;
  nachBild: () => void;
  /** Jemand fasst an und zieht: Bildpunkte seit dem Anfassen; `maus` ist auf dem Handy falsch. */
  greife: () => void;
  ziehe: (rechts: number, unten: number, maus: boolean) => void;
  /** Jemand tippt: das vorderste sichtbare Objekt an dieser Stelle. */
  tippe: (objekt: Object3D | undefined) => void;
}

export const BLICKWINKEL = 24;
const TIPPWEITE = 6;
/** Ab hier gilt ein Bild als herangeholt: Dann wandert es beim Ziehen mit, statt die Seite zu scrollen. */
const HERANGEHOLT = 1.05;

export const wenigBewegung = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Licht aus wenigen großen Flächen, wie in einem Ausstellungsraum. */
function raumlicht(): Scene {
  const raum = new Scene();
  raum.background = new Color("#8c8b86");
  const flaechen: [string, number, number, number, [number, number, number]][] = [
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

/** Gibt Objekten eigene Materialien: Blendet oder leuchtet eines, sollen andere es nicht mittun. */
export function eigeneMaterialien(objekt: Object3D): Material[] {
  const kopien = new Map<Material, Material>();
  const kopie = (m: Material) => {
    const neu = kopien.get(m) ?? m.clone();
    kopien.set(m, neu);
    return neu;
  };
  objekt.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.castShadow = o.receiveShadow = true;
    o.material = Array.isArray(o.material) ? o.material.map(kopie) : kopie(o.material);
  });
  return [...kopien.values()];
}

/**
 * Richtet Zeichenfläche, Licht, Boden und Bedienung ein.
 *
 * Gezeichnet wird nur, solange sich etwas bewegt und die Fläche zu sehen ist.
 * Die Szene füllt erst `inhalt` und ruft dann `wecke`.
 *
 * @param flaeche Bekommt die Zeichenfläche und bestimmt ihre Größe.
 * @throws Wenn der Browser kein WebGL kann.
 */
export function richteRaumEin(flaeche: HTMLElement, ablauf: Szenenablauf): Raum {
  const zeichner = new WebGLRenderer({ antialias: true, alpha: true });
  zeichner.toneMapping = NeutralToneMapping;
  zeichner.toneMappingExposure = 1.14;
  zeichner.shadowMap.enabled = true;
  zeichner.shadowMap.type = PCFShadowMap;
  const leinwand = zeichner.domElement;
  flaeche.append(leinwand);

  const szene = new Scene();
  szene.environmentIntensity = 0.62;
  const sonne = sonnenlicht();
  const kante = new DirectionalLight("#dbe8ff", 1.1);
  kante.position.set(170, 190, -190);
  const boden = new Mesh(new CircleGeometry(400, 64), new ShadowMaterial({ opacity: 0.2 }));
  boden.rotation.x = -Math.PI / 2;
  boden.receiveShadow = true;
  const inhalt = new Group();
  szene.add(inhalt, sonne, sonne.target, kante, boden);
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

  /** Wie weit der Ausschnitt verschoben ist, in Einheiten des Raums; `soll` ist das Ziel. */
  const schub = { x: 0, y: 0 };
  const soll = { x: 0, y: 0 };
  let abstand = 1;
  let schieben = false;
  const wandertMit = () => schieben || ablauf.nah() > HERANGEHOLT;
  const einheitJeBildpunkt = () => (2 * abstand * Math.tan(MathUtils.degToRad(BLICKWINKEL) / 2)) / Math.max(1, flaeche.clientHeight);
  /** Verschiebt um Bildpunkte und gibt zurück, was nach unten oder oben nicht mehr ging. */
  const verschiebe = (rechts: number, unten: number): number => {
    const einheit = einheitJeBildpunkt();
    const halb = (einheit * ablauf.nah()) / 2;
    const [weit, hoch] = [halb * flaeche.clientWidth, halb * flaeche.clientHeight];
    const gewollt = soll.y + unten * einheit;
    soll.x = MathUtils.clamp(soll.x - rechts * einheit, -weit, weit);
    soll.y = MathUtils.clamp(gewollt, -hoch, hoch);
    Object.assign(schub, soll);
    return (gewollt - soll.y) / einheit;
  };
  const zentriere = () => { soll.x = soll.y = 0; };
  const rueckeSchub = (sekunden: number): boolean => {
    const anteil = wenigBewegung() ? 1 : 1 - Math.exp(-sekunden * 5);
    for (const achse of ["x", "y"] as const) schub[achse] = Math.abs(soll[achse] - schub[achse]) < 0.02 ? soll[achse] : schub[achse] + (soll[achse] - schub[achse]) * anteil;
    return schub.x !== soll.x || schub.y !== soll.y;
  };

  const zeichne = () => {
    abstand = ablauf.stelle();
    kamera.translateX(schub.x);
    kamera.translateY(schub.y);
    // Senkrechtes Wischen scrollt weiter die Seite, solange die ganze Figur zu sehen ist.
    leinwand.style.touchAction = wandertMit() ? "none" : "pan-y";
    zeichner.render(szene, kamera);
    ablauf.nachBild();
  };
  let bild = 0;
  let zuletzt = 0;
  let sichtbar = true;
  const laufe = (zeit: number) => {
    bild = 0;
    if (!sichtbar) return;
    const sekunden = Math.min(0.2, Math.max(0.001, (zeit - zuletzt) / 1000));
    const unterwegs = [ablauf.ruecke(sekunden), rueckeSchub(sekunden)].some(Boolean);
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
  // Meldet sich nach dem Anmelden von selbst und gibt so die erste Größe.
  const groesse = new ResizeObserver(anpassen);
  groesse.observe(flaeche);
  const sicht = new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; wecke(); }, { rootMargin: "100px" });
  sicht.observe(flaeche);

  const strahl = new Raycaster();
  const getroffen = (e: PointerEvent): Object3D | undefined => {
    const r = leinwand.getBoundingClientRect();
    strahl.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), kamera);
    const zuSehen = (o: Object3D | null): boolean => !o || (o.visible && zuSehen(o.parent));
    return strahl.intersectObject(inhalt, true).find((t) => zuSehen(t.object))?.object;
  };
  /** Die Finger auf der Fläche, in der Reihenfolge, in der sie kamen. */
  const finger = new Map<number, { x: number; y: number }>();
  let griff: { x: number; y: number; weit: number; frei: boolean } | null = null;
  const mitteUndWeite = () => {
    const [a, b] = [...finger.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, weite: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  leinwand.addEventListener("pointerdown", (e) => {
    finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    griff = { x: e.clientX, y: e.clientY, weit: finger.size > 1 ? TIPPWEITE : 0, frei: schieben || e.button > 0 || e.shiftKey };
    ablauf.greife();
    leinwand.setPointerCapture(e.pointerId);
  });
  leinwand.addEventListener("pointermove", (e) => {
    const vorher = finger.get(e.pointerId);
    if (!griff || !vorher) return;
    const schritt = { x: e.clientX - vorher.x, y: e.clientY - vorher.y };
    if (finger.size > 1) {
      const davor = mitteUndWeite();
      finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const jetzt = mitteUndWeite();
      verschiebe(jetzt.x - davor.x, jetzt.y - davor.y);
      ablauf.naeher(jetzt.weite / davor.weite);
      wecke();
      return;
    }
    finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const x = e.clientX - griff.x;
    const y = e.clientY - griff.y;
    const maus = e.pointerType === "mouse";
    griff.weit = Math.max(griff.weit, Math.hypot(x, y));
    if (griff.frei || wandertMit()) {
      const rest = verschiebe(griff.frei ? schritt.x : 0, schritt.y);
      // Am Rand angekommen scrollt der Finger die Seite weiter, sonst hinge sie hier fest.
      if (!maus && rest) window.scrollBy(0, -rest);
      if (!griff.frei) ablauf.ziehe(x, 0, false);
    } else ablauf.ziehe(x, y, maus);
    wecke();
  });
  const lasseLos = (e: PointerEvent) => {
    finger.delete(e.pointerId);
    const [bleibt] = finger.values();
    griff = bleibt ? { ...bleibt, weit: TIPPWEITE, frei: schieben } : null;
    if (bleibt) ablauf.greife();
  };
  leinwand.addEventListener("pointerup", (e) => {
    const getippt = griff && griff.weit < TIPPWEITE && e.button === 0;
    lasseLos(e);
    if (getippt) ablauf.tippe(getroffen(e));
  });
  leinwand.addEventListener("pointercancel", lasseLos);
  // Die rechte Maustaste verschiebt den Ausschnitt.
  leinwand.addEventListener("contextmenu", (e) => e.preventDefault());
  // Mit zwei Fingern gilt die Geste der Figur, sonst nähme der Browser sie zum Scrollen.
  leinwand.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  // So meldet der Browser das Spreizen auf dem Trackpad; das gewöhnliche Mausrad scrollt die Seite.
  leinwand.addEventListener("wheel", (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    ablauf.naeher(Math.exp(-e.deltaY * 0.01));
    wecke();
  }, { passive: false });

  // Handys nehmen einer Seite im Hintergrund die Grafik weg; das berechnete Licht ist dann verloren.
  const wiederDa = () => { beleuchten(); wecke(); };
  leinwand.addEventListener("webglcontextrestored", wiederDa);

  return {
    inhalt,
    boden,
    kamera,
    wecke,
    schiebe: (an) => { schieben = an; wecke(); },
    zentriere,
    schliessen: () => {
      cancelAnimationFrame(bild);
      groesse.disconnect();
      sicht.disconnect();
      leinwand.removeEventListener("webglcontextrestored", wiederDa);
      freigeben(szene);
      umgebung?.dispose();
      zeichner.dispose();
      // Browser erlauben nur wenige Zeichenflächen zugleich und räumen sonst spät auf.
      zeichner.forceContextLoss();
      leinwand.remove();
    },
  };
}
