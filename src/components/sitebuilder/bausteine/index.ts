/**
 * Die Bausteine, aus denen eine Seite besteht.
 *
 * Bewusst *unsere* Komponenten und keine allgemeinen Layoutkästen: Ein
 * Baustein „Galerie" weiss, wie eine Galerie bei uns aussieht, inklusive
 * Lightbox. Damit kann man beim Zusammenstellen einer Seite nichts bauen, was
 * nicht zur Seite passt.
 *
 * Jeder Baustein rendert im Editor genau dasselbe wie später öffentlich.
 * Getrennte Vorschau-Fassungen laufen erfahrungsgemäss auseinander.
 *
 * Bis Dezember 2026 stand alles in einer Datei mit 2100 Zeilen; jetzt nach
 * Art getrennt, Gemeinsames in gemeinsam.tsx. Von aussen ändert sich nichts:
 * Wer "./bausteine" importiert, bekommt dieselben Bausteine wie vorher.
 */

export * from "./kopf";
export * from "./text";
export * from "./bilder";
export * from "./personenUndKarten";
export * from "./struktur";
export * from "./anbindungen";
