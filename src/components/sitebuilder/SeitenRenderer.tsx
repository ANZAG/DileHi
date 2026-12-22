import {
  Abstandhalter, Besucherhinweis, BildMitKasten, Bildnachweise, Darstellungen, EigenesHtml, FotoMitKarte,
  FotoNebenKopf, TextMitEinzug, Einzelbild, Galerie, Karten, Lagekarte, Kennzahlen, Knopf, Kontaktformular, Logos, Personenbilder,
  Quellen, Rahmenkasten, Seitenkopf, Termine, Textabschnitt, Titelbild, Trennlinie,
  Ueberschrift, Veranstalteranfrage, ZweiSpalten, Auftritte,
} from "./bausteine";
import { Aktionskaesten, Eckdaten, Willkommen, Zeitstrahl } from "./bausteineStartseite";
import { Hinweiskasten } from "./Hinweiskasten";
import { Vereinsangaben } from "./Vereinsangaben";

/**
 * Die Bausteine kennen ihre Eigenschaften genau; hier kommen sie als JSON
 * herein und sind deshalb nur `unknown`. Die eine Zusicherung steht bewusst an
 * dieser Stelle und nicht in den Bausteinen selbst.
 */
type BausteinKomponente = (props: Record<string, unknown>) => JSX.Element | null;

const BAUSTEINE: Record<string, BausteinKomponente> = {
  Titelbild,
  Seitenkopf,
  Ueberschrift,
  Textabschnitt,
  ZweiSpalten,
  BildMitKasten,
  FotoMitKarte,
  FotoNebenKopf,
  TextMitEinzug,
  Rahmenkasten,
  Personenbilder,
  Kennzahlen,
  Auftritte,
  Einzelbild,
  Lagekarte,
  Karten,
  Knopf,
  Galerie,
  Bildnachweise,
  Besucherhinweis,
  Quellen,
  Logos,
  Darstellungen,
  Termine,
  Kontaktformular,
  Veranstalteranfrage,
  Willkommen,
  Eckdaten,
  Zeitstrahl,
  Aktionskaesten,
  Hinweiskasten,
  Vereinsangaben,
  Abstandhalter,
  Trennlinie,
  EigenesHtml,
} as unknown as Record<string, BausteinKomponente>;

/**
 * Welche Bausteine die Seitenanzeige kennt – fuer den Test, der sie mit der
 * Liste im Editor vergleicht. Ein Baustein, der hier fehlt, fiele auf der
 * Seite lautlos weg.
 */
export const BAUSTEIN_NAMEN = Object.keys(BAUSTEINE);

export interface SeitenDaten {
  content?: { type: string; props?: Record<string, unknown> }[];
  root?: Record<string, unknown>;
}

/**
 * Zeigt eine gespeicherte Seite an – ohne Puck.
 *
 * Pucks eigenes `Render` hängt am Bündel des Editors (rund 161 kB gepackt),
 * das sonst jeder Besucher laden müsste. Die Schleife genügt, solange die
 * Bausteine flach liegen; Bausteine mit Ablagezonen bräuchten sie rekursiv.
 */
export default function SeitenRenderer({ daten }: { daten: SeitenDaten | null }) {
  const bloecke = daten?.content ?? [];

  return (
    <>
      {bloecke.map((block, i) => {
        const Baustein = BAUSTEINE[block.type];
        // Ein umbenannter oder entfernter Baustein in einer älteren Seite darf
        // die Seite nicht mitreissen.
        if (!Baustein) return null;
        const { id, ...props } = (block.props ?? {}) as Record<string, unknown> & { id?: string };
        return <Baustein key={id ?? i} {...props} />;
      })}
    </>
  );
}
