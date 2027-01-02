import type { ComponentType } from "react";
import { lazyPage } from "@/lib/nachladen";
import type { NeuerName } from "../namen";
import {
  Abschnitt, Anfrage, Ausruestung, Bilderpaar, Darstellungsliste, Kapitel, MitmachWeg, Stichworte, Textkarte, Thema, Vorfuehrungen,
} from "./kapitel";
import { Begruendung, Bilderstreifen, Fragen, Kopfbild, NaechsteSeite, Nachweise } from "./seite";
import { DreiZeiten, Klammer, Unterwegs, Vorstellung, Wappenstart, ZweiWege } from "./start";

// Die Karte bringt ihre Umrisse mit (gut 200 KB) und steht nur auf einer Seite.
const Zeitreise = lazyPage(() => import("../zeitreise/Zeitreise"));

const BAUSTEINE: Record<NeuerName, unknown> = {
  Wappenstart, Vorstellung, DreiZeiten, Klammer, Unterwegs, ZweiWege,
  Kopfbild, Kapitel, Abschnitt, Textkarte, Thema, Bilderpaar, Vorfuehrungen, Stichworte,
  Ausruestung, Darstellungsliste, MitmachWeg, Anfrage,
  Begruendung, Bilderstreifen, Fragen, Nachweise, NaechsteSeite, Zeitreise,
};

/** Die Bausteine der neuen Website, nach ihrem Namen in der gespeicherten Seite. */
export const NEUE_BAUSTEINE = BAUSTEINE as Record<string, ComponentType<Record<string, unknown>>>;
