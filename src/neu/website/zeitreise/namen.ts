import type { Sprache } from "@/lib/sprachen.mjs";

/** Ortsnamen auf der Karte, die in der Sprache anders heißen als auf Deutsch. */
export const KARTENNAMEN: Record<Sprache, Record<string, string>> = {
  de: {},
  en: {
    "Burg Nassau": "Nassau Castle",
    "Hessen heute": "Hesse today",
    "Ottonische Linie": "Ottonian line",
    "Nassau-Oranien": "Orange-Nassau",
    "Walramische Linie": "Walramian line",
    "Den Haag": "The Hague",
    Niederlande: "Netherlands",
    Hessen: "Hesse",
    "Rheinland-Pfalz": "Rhineland-Palatinate",
    "Heiliges Römisches Reich": "Holy Roman Empire",
    "Deutscher Bund": "German Confederation",
    "Deutsches Reich": "German Empire",
  },
  fr: {
    "Burg Nassau": "Château de Nassau",
    Koblenz: "Coblence",
    Frankfurt: "Francfort",
    Kassel: "Cassel",
    "Hessen heute": "Hesse aujourd’hui",
    Saarbrücken: "Sarrebruck",
    "Ottonische Linie": "Ligne ottonienne",
    "Nassau-Oranien": "Orange-Nassau",
    "Walramische Linie": "Ligne walramienne",
    "Den Haag": "La Haye",
    Niederlande: "Pays-Bas",
    Hessen: "Hesse",
    "Rheinland-Pfalz": "Rhénanie-Palatinat",
    "Heiliges Römisches Reich": "Saint-Empire romain germanique",
    "Deutscher Bund": "Confédération germanique",
    "Deutsches Reich": "Empire allemand",
  },
};
