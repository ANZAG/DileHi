import type { Aufbauplatz, Vereinszelt } from "@/daten/vereinszelte";
import type { GespeicherterPlatz, Standardplatz } from "./lagerflaeche";
import { planId, vereinszelt } from "./lagerzelte";

/** Wo die Zelte des Vereins üblicherweise stehen; Ausgemustertes zählt nicht mehr dazu. */
export const standardaufbau = (zelte: Vereinszelt[]): Standardplatz[] =>
  zelte.flatMap((z) => {
    const imPlan = z.retired || !z.place ? null : vereinszelt(z);
    return imPlan ? [{ zelt: imPlan, platz: { cx: z.place!.cx, cy: z.place!.cy, winkel: z.place!.angle } }] : [];
  });

/** Umgekehrt: die Standorte eines Plans als Standardaufbau, nach Kennung des Vereinszelts. */
export const alsStandardaufbau = (zelte: Vereinszelt[], standorte: Record<string, GespeicherterPlatz>): Record<string, Aufbauplatz> =>
  Object.fromEntries(zelte.flatMap((z) => {
    const { cx, cy, angle = 0 } = standorte[planId(z.id)] ?? {};
    return cx === undefined || cy === undefined ? [] : [[z.id, { cx, cy, angle }]];
  }));
