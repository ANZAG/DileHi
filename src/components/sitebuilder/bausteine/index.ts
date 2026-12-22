/*
 * Die Bausteine, aus denen eine Seite besteht, nach Art getrennt;
 * Gemeinsames steht in gemeinsam.tsx.
 *
 * Bewusst eigene Komponenten statt allgemeiner Layoutkästen: So lässt sich
 * nichts bauen, was nicht zur Seite passt. Jeder Baustein rendert im Editor
 * genau dasselbe wie öffentlich, weil getrennte Vorschau-Fassungen
 * auseinanderlaufen.
 */

export * from "./kopf";
export * from "./text";
export * from "./bilder";
export * from "./karte";
export * from "./personenUndKarten";
export * from "./struktur";
export * from "./anbindungen";
export * from "./auftritte";
