import {
  Box3, DirectionalLight, LineSegments, LoadingManager, Material, MathUtils, Mesh, NeutralToneMapping, PMREMGenerator, PerspectiveCamera,
  Scene, Sphere, Texture, Vector3, WebGLRenderer, type Object3D, type WebGLRenderTarget,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** Die Bedienung einer laufenden 3D-Ansicht. */
export interface Modellszene {
  /** Dreht um Grad: nach rechts und nach unten. */
  drehen: (rechts: number, unten: number) => void;
  zoomen: (richtung: "naeher" | "weiter") => void;
  zuruecksetzen: () => void;
  /** Gibt Grafikspeicher und Zeichenfläche frei; danach ist die Szene unbrauchbar. */
  schliessen: () => void;
}

/** Schräg von vorn oben: So ist an einem Gerät die Form zu erkennen, nicht nur der Umriss. */
const BLICK = new Vector3(0.55, 0.45, 1).normalize();
const BLICKWINKEL = 35;
const LUFT = 1.05;
const ZOOMSCHRITT = 0.8;
/**
 * Zusammen so hell, dass eine Fläche im Bild etwa die Farbe zeigt, die im Modell
 * steht. Mehr Licht bleicht Holz aus und lässt Weisses im hellen Grund verschwinden.
 */
const RAUMLICHT = 0.43;
const KAMERALICHT = 1.3;

/**
 * Ein Modell muss alles in seiner Datei tragen. Verweist es auf eine Adresse,
 * wird sie nicht geladen: Sonst erführe ein fremder Server, wer hier liest.
 */
export function nurEingebettetes(): LoadingManager {
  const lader = new LoadingManager();
  lader.setURLModifier((adresse) => {
    if (!/^(blob|data):/.test(adresse)) throw new Error(`Das Modell verweist auf eine fremde Datei: ${adresse}`);
    return adresse;
  });
  return lader;
}

/** Gibt Formen, Texturen und Materialien eines Objekts und seiner Teile frei. */
export function freigeben(objekt: Object3D) {
  objekt.traverse((teil) => {
    if (!(teil instanceof Mesh || teil instanceof LineSegments)) return;
    teil.geometry.dispose();
    for (const material of [teil.material].flat() as Material[]) {
      for (const wert of Object.values(material)) if (wert instanceof Texture) wert.dispose();
      material.dispose();
    }
  });
}

/**
 * Zeigt ein 3D-Modell zum Drehen und Vergrössern.
 *
 * Gezeichnet wird nur, wenn sich etwas bewegt; eine liegen gelassene Seite
 * soll den Akku nicht leeren.
 *
 * @param flaeche Bekommt die Zeichenfläche und bestimmt ihre Grösse.
 * @param datei   Der Inhalt einer GLB-Datei.
 * @throws Wenn die Datei kein lesbares Modell ist oder der Browser kein WebGL kann.
 */
export async function zeigeModell(flaeche: HTMLElement, datei: ArrayBuffer): Promise<Modellszene> {
  const { scene: modell } = await new GLTFLoader(nurEingebettetes()).parseAsync(datei, "");
  const huelle = new Box3().setFromObject(modell);
  if (huelle.isEmpty()) throw new Error("Das Modell ist leer.");
  const { center: mitte, radius } = huelle.getBoundingSphere(new Sphere());
  if (!(radius > 0)) throw new Error("Das Modell hat keine Ausdehnung.");

  const zeichner = new WebGLRenderer({ antialias: true, alpha: true });
  zeichner.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  zeichner.toneMapping = NeutralToneMapping;
  zeichner.domElement.className = "block h-full w-full";
  flaeche.append(zeichner.domElement);

  const szene = new Scene();
  szene.environmentIntensity = RAUMLICHT;
  modell.position.sub(mitte);
  szene.add(modell);

  const kamera = new PerspectiveCamera(BLICKWINKEL, 1, radius / 100, radius * 100);
  const licht = new DirectionalLight(0xffffff, KAMERALICHT);
  licht.position.set(-1, 1.5, 1);
  kamera.add(licht);
  szene.add(kamera);

  let umgebung: WebGLRenderTarget | null = null;
  const beleuchten = () => {
    const raum = new RoomEnvironment();
    const generator = new PMREMGenerator(zeichner);
    umgebung?.dispose();
    umgebung = generator.fromScene(raum, 0.04);
    szene.environment = umgebung.texture;
    generator.dispose();
    raum.dispose();
  };
  beleuchten();

  /** Wie weit weg das ganze Modell ins Bild passt, auch im Hochformat und in jeder Drehung. */
  const abstand = () => {
    const senkrecht = MathUtils.degToRad(BLICKWINKEL) / 2;
    const waagrecht = Math.atan(Math.tan(senkrecht) * kamera.aspect);
    return (radius * LUFT) / Math.sin(Math.min(senkrecht, waagrecht));
  };

  const steuerung = new OrbitControls(kamera, zeichner.domElement);
  steuerung.enableDamping = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  steuerung.minDistance = radius * 0.4;
  steuerung.maxDistance = radius * 20;

  let bild = 0;
  const zeichnen = () => {
    bild = 0;
    // Meldet beim Nachlaufen selbst „change“ und plant so das nächste Bild.
    steuerung.update();
    zeichner.render(szene, kamera);
  };
  const planen = () => { bild ||= requestAnimationFrame(zeichnen); };
  steuerung.addEventListener("change", planen);

  const anpassen = () => {
    const { clientWidth: breite, clientHeight: hoehe } = flaeche;
    if (!breite || !hoehe) return;
    const vorher = abstand();
    zeichner.setSize(breite, hoehe, false);
    kamera.aspect = breite / hoehe;
    kamera.updateProjectionMatrix();
    kamera.position.multiplyScalar(abstand() / vorher);
    planen();
  };
  kamera.position.copy(BLICK).multiplyScalar(abstand());
  anpassen();
  const beobachter = new ResizeObserver(anpassen);
  beobachter.observe(flaeche);

  // Handys nehmen einer Seite im Hintergrund die Grafik weg; das berechnete Licht ist dann verloren.
  const wiederDa = () => { beleuchten(); planen(); };
  zeichner.domElement.addEventListener("webglcontextrestored", wiederDa);

  return {
    drehen: (rechts, unten) => {
      steuerung.rotateLeft(MathUtils.degToRad(-rechts));
      steuerung.rotateUp(MathUtils.degToRad(-unten));
    },
    zoomen: (richtung) => (richtung === "naeher" ? steuerung.dollyIn(ZOOMSCHRITT) : steuerung.dollyOut(ZOOMSCHRITT)),
    zuruecksetzen: () => {
      steuerung.reset();
      kamera.position.copy(BLICK).multiplyScalar(abstand());
      steuerung.update();
      planen();
    },
    schliessen: () => {
      cancelAnimationFrame(bild);
      beobachter.disconnect();
      zeichner.domElement.removeEventListener("webglcontextrestored", wiederDa);
      steuerung.dispose();
      freigeben(modell);
      umgebung?.dispose();
      zeichner.dispose();
      // Browser erlauben nur wenige Zeichenflächen zugleich und räumen sonst spät auf.
      zeichner.forceContextLoss();
      zeichner.domElement.remove();
    },
  };
}
