import { AdditiveBlending, CanvasTexture, Color, Group, NormalBlending, Sprite, SpriteMaterial, Vector3 } from "three";

/** Ein Schuss: Zeit in Sekunden, dann je drei Zahlen für Mündung, Pfanne und Laufrichtung in Zentimetern. */
export type Schuss = number[];

const DAUER = 3.4;
const BLITZ = 0.09;
const BALLEN = 7;
/** Die letzten Ballen steigen von der Pfanne auf, die übrigen kommen aus dem Lauf. */
const VON_DER_PFANNE = 2;

function weicherFleck(): CanvasTexture {
  const flaeche = document.createElement("canvas");
  flaeche.width = flaeche.height = 64;
  const stift = flaeche.getContext("2d");
  const verlauf = stift?.createRadialGradient(32, 32, 2, 32, 32, 32);
  if (stift && verlauf) {
    verlauf.addColorStop(0, "rgba(255,255,255,.9)");
    verlauf.addColorStop(0.5, "rgba(255,255,255,.4)");
    verlauf.addColorStop(1, "rgba(255,255,255,0)");
    stift.fillStyle = verlauf;
    stift.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(flaeche);
}

/**
 * Feuer und Rauch von Schüssen. Jedes Bild ergibt sich allein aus der Zeit, so
 * stimmt es auch beim Zurückspulen.
 */
export function pulverdampf(schuesse: Schuss[]): { gruppe: Group; stelle: (zeit: number) => void; schliessen: () => void } {
  const fleck = weicherFleck();
  const gruppe = new Group();
  const wolken = schuesse.map(([zeit, mx, my, mz, px, py, pz, rx, ry, rz], nr) => ({
    zeit,
    muendung: new Vector3(mx, my, mz),
    pfanne: new Vector3(px, py, pz),
    richtung: new Vector3(rx, ry, rz),
    // Ungleiche, aber immer gleiche Ballen: Zufall ließe den Rauch beim Spulen springen.
    eigen: (i: number) => (Math.sin(nr * 12.9 + i * 78.2) + 1) / 2,
    ballen: Array.from({ length: BALLEN }, () => {
      const ballen = new Sprite(new SpriteMaterial({ map: fleck, transparent: true, depthWrite: false }));
      ballen.visible = false;
      gruppe.add(ballen);
      return ballen;
    }),
  }));
  const grau = new Color("#aaa69b");
  const feuer = new Color("#ffb648");
  return {
    gruppe,
    stelle: (zeit) => {
      for (const { zeit: schuss, muendung, pfanne, richtung, eigen, ballen } of wolken) {
        const alter = zeit - schuss;
        ballen.forEach((b, i) => {
          b.visible = alter >= 0 && alter < DAUER;
          if (!b.visible) return;
          const blitzt = alter < BLITZ;
          const hinten = i >= BALLEN - VON_DER_PFANNE;
          const anteil = alter / DAUER;
          const weit = 1 - Math.exp(-alter * 5);
          b.position.copy(hinten ? pfanne : muendung);
          if (!hinten) b.position.addScaledVector(richtung, (18 + i * 17) * weit + 6);
          b.position.y += (hinten ? 24 : 9) * alter + 10 * eigen(i) * weit;
          b.position.x += (eigen(i + 9) - 0.5) * 22 * weit;
          b.scale.setScalar(blitzt ? (hinten ? 12 : 26) : (hinten ? 9 : 18) + (hinten ? 26 : 62) * Math.sqrt(anteil) * (0.7 + 0.6 * eigen(i + 4)));
          b.material.color.copy(blitzt ? feuer : grau);
          b.material.blending = blitzt ? AdditiveBlending : NormalBlending;
          b.material.opacity = blitzt ? 1 : 0.85 * (1 - anteil) ** 1.6;
        });
      }
    },
    schliessen: () => {
      for (const { ballen } of wolken) for (const b of ballen) b.material.dispose();
      fleck.dispose();
    },
  };
}
