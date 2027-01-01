import type { ReactNode } from "react";
import { nachMuster } from "@/lib/datumsmuster";
import { BedDouble, CalendarClock, Car, ClipboardList, CookingPot, Flag, Hammer, HandHelping, ListChecks, MapPin, PackageOpen, ReceiptText, Send, ShoppingBasket, Tent, UtensilsCrossed, Wind, type LucideIcon } from "lucide-react";
import EvalCatering, { type AllergyNote, type CateringDay } from "@/neu/components/evaluation/EvalCatering";
import EvalHelperTasks, { type HelperTaskResult } from "@/neu/components/evaluation/EvalHelperTasks";
import { Abschnitt, Bedarf, Fahren, Namen, Schlafen, aufenthalt, tagLang, zahlwort } from "@/neu/components/anmeldung/Dashboard";
import { fahrten, naechte, widersprueche, type Person } from "@/neu/components/anmeldung/auswertung";
import { euro } from "@/lib/geld";
import type { Auslage } from "@/lib/auslagen";
import { geldstand, schaetze } from "@/neu/components/kueche/essensgeld";
import Essensgeldseite from "@/neu/components/kueche/Essensgeldseite";
import Einkauf from "@/neu/components/kueche/Einkauf";
import Essensplan from "@/neu/components/kueche/Essensplan";
import { einkaufsliste, mahlzeiten } from "@/neu/components/kueche/kueche";
import { Zaehler, type Mitglied } from "./Bausteine";
import Kuechenzettel from "./Kuechenzettel";
import Packliste from "./Packliste";
import { packstand } from "./packliste";
import Programm from "./Programm";
import type { Mithilfe } from "./usePlanung";
import { bereichDerAufgabe, besetzung, materialfahrt, type Einstellungen, type Gruppe } from "./planung";

/** Ein Punkt der Planung: eine Zeile auf der Übersicht und eine eigene Seite dahinter. */
export interface Punkt {
  id: string;
  name: string;
  bild: LucideIcon;
  gruppe: Gruppe;
  /** Wo die Sache steht, in einem Satz. */
  stand: string;
  /** Füllung des Rings, 0 bis 1. */
  anteil: number;
  fehlt?: number;
  /** Steht statt der Zahl, wenn sich nichts Sinnvolles zählen lässt. */
  offen?: string;
  /** Steht ganz oben, noch vor den Punkten darunter. */
  zettel?: ReactNode;
  inhalt: ReactNode;
  /** Punkte mit eigener Seite, die auf dieser hier stehen. */
  unter?: Punkt[];
}

interface Angaben {
  einst: Einstellungen;
  personen: Person[];
  offeneMitglieder: string[];
  anmeldungOffen: boolean;
  helfer: HelperTaskResult[];
  /** Zeile zu Einkauf und Küche aus Formularen ohne Helferaufgaben. */
  kuechenzeile?: string;
  mitFahrten: boolean;
  essen?: { days: CateringDay[]; dietOptions: string[]; allergies: AllergyNote[]; hasDiet: boolean };
  /** Wer etwas ausstellt oder noch Ausrüstung braucht, aus der Anmeldung. */
  stelltAus: { name: string; zusatz?: string }[];
  braucht: { name: string; zusatz?: string }[];
  zelte: number;
  termin?: { id: string; title: string; start_date: string; end_date: string | null };
  mitglieder: Mitglied[];
  ich?: string;
  /** Was für das Essen schon ausgegeben wurde; fehlt, wenn der Verein keine Auslagen führt. */
  ausgaben?: Auslage[];
  /** Ob das die Ausgaben aller sind; sonst nur die eigenen, und eine Summe wäre falsch. */
  siehtAuslagen: boolean;
  /** Die Küche darf auch ändern, wer nur für sie zuständig ist. */
  speichereKueche?: (patch: Partial<Einstellungen>) => void;
  /** Die Packliste darf auch abhaken, wer beim Packen hilft. */
  speicherePackliste?: (patch: Partial<Einstellungen>) => void;
  /** Ohne Angabe darf nur angesehen werden. */
  speichere?: (patch: Partial<Einstellungen>) => void;
  mithilfe: Mithilfe;
  /**
   * Was die Anmeldungen hergeben: Die Leitung sieht alles, die Küche Namen und
   * Essen, alle anderen nur, wie viele an welchem Tag da sind.
   */
  sicht: "alles" | "kueche" | "zahlen";
  /** Nur für die Leitung. */
  formular?: ReactNode;
  lager?: ReactNode;
}

const teil = (da: number, von: number) => (von > 0 ? Math.min(1, da / von) : 0);

/** Eine Gruppe von Helferaufgaben mit allen, die noch frei sind. */
function Helfer({ aufgaben, personen }: { aufgaben: HelperTaskResult[]; personen: Person[] }) {
  if (aufgaben.length === 0) {
    return <Abschnitt titel="Wer hilft"><p className="dash-satz">Im Formular fragt noch nichts danach. Unter „Anmeldung“ kannst du bei den Helferaufgaben etwas ergänzen.</p></Abschnitt>;
  }
  const frei = personen.filter((p) => p.aufgaben.length === 0);
  return (
    <>
      <EvalHelperTasks tasks={aufgaben} />
      {widersprueche(personen, aufgaben).map((w) => <p key={w.name + w.aufgabe} className="dash-hinweis">{w.name} ist bei „{w.aufgabe}“ eingetragen, am {tagLang(w.tag)} aber nicht da.</p>)}
      {besetzung(aufgaben).fehlen > 0 && <Namen titel="Noch ohne Aufgabe" namen={frei.map((p) => ({ name: p.name, zusatz: aufenthalt(p) }))} />}
    </>
  );
}

function Material({ einst, personen, speichere }: Pick<Angaben, "einst" | "personen" | "speichere">) {
  const zahlen = einst.plan_haenger ?? {};
  const m = materialfahrt(personen, zahlen);
  const setze = (patch: typeof zahlen) => speichere?.({ plan_haenger: { ...zahlen, ...patch } });
  const angemeldet = personen.filter((p) => p.anhaenger);
  return (
    <Abschnitt titel="Material" zusatz={m.gebraucht > 0 && <Bedarf fehlt={m.fehlen} />}>
      <div className="plan-zaehler">
        <Zaehler was="Hänger, die wir brauchen" wert={zahlen.gebraucht} sperre={!speichere} onChange={(gebraucht) => setze({ gebraucht })} />
        <Zaehler was="Hänger vom Verein" wert={zahlen.verein ?? 0} sperre={!speichere} onChange={(verein) => setze({ verein })} />
      </div>
      <p className="dash-hinweis">
        {m.haenger === 0 ? "Bisher bringt niemand einen Hänger mit." : `${m.haenger} ${m.haenger === 1 ? "Hänger ist" : "Hänger sind"} da, ${m.zugfahrzeuge.length} ${m.zugfahrzeuge.length === 1 ? "Auto kann" : "Autos können"} ziehen.`}
        {m.zugfahrzeuge.length < Math.min(m.gebraucht, m.haenger) && " Es fehlt ein Zugfahrzeug."}
        {m.fahren < Math.min(m.haenger, m.zugfahrzeuge.length) && " Ein Zugfahrzeug kommt erst nach dem ersten Tag."}
      </p>
      <div className="dash-spalten">
        <Namen titel="Bringen einen Hänger" namen={angemeldet.map((p) => ({ name: p.name }))} />
        <Namen titel="Können ziehen" namen={m.zugfahrzeuge.map((p) => ({ name: p.name, zusatz: p.tage[0] && `ab ${tagLang(p.tage[0])}` }))} />
      </div>
    </Abschnitt>
  );
}

const BILD_JE_PUNKT: Record<string, LucideIcon> = { "fest-platz": MapPin, "fest-infos": Send, "fest-trocknen": Wind };

/** Rechnet aus Anmeldungen und Einstellungen, wo jeder Punkt der Planung steht. */
export function bauePunkte(a: Angaben): Punkt[] {
  const { einst, personen, helfer, speichere } = a;
  const je = (b: ReturnType<typeof bereichDerAufgabe>) => helfer.filter((h) => bereichDerAufgabe(h.label) === b);
  const aufgabenstand = (punkt: string) => {
    const hier = (einst.plan_aufgaben ?? []).filter((x) => x.bereich === punkt);
    const fertig = hier.filter((x) => x.fertig).length;
    return { stand: hier.length === 0 ? "Noch keine Aufgaben" : `${fertig} von ${hier.length} erledigt`, anteil: teil(fertig, hier.length) };
  };
  const mitNamen = a.sicht !== "zahlen";
  const mitfahrten = a.mitFahrten && a.sicht === "alles";
  /** Ohne die Namen ließe sich nicht sagen, wie viele Plätze noch frei sind; dann zählen die Aufgaben. */
  const helferstand = (aufgaben: HelperTaskResult[], punkt: string) => {
    if (!mitNamen) return { ...aufgabenstand(punkt), fehlt: 0 };
    const b = besetzung(aufgaben);
    return {
      stand: aufgaben.length === 0 ? "Noch niemand gefragt" : b.noetig ? `${b.da} von ${b.noetig} Plätzen besetzt` : zahlwort(new Set(aufgaben.flatMap((x) => x.names)).size, "Person hilft", "Personen helfen"),
      anteil: teil(b.da, b.noetig), fehlt: b.fehlen,
    };
  };
  const punkte: Punkt[] = [];

  const programm = einst.program_items ?? [];
  const ohnePerson = programm.filter((p) => !p.person).length;
  if (a.formular) punkte.push({
    id: "formular", name: "Anmeldung", bild: ClipboardList, gruppe: "anfang",
    stand: a.anmeldungOffen
      ? [einst.closes_at ? `Offen bis ${nachMuster(einst.closes_at, "d. MMMM")}` : "Offen", a.offeneMitglieder.length > 0 && `${a.offeneMitglieder.length} ohne Antwort`].filter(Boolean).join(", ")
      : personen.length > 0 ? `Geschlossen, ${zahlwort(personen.length, "Anmeldung", "Anmeldungen")}` : "Noch nicht offen",
    anteil: a.anmeldungOffen ? teil(personen.length, personen.length + a.offeneMitglieder.length) : personen.length > 0 ? 1 : 0,
    inhalt: a.formular,
  });
  punkte.push({
    id: "programm", name: "Programm", bild: CalendarClock, gruppe: "anfang",
    stand: programm.length === 0 ? "Noch nichts eingetragen" : [zahlwort(programm.length, "Programmpunkt", "Programmpunkte"), ohnePerson > 0 && `${ohnePerson} ohne Person`].filter(Boolean).join(", "),
    anteil: teil(programm.length - ohnePerson, programm.length), fehlt: ohnePerson,
    inhalt: <Programm punkte={programm} stelltAus={a.stelltAus} onChange={speichere && ((program_items) => speichere({ program_items }))} />,
  });

  if (helfer.length > 0) {
    const packen = je("packen"), aufbau = je("aufbau");
    const liste = einst.plan_packliste ?? [];
    const vorbei = !!a.termin && new Date(a.termin.end_date ?? a.termin.start_date) < new Date();
    const packe = a.speicherePackliste;
    punkte.push({
      id: "packen", name: "Ein- und Ausräumen", bild: PackageOpen, gruppe: "fein", ...helferstand(packen, "packen"),
      unter: [{
        id: "packen-liste", name: "Packliste", bild: ListChecks, gruppe: "fein", ...packstand(liste, vorbei),
        inhalt: <Packliste eventId={a.termin?.id} mithilfe={a.mithilfe} packtMit={personen.some((p) => p.userId && p.userId === a.ich)} liste={liste} vorbei={vorbei} titel={a.termin?.title} mitglieder={a.mitglieder} ich={a.ich} onChange={packe && ((plan_packliste) => packe({ plan_packliste }))} />,
      }],
      inhalt: mitNamen && <><Helfer aufgaben={packen} personen={personen} /><Namen titel="Brauchen noch Ausrüstung" namen={a.braucht} /></>,
    });
    if (mitfahrten) punkte.push(fahrzeugpunkt());
    punkte.push({ id: "aufbau", name: "Auf- und Abbau", bild: Hammer, gruppe: "fein", ...helferstand(aufbau, "aufbau"), inhalt: mitNamen && <Helfer aufgaben={aufbau} personen={personen} /> });
  } else if (mitfahrten) punkte.push(fahrzeugpunkt());

  const alleNaechte = naechte(personen);
  if (a.sicht === "alles" && alleNaechte.length > 0 && personen.some((p) => p.betten > 0)) {
    const enge = alleNaechte.reduce((x, y) => (y.fehlen > x.fehlen || (y.fehlen === x.fehlen && y.schlafen > x.schlafen) ? y : x));
    punkte.push({
      id: "schlafen", name: "Schlafplätze", bild: BedDouble, gruppe: "fein",
      stand: `${zahlwort(enge.betten, "Platz", "Plätze")} für ${enge.schlafen} in der vollsten Nacht`,
      anteil: teil(enge.betten, enge.schlafen), fehlt: enge.fehlen, inhalt: <Schlafen personen={personen} alle={alleNaechte} />,
    });
  }

  if (a.essen) {
    const kueche = je("kueche");
    const { fehlt } = helferstand(kueche, "kueche");
    const b = besetzung(kueche);
    const { days: tage, allergies: allergien } = a.essen;
    const plan = mahlzeiten(tage, einst.plan_mahlzeiten, a.termin?.start_date, a.termin?.end_date);
    const geplant = plan.filter((m) => m.gericht).length;
    const posten = einkaufsliste(plan, tage, einst.plan_einkauf);
    const besorgt = posten.filter((p) => p.gekauft).length;
    const ausgegeben = (a.ausgaben ?? []).reduce((s, x) => s + Number(x.amount), 0);
    const geld = einst.plan_essensgeld ?? {};
    const schaetzung = schaetze(plan, personen, geld);
    const aendere = a.speichereKueche;
    punkte.push({
      id: "kueche", name: "Küche", bild: CookingPot, gruppe: "fein",
      stand: `${geplant} von ${plan.length} Mahlzeiten geplant`,
      anteil: (teil(geplant, plan.length) + (b.noetig && mitNamen ? teil(b.da, b.noetig) : 1)) / 2, fehlt,
      zettel: mitNamen && <Kuechenzettel titel={a.termin?.title} essen={a.essen} helfer={kueche} mahlzeiten={plan} />,
      unter: [
        {
          id: "kueche-plan", name: "Essensplan", bild: UtensilsCrossed, gruppe: "fein",
          stand: `${geplant} von ${plan.length} Mahlzeiten geplant`, anteil: teil(geplant, plan.length), offen: geplant < plan.length ? `${plan.length - geplant} offen` : undefined,
          inhalt: <Essensplan alle={plan} titel={a.termin?.title} tage={tage} allergien={allergien} personen={personen} mitglieder={a.mitglieder} ich={a.ich}
            onChange={aendere && ((m) => aendere({ plan_mahlzeiten: [...(einst.plan_mahlzeiten ?? []).filter((x) => x.id !== m.id), m] }))} />,
        },
        {
          id: "kueche-einkauf", name: "Einkauf", bild: ShoppingBasket, gruppe: "fein",
          stand: posten.length === 0 ? "Entsteht aus dem Essensplan" : `${besorgt} von ${posten.length} besorgt`, anteil: teil(besorgt, posten.length), offen: besorgt < posten.length ? `${posten.length - besorgt} offen` : undefined,
          inhalt: <Einkauf mithilfe={a.mithilfe} posten={posten} stand={einst.plan_einkauf ?? {}} titel={a.termin?.title} mitglieder={a.mitglieder} ich={a.ich} onChange={aendere && ((plan_einkauf) => aendere({ plan_einkauf }))} />,
        },
        ...(a.termin ? [{
          id: "kueche-kasse", name: "Essensgeld", bild: ReceiptText, gruppe: "fein" as const,
          ...(geld.zahlt === "verein" && a.ausgaben
            ? { stand: ausgegeben === 0 || !a.siehtAuslagen ? "Der Verein zahlt" : `${euro(ausgegeben)} ausgegeben, der Verein zahlt`, anteil: a.siehtAuslagen ? teil(ausgegeben, schaetzung.kosten) : 0, offen: a.siehtAuslagen && schaetzung.kosten > 0 && ausgegeben > schaetzung.kosten ? "mehr als geschätzt" : undefined }
            : geldstand(schaetzung, geld, (id) => a.mitglieder.find((m) => m.id === id)?.display_name)),
          inhalt: <Essensgeldseite eventId={a.termin.id} titel={a.termin.title} plan={plan} personen={personen} geld={geld} auslagen={a.ausgaben} siehtAlle={a.siehtAuslagen} mitglieder={a.mitglieder} ich={a.ich} onChange={aendere && ((plan_essensgeld) => aendere({ plan_essensgeld }))} />,
        }] : []),
      ],
      inhalt: (
        <>
          <EvalCatering {...a.essen} />
          {mitNamen && (kueche.length > 0 ? <Helfer aufgaben={kueche} personen={personen} /> : a.kuechenzeile && <p className="dash-satz">{a.kuechenzeile}</p>)}
        </>
      ),
    });
  }

  if (a.lager) {
    const vonHand = Object.keys(einst.tent_positions ?? {}).length > 0;
    punkte.push({
      id: "versorgung", name: "Stellplan", bild: Tent, gruppe: "fein",
      stand: a.zelte === 0 ? "Noch keine Zelte" : `${zahlwort(a.zelte, "Zelt", "Zelte")}, ${vonHand ? "von Hand aufgestellt" : "noch nicht von Hand aufgestellt"}`,
      anteil: vonHand ? 1 : 0, offen: a.zelte > 0 && !vonHand ? "offen" : undefined, inhalt: a.lager,
    });
  }

  const dienste = je("dienste");
  if (dienste.length > 0) punkte.push({ id: "dienste", name: "Weitere Dienste", bild: HandHelping, gruppe: "fein", ...helferstand(dienste, "dienste"), inhalt: mitNamen && <Helfer aufgaben={dienste} personen={personen} /> });

  for (const p of einst.plan_punkte ?? []) {
    punkte.push({ id: p.id, name: p.name, bild: BILD_JE_PUNKT[p.id] ?? Flag, gruppe: p.gruppe, ...aufgabenstand(p.id), inhalt: null });
  }
  // Dahinter stünde sonst eine leere Seite.
  return mitNamen ? punkte : punkte.filter((p) => p.inhalt || p.unter || (einst.plan_aufgaben ?? []).some((x) => x.bereich === p.id));

  function fahrzeugpunkt(): Punkt {
    const alle = fahrten(personen);
    const m = materialfahrt(personen, einst.plan_haenger);
    const ohnePlatz = Math.max(0, ...(["hin", "zurueck"] as const).map((r) => alle.filter((f) => f.richtung === r).reduce((s, f) => s + f.fehlen, 0)));
    return {
      id: "fahrzeuge", name: "Autos und Hänger", bild: Car, gruppe: "fein",
      stand: [m.gebraucht > 0 ? `${m.fahren} von ${m.gebraucht} Hängern` : "Hänger noch offen", ohnePlatz > 0 ? `${ohnePlatz} ohne Mitfahrt` : "alle kommen mit"].join(", "),
      anteil: teil(personen.length - ohnePlatz, personen.length) * (m.gebraucht > 0 ? 0.5 : 1) + (m.gebraucht > 0 ? teil(m.fahren, m.gebraucht) * 0.5 : 0),
      // Hänger und Sitzplätze ergeben zusammen keine sinnvolle Zahl.
      fehlt: m.fehlen + ohnePlatz, offen: m.fehlen + ohnePlatz > 0 ? "reicht nicht" : undefined,
      inhalt: <><Material einst={einst} personen={personen} speichere={speichere} />{alle.length > 0 && <Fahren personen={personen} alle={alle} />}</>,
    };
  }
}
