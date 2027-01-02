import { BESITZ, BOEGEN, HESSEN, HESSEN_HEUTE, NASSAU, SCHILDER, STATIONEN, VERLOREN, WIESBADEN, ZWEIG } from "./fahrplan";
import { anteil, baueKamera, blickZu, deckkraft, mische, naechsterHalt, sanft, type Kamera } from "./rechnen";
import { ladeUmrisse, type Umriss } from "./umrisse";

/** Bei dieser Bildhöhe sind die Schwellen der Vergrößerung gemessen, ab denen Orte und kleine Flüsse erscheinen. */
const BEZUGSHOEHE = 589;
/** Mehr Bildpunkte rechnet ein Handy nicht flüssig. */
const HOECHSTENS = 3.6e6;

const WASSER = "#e6eef2", LAND = "#fbfaf8", REICH = "#eceae4", RAND = "#a9a498", FLUSS = "#8fb0c4";

/** Zeichnet die Karte auf ihre Leinwand und stellt die Beschriftungen an ihren Platz. */
export class Karte {
  private readonly cx: CanvasRenderingContext2D;
  private readonly umrisse: Record<string, Umriss> = ladeUmrisse();
  private readonly sichtbar: (number | undefined)[] = [];
  private kamera!: Kamera;
  private breite = 0;
  private hoehe = 0;
  private hochkant = false;
  /** Woraus das letzte Bild entstand; unverändert muss nichts neu gezeichnet werden. */
  private zuletzt = "";

  /**
   * @param schilder Je Eintrag aus `SCHILDER` das Element mit seinem Namen.
   * @param ruhig    Ohne gleitende Bewegung, weil das Gerät darum bittet.
   */
  constructor(private readonly leinwand: HTMLCanvasElement, private readonly schilder: HTMLElement[], private readonly ruhig: boolean) {
    this.cx = leinwand.getContext("2d")!;
  }

  /** Passt die Karte an eine neue Größe der Bühne an. */
  miss(breite: number, hoehe: number, hochkant: boolean) {
    Object.assign(this, { breite, hoehe, hochkant, zuletzt: "" });
    const dichte = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(HOECHSTENS / (breite * hoehe)));
    this.leinwand.width = breite * dichte;
    this.leinwand.height = hoehe * dichte;
    this.kamera = baueKamera(breite, hoehe, hochkant);
  }

  /**
   * Zeigt die Karte zum Zeitpunkt `t`.
   *
   * @returns Wo Wiesbaden im Bild liegt und wie nah die Karte ist.
   */
  zeige(t: number): { x: number; y: number; naehe: number } {
    const [mx, my, logarithmus] = blickZu(this.kamera, this.ruhig ? naechsterHalt(this.kamera, t) : t);
    const z = Math.exp(logarithmus);
    // Rechts neben dem Text, am Handy darüber.
    const x = this.breite * (this.hochkant ? 0.5 : 0.63) - mx * z;
    const y = this.hoehe * (this.hochkant ? 0.36 : 0.47) - my * z;
    const naehe = (z * BEZUGSHOEHE) / this.hoehe;
    const e = deckkraft(t);
    const stand = [x.toFixed(1), y.toFixed(1), z.toFixed(3), ...e.map((a) => a.toFixed(3)), ...BOEGEN.map(([i]) => (e[i] ? t.toFixed(3) : 0))].join();
    if (stand !== this.zuletzt) {
      this.zuletzt = stand;
      this.zeichneLand(x, y, z, naehe, e);
      this.zeichneBoegen(t, x, y, z, e);
      this.stelleSchilder(x, y, z, naehe, e);
    }
    return { x: x + WIESBADEN[0] * z, y: y + WIESBADEN[1] * z, naehe };
  }

  private zeichneLand(x: number, y: number, z: number, naehe: number, e: number[]) {
    const { cx, umrisse: u, leinwand, breite, hoehe } = this;
    const dichte = leinwand.width / breite;
    const grob = z < 3.2;
    const x0 = -x / z, y0 = -y / z, x1 = (breite - x) / z, y1 = (hoehe - y) / z;
    cx.setTransform(dichte * z, 0, 0, dichte * z, dichte * x, dichte * y);
    cx.lineJoin = "round";

    const flaeche = (name: string, farbe: string, deckend = 1) => {
      if (deckend <= 0) return;
      cx.globalAlpha = deckend;
      cx.fillStyle = farbe;
      cx.fill(grob ? u[name].grob : u[name].genau);
    };
    const rand = (name: string, farbe: string, staerke: number, deckend = 1) => {
      if (deckend <= 0) return;
      cx.globalAlpha = deckend;
      cx.strokeStyle = farbe;
      cx.lineWidth = staerke / z;
      const { stuecke, genau, grob: einfach } = u[name];
      if (grob || !stuecke) { cx.stroke(grob ? einfach : genau); return; }
      for (const s of stuecke) if (s.x1 > x0 && s.x0 < x1 && s.y1 > y0 && s.y0 < y1) cx.stroke(s.weg);
    };
    const gestrichelt = (zeichne: () => void) => {
      cx.setLineDash([5 / z, 4 / z]);
      zeichne();
      cx.setLineDash([]);
    };

    const nah = anteil(naehe, 1.6, 3.2);
    const [um1300, um1355, saar, oranien, biebrich, ersatz, thron, bund, preussen, kaiserreich, heute] = e;
    cx.globalAlpha = 1;
    cx.fillStyle = WASSER;
    cx.fillRect(x0, y0, breite / z, hoehe / z);
    flaeche("land", LAND);

    // Reiche und Nachbarn bleiben grau, damit nur Hessen (Gold) und Nassau Farbe tragen.
    const altesReich = Math.max(um1300, um1355, saar);
    flaeche("r1300", REICH, altesReich);
    rand("r1300", RAND, 1.3, altesReich);
    flaeche("de", "#f1efea", Math.max(oranien, biebrich, ersatz, thron));
    flaeche("de", "#f1efea", bund);
    rand("g1815", "#8d887c", 0.8, bund * 0.8 * (1 - nah));
    const kaiser = Math.max(preussen, kaiserreich);
    flaeche("r1916", REICH, kaiser);
    rand("r1916", RAND, 1.3, kaiser);
    rand("g1916", "#8d887c", 0.7, kaiser * mische(0.6, 0.25, nah));
    rand("p1916", "#8d887c", 0.6, kaiser * 0.35 * (1 - nah));
    flaeche("de", REICH, heute);
    rand("de", RAND, 1.3, heute);
    flaeche("seen", WASSER);
    flaeche("hessen", HESSEN, mische(0.3, 0.75, heute));

    for (const [name, farbe, je] of BESITZ) {
      const deckend = je.reduce((summe, k, i) => summe + k * e[i], 0);
      flaeche(name, farbe, deckend);
      if (!grob) rand(name, "#fff", 1, deckend * 0.8);
    }
    // Verlorene Gebiete nur gestrichelt: 1803 links des Rheins, 1815 an Preußen.
    for (const [name, deckend] of [...VERLOREN.map((n) => [n, ersatz] as const), ["ab15", bund] as const]) {
      if (deckend) gestrichelt(() => {
        flaeche(name, ZWEIG, deckend * 0.14);
        rand(name, name === "ab15" ? NASSAU : ZWEIG, 1.6, deckend);
      });
    }
    rand("fluss", FLUSS, 1.2);
    rand("flg", FLUSS, mische(1.2, 2.2, nah));
    rand("flk", FLUSS, 1.3, nah);
    rand("hessen", "#fff", 4.4, 0.6);
    rand("hessen", "#d99a00", 2.2);
    if (heute) gestrichelt(() => rand("n1815", NASSAU, 2, heute));
    cx.setTransform(dichte, 0, 0, dichte, 0, 0);
  }

  /** Bögen zeigen, wohin ein Erbe, ein Hof oder eine Entschädigung geht. */
  private zeichneBoegen(t: number, x: number, y: number, z: number, e: number[]) {
    for (const [station, ...weg] of BOEGEN) {
      const weit = anteil(t, STATIONEN[station].ankunft - 0.15, STATIONEN[station].ankunft + 0.15);
      const laenge = this.ruhig ? +(weit > 0.5) : sanft(weit);
      if (e[station] && laenge > 0.02) {
        this.zeichnePfeil(weg.map(([a, b]) => [x + a * z, y + b * z]) as [Punkt, Punkt, Punkt], laenge, e[station]);
      }
    }
  }

  /** Zeichnet einen gebogenen Pfeil bis zum Anteil `k` seiner Länge. */
  private zeichnePfeil([a, b, ziel]: [Punkt, Punkt, Punkt], k: number, deckend: number) {
    const { cx } = this;
    const zwischen = (p: Punkt, q: Punkt, x: number): Punkt => [mische(p[0], q[0], x), mische(p[1], q[1], x)];
    // Die Spitze endet kurz vor dem Ort, damit sie seinen Punkt nicht verdeckt.
    const c = zwischen(ziel, b, Math.min(0.4, 11 / Math.hypot(ziel[0] - b[0], ziel[1] - b[1])));
    const v = zwischen(a, b, k), spitze = zwischen(v, zwischen(b, c, k), k);
    const winkel = Math.atan2(spitze[1] - v[1], spitze[0] - v[0]);
    const schaft = new Path2D(), kopf = new Path2D();
    schaft.moveTo(...a);
    schaft.quadraticCurveTo(...v, ...spitze);
    for (const d of [2.6, -2.6]) {
      kopf.moveTo(...spitze);
      kopf.lineTo(spitze[0] + Math.cos(winkel + d) * 13, spitze[1] + Math.sin(winkel + d) * 13);
    }
    cx.globalAlpha = deckend;
    cx.lineCap = "round";
    // Der weiße Rand hält den Pfeil auch über dunklen Flächen sichtbar.
    for (const [farbe, staerke] of [["#fff", 8], ["#161616", 3]] as const) {
      cx.strokeStyle = farbe;
      cx.lineWidth = staerke;
      cx.stroke(schaft);
      cx.stroke(kopf);
    }
    cx.lineCap = "butt";
  }

  private stelleSchilder(x: number, y: number, z: number, naehe: number, e: number[]) {
    const { hochkant, breite } = this;
    const [um1300, , saar, , , ersatz, thron] = e;
    const nahGenug = anteil(naehe, 2, 2.9);
    const nahUm1300 = hochkant ? nahGenug : anteil(naehe, 3.8, 5);

    SCHILDER.forEach((s, nr) => {
      const element = this.schilder[nr];
      const hessen = s.name === HESSEN_HEUTE;
      const keinPlatz = (hochkant && (s.amHandyOhne || (hessen && saar + ersatz > 0.02)))
        || (breite < 1200 && ((hessen && thron > 0.02) || (s.name === "Koblenz" && um1300 > 0.02)));
      // An der Saar, 1803 und 1813 ist der Ausschnitt so weit, dass die Orte trotzdem stehen müssen.
      const ab = (station: number) => (s.reich || s.immer || [2, 5, 6].includes(station) ? 1 : station ? nahGenug : nahUm1300 * nahGenug);
      const deckend = keinPlatz ? 0
        : [...s.wann].reduce((summe, da, i) => summe + Number(da) * e[i] * ab(i), 0) * (s.reich ? 1 - anteil(naehe, 1.35, 1.8) : 1);
      if (deckend <= 0) {
        if (this.sichtbar[nr] !== 0) element.style.opacity = "0";
        this.sichtbar[nr] = 0;
        return;
      }
      this.sichtbar[nr] = deckend;
      element.style.opacity = String(deckend);
      let links = x + s.ort[0] * z, oben = y + s.ort[1] * z;
      if (hessen) {
        // Bleibt im Bild, auch wenn die Karte nah herangeht.
        links = Math.min(links, breite - (hochkant ? 74 : 150));
        oben = Math.max(oben, hochkant ? 104 : 120);
      } else if (s.reich && hochkant) links = Math.min(links, breite - 90);
      const abstand = s.mittig ? 0 : s.links ? -10 : s.name === "Wiesbaden" ? 24 : 10;
      const seite = s.links ? "-100%" : s.mittig ? "-50%" : "0";
      element.style.transform = `translate(${links + abstand}px,${oben}px) translate(${seite},-50%)`;
    });
  }
}

type Punkt = [number, number];
