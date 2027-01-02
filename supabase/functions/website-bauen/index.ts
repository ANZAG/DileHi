import { angemeldet, hatEinesDerRechte } from "../_shared/authz.ts";
import { stosseAn } from "../_shared/githubAction.ts";
import { Abweisung, bediene, json } from "../_shared/http.ts";

/**
 * Baut die Website nach dem Umschalten der Fassung sofort neu. Besucher sehen
 * die Umstellung auch ohne; Suchmaschinen lesen aber das fertige HTML, und das
 * entstünde sonst erst in der Nacht.
 *
 * POST ohne Inhalt → { angestossen: boolean, grund? }. Mit dem Recht, Seiten aufzubauen.
 */
bediene("website-bauen", async (req) => {
  if (req.method !== "POST") throw new Abweisung("Nur POST.", 405);
  const { user, admin } = await angemeldet(req);
  if (!(await hatEinesDerRechte(admin, user.id, ["site.layout_edit"]))) throw new Abweisung("Keine Berechtigung, Seiten aufzubauen");
  return json(await stosseAn("deploy.yml"));
});
