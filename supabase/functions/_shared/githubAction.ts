/*
 * Startet GitHub-Actions dieses Repositorys. Braucht die Geheimnisse
 * GITHUB_ACTIONS_TOKEN (fein abgestufter Schlüssel, nur dieses Repository,
 * Recht „Actions: Read and write“) und GITHUB_REPO („Besitzer/Name“).
 */

export interface Anstoss {
  angestossen: boolean;
  /** Warum kein neuer Lauf begonnen hat. */
  grund?: string;
}

/**
 * Stösst einen Ablauf auf `main` an. Wirft nicht, wenn GitHub ablehnt: Jeder
 * Ablauf hier hat einen Zeitplan, der die Arbeit später nachholt.
 *
 * @param workflow Dateiname des Ablaufs, z. B. „deploy.yml“.
 */
export async function stosseAn(workflow: string, inputs?: Record<string, string>): Promise<Anstoss> {
  const token = Deno.env.get("GITHUB_ACTIONS_TOKEN");
  const repo = Deno.env.get("GITHUB_REPO");
  if (!token || !repo) return { angestossen: false, grund: "nicht eingerichtet" };

  const github = (pfad: string, init: RequestInit = {}) =>
    fetch(`https://api.github.com/repos/${repo}/actions/workflows/${workflow}${pfad}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "DING-Vereinsprogramm" },
      signal: AbortSignal.timeout(8000),
    });

  // Wartet schon ein Lauf auf seinen Start, nimmt er den neuen Auftrag mit.
  // Ein laufender nicht: Er hat seine Aufträge schon gelesen.
  const wartend = await github("/runs?status=queued&per_page=1");
  if (wartend.ok && ((await wartend.json()).total_count ?? 0) > 0) return { angestossen: false, grund: "wartet schon" };

  const r = await github("/dispatches", { method: "POST", body: JSON.stringify({ ref: "main", ...(inputs && { inputs }) }) });
  if (!r.ok) {
    console.error(`GitHub ${r.status}: ${await r.text()}`);
    return { angestossen: false, grund: `GitHub ${r.status}` };
  }
  return { angestossen: true };
}
