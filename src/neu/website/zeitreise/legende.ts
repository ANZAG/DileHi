import type { Sprache } from "@/lib/sprachen.mjs";
import { GEMEINSAM, HESSEN, NASSAU, NORD, ORANIEN, PROVINZ, ZWEIG } from "./fahrplan";

interface Eintrag {
  /** Füllfarbe auf der Karte, sonst das gezeichnete Zeichen. */
  zeichen: string | "strich" | "pfeil";
  /** Je Station „1“, wenn die Karte dort etwas davon zeigt. */
  wann: string;
  text: Record<Sprache, string>;
}

/** Was Farben und Linien der Karte bedeuten. */
export const LEGENDE: Eintrag[] = [
  { zeichen: NASSAU, wann: "11111111100", text: {
    de: "Südliche Linie um Wiesbaden (walramisch), später das Herzogtum",
    en: "Southern line around Wiesbaden (Walramian), later the Duchy",
    fr: "Ligne du Sud autour de Wiesbaden (walramienne), plus tard le duché",
  } },
  { zeichen: ZWEIG, wann: "01111100000", text: {
    de: "Ihre Zweige, etwa Weilburg und Saarbrücken; 1803 neu gewonnenes Land",
    en: "Its branches, such as Weilburg and Saarbrücken; land newly gained in 1803",
    fr: "Ses branches, comme Weilburg et Sarrebruck ; terres acquises en 1803",
  } },
  { zeichen: NORD, wann: "11100000000", text: {
    de: "Nördliche Linie (ottonisch)",
    en: "Northern line (Ottonian)",
    fr: "Ligne du Nord (ottonienne)",
  } },
  { zeichen: GEMEINSAM, wann: "11111000000", text: {
    de: "Gemeinsam regiertes Gebiet",
    en: "Jointly governed territory",
    fr: "Territoire gouverné en commun",
  } },
  { zeichen: ORANIEN, wann: "00011110000", text: {
    de: "Dillenburg, ab 1544 das Haus Oranien",
    en: "Dillenburg, from 1544 the House of Orange",
    fr: "Dillenburg, à partir de 1544 la maison d’Orange",
  } },
  { zeichen: PROVINZ, wann: "00000000110", text: {
    de: "Preußische Provinz Hessen-Nassau",
    en: "Prussian Province of Hesse-Nassau",
    fr: "Province prussienne de Hesse-Nassau",
  } },
  { zeichen: HESSEN, wann: "11111111111", text: {
    de: "Hessen heute",
    en: "Hesse today",
    fr: "La Hesse aujourd’hui",
  } },
  { zeichen: "strich", wann: "00000101001", text: {
    de: "Früheres nassauisches Gebiet",
    en: "Former territory of Nassau",
    fr: "Ancien territoire de Nassau",
  } },
  { zeichen: "pfeil", wann: "00101110000", text: {
    de: "Wohin ein Erbe, ein Hof oder ein Ersatz ging",
    en: "Where an inheritance, a court or a compensation went",
    fr: "Où sont allés un héritage, une cour ou une compensation",
  } },
];
