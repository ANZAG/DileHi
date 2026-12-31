// Probe aufs Exempel: Geht der Weg, der ohne Microsofts offene Adressen bleibt?

import { fahrscheinAdresse } from "./fahrschein.ts";
import {
  graph, graphReason, hatZertifikat, INBOX, stueckHochladen, type DriveItem, type SharePointTarget, graphJson, ohneTempauth,
} from "./sharepoint.ts";

/** Ergebnis einer Probe; `fehler` sagt, woran es liegt. */
export interface Probe {
  ok: boolean;
  fehler?: string;
}

/**
 * Lädt eine kleine Datei über eine Hochladesitzung hoch, deren Adresse die
 * eingebaute Anmeldung genommen ist, und löscht sie wieder. So, wie es ist,
 * wenn Microsoft keine offenen Adressen mehr herausgibt.
 */
export async function hochladenPruefen(target: SharePointTarget): Promise<Probe> {
  if (!hatZertifikat()) return { ok: false, fehler: "Das Zertifikat für SharePoint ist noch nicht hinterlegt." };
  try {
    const weg = [INBOX, `probe-${crypto.randomUUID()}.txt`].map(encodeURIComponent).join("/");
    const { uploadUrl } = await graphJson<{ uploadUrl: string }>(`/drives/${target.driveId}/root:/${weg}:/createUploadSession`, {
      method: "POST", body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "replace" } }),
    });
    const bytes = new TextEncoder().encode("Probe der Dateiablage, darf weg.");
    const antwort = await stueckHochladen(ohneTempauth(uploadUrl), `bytes 0-${bytes.length - 1}/${bytes.length}`, bytes);
    if (!antwort.ok) return { ok: false, fehler: `SharePoint: ${await graphReason(antwort)}` };
    const { id } = await antwort.json() as DriveItem;
    await graph(`/drives/${target.driveId}/items/${encodeURIComponent(id)}`, { method: "DELETE" });
    return { ok: true };
  } catch (fehler) {
    return { ok: false, fehler: fehler instanceof Error ? fehler.message : String(fehler) };
  }
}

/** Adressen der Funktion `datei` zu einem Bild und einer Quelle, zum Nachprüfen von aussen. */
export async function probeAdressen(bild: { drive: string; item: string }, quelle: { drive: string; item: string }) {
  return {
    vorschau: await fahrscheinAdresse({ art: "lesen", ...bild, vorschau: true }),
    bild: await fahrscheinAdresse({ art: "lesen", ...bild }),
    quelle: await fahrscheinAdresse({ art: "lesen", ...quelle }),
  };
}

/** Was die App auf einer Website darf, weil diese eigens für sie freigegeben ist. */
export interface Freigabe {
  website: string;
  /** Etwa `write`; leer, wenn die Website nicht freigegeben ist. */
  rollen: string[];
  /** Warum es sich nicht sagen lässt. */
  fehler?: string;
}

/**
 * Liest die Freigabe einer Website für die App. Microsoft zeigt sie nur einer
 * App mit Vollzugriff auf alle Websites; mit „Sites.Selected“ allein kommt eine
 * Ablehnung, obwohl die Freigabe besteht.
 */
export async function freigabeLesen({ siteId, siteName }: SharePointTarget): Promise<Freigabe> {
  type Eintrag = { id: string; roles?: string[]; grantedToIdentitiesV2?: Traeger[]; grantedToIdentities?: Traeger[] };
  type Traeger = { application?: { id?: string } };
  const app = Deno.env.get("SHAREPOINT_CLIENT_ID")?.toLowerCase();
  try {
    const { value } = await graphJson<{ value: Eintrag[] }>(`/sites/${siteId}/permissions`);
    const eigene = value.filter((e) =>
      [...(e.grantedToIdentitiesV2 ?? []), ...(e.grantedToIdentities ?? [])].some((t) => t.application?.id?.toLowerCase() === app));
    // Die Liste nennt die Rollen nicht, erst der einzelne Eintrag.
    const einzeln = await Promise.all(eigene.map((e) =>
      graphJson<Eintrag>(`/sites/${siteId}/permissions/${encodeURIComponent(e.id)}`)));
    return { website: siteName, rollen: [...new Set(einzeln.flatMap((e) => e.roles ?? []))] };
  } catch (fehler) {
    return { website: siteName, rollen: [], fehler: fehler instanceof Error ? fehler.message : String(fehler) };
  }
}
