import { buchStandEintragen, buchZuletzt, type Geraet } from "@/daten/scanBuecher";
import { invokeFunction } from "@/lib/functionError";
import { nebeneinander } from "@/lib/nebeneinander";
import { beiNeuemText, dateiLaden, dateiSpeichern, merkerLaden, merkerLoeschen, merkerSpeichern, textLaden, textSpeichern, type GespeicherterText, type Sitzung } from "./speicher";
import { zusammenfuehren } from "./zusammenfuehren";

/**
 * Sicherung eines angefangenen Buches in SharePoint (Ordner `Scanner/<id>`).
 *
 * Jede Aufnahme geht gleich nach dem Verarbeiten hoch: das Foto, die
 * fertigen Seiten, der gelesene Text und der Stand der Sitzung. So lässt
 * sich ein Buch auf einem anderen Gerät fortsetzen, und ein volles oder
 * verlorenes Handy kostet nichts. Hochgeladen wird im Hintergrund; scheitert
 * es (kein Netz), versucht es die Sicherung später wieder. Was schon oben
 * ist, merkt sie sich je Buch im Merker.
 *
 * Den Stand der Sitzung schreibt ein Gerät nur, solange der Eintrag in
 * `scan_projects` noch der ist, den es selbst zuletzt geschrieben oder geholt
 * hat. Sonst ging es anderswo weiter: Dann führt es beide Stände zusammen
 * (`zusammenfuehren`) und schreibt erst danach.
 */

/** Der Stand der Sitzung im Ordner des Buches. */
const SITZUNG = "sitzung.json";
export const dateiName = (id: string) => `${id}.jpg`;
export const textName = (seiteId: string) => `t-${seiteId}.json`;

/** So viele Hochladeadressen holt ein Aufruf; mehr nimmt die Edge Function nicht. */
const BUENDEL = 10;
/** Nach einem Fehler so lange warten, bevor die Sicherung es wieder versucht. */
const PAUSE_MS = 30_000;
/**
 * So viele Dateien gehen zugleich. Bei kleinen Dateien kostet das Warten auf
 * die Antwort mehr als die Leitung; mehr brächte am Handy der Kamera ins Gehege.
 */
const HOCH_ZUGLEICH = 3;
const RUNTER_ZUGLEICH = 5;

const erledigtSchluessel = (projekt: string) => `sicherung-erledigt:${projekt}`;
const standSchluessel = (projekt: string) => `sicherung-stand:${projekt}`;
const versuchSchluessel = (projekt: string) => `sicherung-versuch:${projekt}`;
const inhaltSchluessel = (projekt: string) => `sicherung-inhalt:${projekt}`;

/**
 * Woran sich zeigt, ob der Stand neu hochmuss. Ohne den Zuschnitt der Kamera:
 * Der folgt dem Buch im Bild mehrmals in der Minute und gilt nur hier.
 */
const inhaltVon = (s: Sitzung) => JSON.stringify({ ...s, zuschnitt: undefined });

/** Ordner und Eintrag löschen – nach dem Hochladen des PDFs oder beim Verwerfen. */
export async function buchLoeschen(projekt: string): Promise<void> {
  await invokeFunction("sharepoint-files", { body: { action: "scan-loeschen", projekt } });
  await merkerLoeschen(erledigtSchluessel(projekt));
  for (const s of [standSchluessel, versuchSchluessel, inhaltSchluessel]) await merkerLoeschen(s(projekt));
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

async function abrufen(url: string): Promise<Response> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`SharePoint hat die Datei nicht geliefert (${r.status}).`);
  return r;
}

const herunterladen = async (url: string): Promise<Blob> => (await abrufen(url)).blob();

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
    await nebeneinander(teil, RUNTER_ZUGLEICH, async (id) => {
      const url = urls.get(dateiName(id));
      if (!url) return;
      const blob = await herunterladen(url);
      await dateiSpeichern(id, blob);
      geholt.set(id, blob);
    });
  }
  return geholt;
}

/**
 * Ging es mit dem Buch auf einem anderen Gerät weiter?
 *
 * Verglichen wird auf Gleichheit, nicht auf „später“: Die Uhren zweier Geräte
 * gehen nicht gleich. Als eigener Stand gilt auch der letzte Versuch, denn
 * bricht das Netz erst bei der Antwort ab, steht er trotzdem in der Tabelle.
 *
 * @param dort `updated_at` des Eintrags in `scan_projects`.
 */
async function anderswoWeiter(projekt: string, dort: string | null): Promise<boolean> {
  const stand = await merkerLaden<string>(standSchluessel(projekt));
  if (!dort || !stand) return false;
  const versuch = await merkerLaden<string>(versuchSchluessel(projekt));
  return ![stand, versuch].some((x) => x && Date.parse(x) === Date.parse(dort));
}

/**
 * Ein Buch von einem anderen Gerät holen: Stand, fertige Seiten und Text.
 * Was schon hier liegt, wird nicht noch einmal geladen und nichts davon
 * gelöscht: Bricht das Holen ab, ist der bisherige Stand noch ganz da.
 *
 * @returns Die Sitzung, wie sie zuletzt gesichert wurde.
 * @throws Wenn der Stand fehlt oder unlesbar ist.
 */
export async function buchHolen(projekt: string, fortschritt: (anteil: number) => void): Promise<Sitzung> {
  // Vor dem Stand gelesen: Sichert das andere Gerät währenddessen weiter,
  // fällt es beim nächsten Sichern auf.
  const zuletzt = await buchZuletzt(projekt);
  const dateien = new Map((await fernDateien(projekt)).map((d) => [d.name, d]));
  const stand = dateien.get(SITZUNG);
  if (!stand) throw new Error("Von diesem Buch ist noch kein Stand gesichert.");
  const sitzung = await (await abrufen(stand.url)).json() as Sitzung;
  if (sitzung.version !== 1) throw new Error("Der gesicherte Stand ist unlesbar.");

  const seiten = sitzung.aufnahmen.flatMap((a) => a.seiten);
  const erledigt = new Set<string>([SITZUNG]);
  for (const a of sitzung.aufnahmen) if (dateien.has(dateiName(a.rohId))) erledigt.add(dateiName(a.rohId));
  let fertig = 0;
  await nebeneinander(seiten, RUNTER_ZUGLEICH, async (s) => {
    const bild = dateien.get(dateiName(s.bildId));
    if (bild && !(await dateiLaden(s.bildId))) await dateiSpeichern(s.bildId, await herunterladen(bild.url));
    if (bild) erledigt.add(bild.name);
    const text = dateien.get(textName(s.id));
    if (text) {
      await textSpeichern(s.id, await (await abrufen(text.url)).json() as GespeicherterText);
      erledigt.add(text.name);
    }
    fortschritt(++fertig / seiten.length);
  });
  await merkerSpeichern(erledigtSchluessel(projekt), [...erledigt]);
  if (zuletzt) await merkerSpeichern(standSchluessel(projekt), zuletzt);
  await merkerLoeschen(versuchSchluessel(projekt));
  const geholt = { ...sitzung, projekt };
  await merkerSpeichern(inhaltSchluessel(projekt), inhaltVon(geholt));
  return geholt;
}

/** Was die Sicherung gerade tut – für eine kleine Anzeige. */
export interface SicherungsStand {
  /** Dateien, die noch hoch müssen (der Stand der Sitzung zählt mit). */
  offen: number;
  /** Gesetzt, solange das Hochladen scheitert. */
  fehler?: string;
  /** Das Buch ist fertig oder anderswo verworfen: In der Sicherung gibt es es nicht mehr. */
  weg?: boolean;
}

/**
 * Führt die offene Sitzung mit einem anderen Stand zusammen und speichert sie
 * auf dem Gerät. Ergebnis ist die neue Sitzung, oder `null`, wenn inzwischen
 * ein anderes Buch offen ist.
 */
export type Verbinden = (zusammen: (hier: Sitzung) => Sitzung) => Promise<Sitzung | null>;

/** Der Stand der Sitzung, wie ihn zuletzt ein Gerät gesichert hat, oder `null`. */
async function standHolen(projekt: string): Promise<Sitzung | null> {
  const [datei] = await fernDateien(projekt, [SITZUNG]);
  if (!datei) return null;
  const sitzung = await (await abrufen(datei.url)).json() as Sitzung;
  if (sitzung.version !== 1) throw new Error("Der gesicherte Stand ist unlesbar.");
  return { ...sitzung, projekt };
}

/**
 * Lädt die Dateien eines Buches im Hintergrund hoch.
 * `melden` erfährt jede Änderung des Standes.
 */
export class Sicherung {
  private erledigt = new Set<string>();
  private offen = new Map<string, () => Promise<Blob | undefined>>();
  private sitzung: Sitzung | null = null;
  private sitzungNeu = false;
  private laeuft = false;
  private beendet = false;
  /** Der letzte Stand, den dieses Gerät und die Sicherung gemeinsam hatten (`inhaltVon`). */
  private inhalt: string | undefined;
  /** Seit dem Öffnen oder `nachsehen` geprüft, ob es anderswo weiterging. */
  private nachgesehen = false;
  private pause: ReturnType<typeof setTimeout> | null = null;
  private fehler: string | undefined;
  private bereit: Promise<void>;
  private abmelden: () => void;
  private weg = false;
  private wartende: { ok: () => void; fehler: (e: Error) => void }[] = [];

  constructor(
    readonly projekt: string,
    private readonly geraet: Geraet,
    private readonly melden: (s: SicherungsStand) => void,
    private readonly verbinden: Verbinden,
    private readonly putImpl: typeof fetch = fetch,
  ) {
    this.bereit = (async () => {
      for (const n of await merkerLaden<string[]>(erledigtSchluessel(projekt)) ?? []) this.erledigt.add(n);
      this.inhalt = await merkerLaden<string>(inhaltSchluessel(projekt));
    })();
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
    this.sitzungNeu = inhaltVon(sitzung) !== this.inhalt;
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
   *
   * @throws Wenn es das Buch in der Sicherung nicht mehr gibt.
   */
  bisAllesOben(): Promise<void> {
    if (this.weg) return Promise.reject(this.wegFehler());
    if (this.allesOben()) return Promise.resolve();
    return new Promise((ok, fehler) => this.wartende.push({ ok, fehler }));
  }

  /** Nachsehen, ob ein anderes Gerät inzwischen etwas gesichert hat. */
  nachsehen(): void {
    if (!this.sitzung || this.laeuft) return;
    this.nachgesehen = false;
    this.starten();
  }

  private wegFehler() {
    return new Error("Dieses Buch gibt es in der Sicherung nicht mehr");
  }

  private allesOben() {
    return !this.laeuft && !this.pause && this.offen.size === 0 && !this.sitzungNeu;
  }

  /** Nichts mehr hochladen (das Buch ist fertig oder verworfen). */
  beenden(): void {
    this.beendet = true;
    this.abmelden();
    if (this.pause) clearTimeout(this.pause);
    this.pause = null;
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
    this.melden({ offen: this.offen.size + (this.sitzungNeu ? 1 : 0), fehler: this.fehler, ...(this.weg ? { weg: true } : {}) });
  }

  private starten() {
    this.stand();
    if (this.laeuft || this.pause || this.beendet || this.weg) return;
    this.laeuft = true;
    void this.lauf().finally(() => {
      this.laeuft = false;
      if (this.beendet) return;
      if (!this.allesOben() && !this.weg) {
        // Zwischen dem letzten Blick des Laufs und hier kam Neues dazu.
        if (!this.pause) this.starten();
        return;
      }
      const wartende = this.wartende;
      this.wartende = [];
      for (const w of wartende) if (this.weg) w.fehler(this.wegFehler()); else w.ok();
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
        try {
          if (buendel.length) await this.hochladen(buendel, (name) => { this.offen.delete(name); this.erledigt.add(name); });
        } finally {
          await merkerSpeichern(erledigtSchluessel(this.projekt), [...this.erledigt]);
        }
        this.stand();
      }
      // Den Stand erst, wenn alle Dateien oben sind, auf die er verweist.
      if (!this.beendet && this.sitzung && (this.sitzungNeu || !this.nachgesehen)) {
        const dort = await buchZuletzt(this.projekt);
        if (!dort) {
          this.weg = true;
          return this.stand();
        }
        if (await anderswoWeiter(this.projekt, dort)) await this.standVerbinden(dort);
        this.nachgesehen = true;
        // Beim Zusammenführen kamen Dateien dazu, die noch vor dem Stand hochmüssen.
        if (this.beendet) return;
        if (this.sitzungNeu && !this.offen.size) await this.sitzungSichern(this.sitzung, dort);
        // Während des Hochladens kam Neues dazu.
        if (this.offen.size || this.sitzungNeu) return this.lauf();
      }
      this.fehler = undefined;
      this.stand();
    } catch (err) {
      this.sitzungNeu = this.sitzung !== null && inhaltVon(this.sitzung) !== this.inhalt;
      this.fehler = err instanceof Error ? err.message : String(err);
      this.stand();
      this.pause = setTimeout(() => { this.pause = null; this.starten(); }, PAUSE_MS);
    }
  }

  /**
   * Den Stand des anderen Geräts mit dem von hier zusammenführen.
   *
   * @param zeit `updated_at`, gelesen vor dem Stand: Sichert das andere Gerät
   *             währenddessen weiter, fällt es beim nächsten Mal auf.
   */
  private async standVerbinden(zeit: string): Promise<void> {
    const dort = await standHolen(this.projekt);
    if (dort) {
      // Dessen Dateien sind schon oben, sonst gäbe es den Stand nicht.
      for (const a of dort.aufnahmen) for (const id of [a.rohId, ...a.seiten.map((s) => s.bildId)]) {
        this.erledigt.add(dateiName(id));
        this.offen.delete(dateiName(id));
      }
      const basis = this.inhalt ? JSON.parse(this.inhalt) as Sitzung : undefined;
      const vorher = this.sitzung;
      const zusammen = await this.verbinden((hier) => zusammenfuehren(basis, hier, dort));
      if (!zusammen || this.beendet) return;
      // Kam unterdessen schon ein neuerer Stand über `geaendert`, gilt der.
      if (this.sitzung === vorher) this.sitzung = zusammen;
      this.inhalt = inhaltVon(dort);
      this.sitzungNeu = inhaltVon(this.sitzung!) !== this.inhalt;
      // Erst nachdem die Sitzung auf dem Gerät gespeichert ist: Bricht es
      // vorher ab, wird mit derselben Grundlage noch einmal zusammengeführt.
      await merkerSpeichern(erledigtSchluessel(this.projekt), [...this.erledigt]);
      await merkerSpeichern(inhaltSchluessel(this.projekt), this.inhalt);
    } else {
      this.sitzungNeu = true;
    }
    await merkerSpeichern(standSchluessel(this.projekt), zeit);
    await merkerLoeschen(versuchSchluessel(this.projekt));
  }

  private async sitzungSichern(s: Sitzung, bisher: string): Promise<void> {
    this.sitzungNeu = false;
    const inhalt = inhaltVon(s);
    await this.hochladen([[SITZUNG, new Blob([JSON.stringify(s)], { type: "application/json" })]]);
    const seiten = s.aufnahmen.reduce((n, a) => n + a.seiten.length, 0);
    const titel = s.angaben?.titel || s.weiche?.titel || "";
    const versuch = new Date().toISOString();
    await merkerSpeichern(versuchSchluessel(this.projekt), versuch);
    const zuletzt = await buchStandEintragen(this.projekt, { titel, seiten, geraet: this.geraet, zeit: versuch }, bisher);
    if (!zuletzt) {
      // Ein zweites Gerät hat im selben Augenblick gesichert: noch einmal, dann mit dessen Stand.
      this.sitzungNeu = true;
      return;
    }
    await merkerSpeichern(standSchluessel(this.projekt), zuletzt);
    this.inhalt = inhalt;
    await merkerSpeichern(inhaltSchluessel(this.projekt), inhalt);
  }

  private async hochladen(dateien: [string, Blob][], fertig?: (name: string) => void): Promise<void> {
    const { urls } = await invokeFunction<{ urls: Record<string, string> }>("sharepoint-files", {
      body: { action: "scan-hochladen", projekt: this.projekt, namen: dateien.map(([n]) => n) },
    });
    // Als Methode aufgerufen lehnt der Browser `fetch` ab („Illegal invocation“).
    const { putImpl } = this;
    await nebeneinander(dateien, HOCH_ZUGLEICH, async ([name, blob]) => {
      // In einem Stück: Graph nimmt bis 60 MiB je Stück, ein Foto ist weit kleiner.
      // Keine Anmeldung an diese Adresse, Graph lehnt sie dort ab.
      const r = await putImpl(urls[name], {
        method: "PUT",
        headers: { "Content-Range": `bytes 0-${blob.size - 1}/${blob.size}` },
        body: blob,
      });
      if (r.status !== 200 && r.status !== 201) throw new Error(`SharePoint hat ${name} nicht angenommen (${r.status}).`);
      fertig?.(name);
    });
  }
}
