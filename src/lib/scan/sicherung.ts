import { buchStandEintragen, buchZuletzt, type Geraet } from "@/daten/scanBuecher";
import { invokeFunction } from "@/lib/functionError";
import { beiNeuemText, dateiLaden, dateiSpeichern, merkerLaden, merkerLoeschen, merkerSpeichern, textLaden, textSpeichern, type GespeicherterText, type Sitzung } from "./speicher";

/**
 * Sicherung eines angefangenen Buches in SharePoint (Ordner `Scanner/<id>`).
 *
 * Jede Aufnahme geht gleich nach dem Verarbeiten hoch: das Foto, die
 * fertigen Seiten, der gelesene Text und der Stand der Sitzung. So lässt
 * sich ein Buch auf einem anderen Gerät fortsetzen, und ein volles oder
 * verlorenes Handy kostet nichts. Hochgeladen wird im Hintergrund und der
 * Reihe nach; scheitert es (kein Netz), versucht es die Sicherung später
 * wieder. Was schon oben ist, merkt sie sich je Buch im Merker.
 */

/** Der Stand der Sitzung im Ordner des Buches. */
const SITZUNG = "sitzung.json";
export const dateiName = (id: string) => `${id}.jpg`;
export const textName = (seiteId: string) => `t-${seiteId}.json`;

/** So viele Hochladeadressen holt ein Aufruf; mehr nimmt die Edge Function nicht. */
const BUENDEL = 10;
/** Nach einem Fehler so lange warten, bevor die Sicherung es wieder versucht. */
const PAUSE_MS = 30_000;

const erledigtSchluessel = (projekt: string) => `sicherung-erledigt:${projekt}`;
const standSchluessel = (projekt: string) => `sicherung-stand:${projekt}`;

/** Ordner und Eintrag löschen – nach dem Hochladen des PDFs oder beim Verwerfen. */
export async function buchLoeschen(projekt: string): Promise<void> {
  await invokeFunction("sharepoint-files", { body: { action: "scan-loeschen", projekt } });
  await merkerLoeschen(erledigtSchluessel(projekt));
  await merkerLoeschen(standSchluessel(projekt));
}

interface FernDatei {
  name: string;
  size: number;
  url: string;
}

async function fernDateien(projekt: string, namen?: string[]): Promise<FernDatei[]> {
  const { dateien } = await invokeFunction<{ dateien: FernDatei[] }>("sharepoint-files", {
    body: { action: "scan-dateien", projekt, ...(namen ? { namen } : {}) },
  });
  return dateien;
}

async function herunterladen(url: string): Promise<Blob> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`SharePoint hat die Datei nicht geliefert (${r.status}).`);
  return r.blob();
}

/**
 * Das Foto einer Aufnahme vom Server holen, wenn es auf diesem Gerät fehlt
 * (das Buch wurde anderswo begonnen). Fotos lädt das Fortsetzen nicht mit:
 * Sie sind gross und werden nur zum Neu-Zuschneiden gebraucht.
 */
export async function rohHolen(projekt: string, rohId: string): Promise<Blob | undefined> {
  return (await dateienHolen(projekt, [rohId])).get(rohId);
}

/** So viele Namen nimmt die Edge Function je Aufruf. */
const NAMEN_JE_AUFRUF = 50;

/**
 * Bilder vom Server holen, die auf diesem Gerät fehlen, und hier ablegen.
 * Fertige Seiten fehlen etwa, wenn das Buch fortgesetzt wurde, während das
 * andere Gerät sie noch hochlud.
 *
 * @param ids Kennungen der Bilder (Fotos oder Seiten).
 * @returns Die gefundenen Bilder nach Kennung; was auch der Server nicht hat, fehlt.
 */
export async function dateienHolen(projekt: string, ids: string[]): Promise<Map<string, Blob>> {
  const geholt = new Map<string, Blob>();
  for (let i = 0; i < ids.length; i += NAMEN_JE_AUFRUF) {
    const teil = ids.slice(i, i + NAMEN_JE_AUFRUF);
    const urls = new Map((await fernDateien(projekt, teil.map(dateiName))).map((d) => [d.name, d.url]));
    for (const id of teil) {
      const url = urls.get(dateiName(id));
      if (!url) continue;
      const blob = await herunterladen(url);
      await dateiSpeichern(id, blob);
      geholt.set(id, blob);
    }
  }
  return geholt;
}

/** Wann dieses Gerät das Buch zuletzt gesichert hat (`updated_at`), oder null. */
export const eigenerStand = (projekt: string) => merkerLaden<string>(standSchluessel(projekt));

/**
 * Ein Buch von einem anderen Gerät holen: Stand, fertige Seiten und Text.
 * Was schon hier liegt, wird nicht noch einmal geladen.
 *
 * @returns Die Sitzung, wie sie zuletzt gesichert wurde.
 * @throws Wenn der Stand fehlt oder unlesbar ist.
 */
export async function buchHolen(projekt: string, fortschritt: (anteil: number) => void): Promise<Sitzung> {
  const dateien = new Map((await fernDateien(projekt)).map((d) => [d.name, d]));
  const stand = dateien.get(SITZUNG);
  if (!stand) throw new Error("Von diesem Buch ist noch kein Stand gesichert.");
  const sitzung = JSON.parse(await (await herunterladen(stand.url)).text()) as Sitzung;
  if (sitzung.version !== 1) throw new Error("Der gesicherte Stand ist unlesbar.");

  const seiten = sitzung.aufnahmen.flatMap((a) => a.seiten);
  const erledigt = new Set<string>([SITZUNG]);
  for (const a of sitzung.aufnahmen) if (dateien.has(dateiName(a.rohId))) erledigt.add(dateiName(a.rohId));
  let fertig = 0;
  for (const s of seiten) {
    const bild = dateien.get(dateiName(s.bildId));
    if (bild && !(await dateiLaden(s.bildId))) await dateiSpeichern(s.bildId, await herunterladen(bild.url));
    if (bild) erledigt.add(bild.name);
    const text = dateien.get(textName(s.id));
    if (text) {
      await textSpeichern(s.id, JSON.parse(await (await herunterladen(text.url)).text()) as GespeicherterText);
      erledigt.add(text.name);
    }
    fortschritt(++fertig / seiten.length);
  }
  await merkerSpeichern(erledigtSchluessel(projekt), [...erledigt]);
  const zuletzt = await buchZuletzt(projekt);
  if (zuletzt) await merkerSpeichern(standSchluessel(projekt), zuletzt);
  return { ...sitzung, projekt };
}

/** Was die Sicherung gerade tut – für eine kleine Anzeige. */
export interface SicherungsStand {
  /** Dateien, die noch hoch müssen (der Stand der Sitzung zählt mit). */
  offen: number;
  /** Gesetzt, solange das Hochladen scheitert. */
  fehler?: string;
}

/**
 * Lädt die Dateien eines Buches im Hintergrund hoch, eine nach der anderen.
 * `melden` erfährt jede Änderung des Standes.
 */
export class Sicherung {
  private erledigt = new Set<string>();
  private offen = new Map<string, () => Promise<Blob | undefined>>();
  private sitzung: Sitzung | null = null;
  private sitzungNeu = false;
  private laeuft = false;
  private beendet = false;
  private pause: ReturnType<typeof setTimeout> | null = null;
  private fehler: string | undefined;
  private bereit: Promise<void>;
  private abmelden: () => void;
  private wartende: (() => void)[] = [];

  constructor(
    readonly projekt: string,
    private readonly geraet: Geraet,
    private readonly melden: (s: SicherungsStand) => void,
    private readonly putImpl: typeof fetch = fetch,
  ) {
    this.bereit = merkerLaden<string[]>(erledigtSchluessel(projekt)).then((liste) => {
      for (const n of liste ?? []) this.erledigt.add(n);
    });
    this.abmelden = beiNeuemText((seiteId) => {
      this.erledigt.delete(textName(seiteId));
      this.textVormerken(seiteId);
      this.starten();
    });
  }

  /** Die Sitzung hat sich geändert: neue Dateien vormerken und den Stand neu sichern. */
  async geaendert(sitzung: Sitzung): Promise<void> {
    await this.bereit;
    if (this.beendet) return;
    // Texte, die später gelesen werden, meldet `beiNeuemText`. Nur beim
    // ersten Mal alle ansehen, sonst läse jede Aufnahme den Text aller Seiten.
    const ersteRunde = this.sitzung === null;
    this.sitzung = sitzung;
    this.sitzungNeu = true;
    for (const a of sitzung.aufnahmen) {
      this.dateiVormerken(a.rohId);
      for (const s of a.seiten) {
        this.dateiVormerken(s.bildId);
        if (ersteRunde) this.textVormerken(s.id);
      }
    }
    this.starten();
  }

  /**
   * Wartet, bis alles oben ist, auch der Stand der Sitzung. Fehlt das Netz,
   * wartet es mit, bis die Sicherung wieder durchkommt.
   */
  bisAllesOben(): Promise<void> {
    if (this.allesOben()) return Promise.resolve();
    return new Promise((ok) => this.wartende.push(ok));
  }

  private allesOben() {
    return !this.laeuft && !this.pause && this.offen.size === 0 && !this.sitzungNeu;
  }

  /** Nichts mehr hochladen (das Buch ist fertig oder verworfen). */
  beenden(): void {
    this.beendet = true;
    this.abmelden();
    if (this.pause) clearTimeout(this.pause);
    this.offen.clear();
  }

  private dateiVormerken(id: string) {
    const name = dateiName(id);
    if (!this.erledigt.has(name) && !this.offen.has(name)) this.offen.set(name, () => dateiLaden(id));
  }

  private textVormerken(seiteId: string) {
    const name = textName(seiteId);
    if (this.erledigt.has(name) || this.offen.has(name)) return;
    this.offen.set(name, async () => {
      const t = await textLaden(seiteId);
      return t ? new Blob([JSON.stringify(t)], { type: "application/json" }) : undefined;
    });
  }

  private stand() {
    this.melden({ offen: this.offen.size + (this.sitzungNeu ? 1 : 0), fehler: this.fehler });
  }

  private starten() {
    this.stand();
    if (this.laeuft || this.pause || this.beendet) return;
    this.laeuft = true;
    void this.lauf().finally(() => {
      this.laeuft = false;
      if (!this.allesOben()) return;
      const wartende = this.wartende;
      this.wartende = [];
      for (const ok of wartende) ok();
    });
  }

  private async lauf(): Promise<void> {
    try {
      while (!this.beendet && this.offen.size > 0) {
        const buendel: [string, Blob][] = [];
        for (const [name, holen] of [...this.offen].slice(0, BUENDEL)) {
          const blob = await holen();
          // Ohne Inhalt (gelöscht, noch kein Text) gibt es nichts hochzuladen.
          if (blob?.size) buendel.push([name, blob]);
          else this.offen.delete(name);
        }
        if (buendel.length) await this.hochladen(buendel);
        for (const [name] of buendel) { this.offen.delete(name); this.erledigt.add(name); }
        await merkerSpeichern(erledigtSchluessel(this.projekt), [...this.erledigt]);
        this.stand();
      }
      // Den Stand erst, wenn alle Dateien oben sind, auf die er verweist.
      if (!this.beendet && this.sitzungNeu && this.sitzung) {
        const s = this.sitzung;
        this.sitzungNeu = false;
        await this.hochladen([[SITZUNG, new Blob([JSON.stringify(s)], { type: "application/json" })]]);
        const seiten = s.aufnahmen.reduce((n, a) => n + a.seiten.length, 0);
        const titel = s.angaben?.titel || s.weiche?.titel || "";
        const zuletzt = await buchStandEintragen(this.projekt, { titel, seiten, geraet: this.geraet });
        if (zuletzt) await merkerSpeichern(standSchluessel(this.projekt), zuletzt);
        // Während des Hochladens kam Neues dazu.
        if (this.offen.size || this.sitzungNeu) return this.lauf();
      }
      this.fehler = undefined;
      this.stand();
    } catch (err) {
      this.sitzungNeu = this.sitzungNeu || this.sitzung !== null;
      this.fehler = err instanceof Error ? err.message : String(err);
      this.stand();
      this.pause = setTimeout(() => { this.pause = null; this.starten(); }, PAUSE_MS);
    }
  }

  private async hochladen(dateien: [string, Blob][]): Promise<void> {
    const { urls } = await invokeFunction<{ urls: Record<string, string> }>("sharepoint-files", {
      body: { action: "scan-hochladen", projekt: this.projekt, namen: dateien.map(([n]) => n) },
    });
    for (const [name, blob] of dateien) {
      // In einem Stück: Graph nimmt bis 60 MiB je Stück, ein Foto ist weit kleiner.
      // Keine Anmeldung an diese Adresse, Graph lehnt sie dort ab.
      const r = await this.putImpl(urls[name], {
        method: "PUT",
        headers: { "Content-Range": `bytes 0-${blob.size - 1}/${blob.size}` },
        body: blob,
      });
      if (r.status !== 200 && r.status !== 201) throw new Error(`SharePoint hat ${name} nicht angenommen (${r.status}).`);
    }
  }
}
