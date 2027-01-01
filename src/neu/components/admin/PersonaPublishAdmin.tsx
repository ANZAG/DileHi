import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { ladeSeiten } from "@/daten/seiten";
import { websiteSchluessel } from "@/daten/website";
import { darstellungSchluessel, ladeSteckbriefeZurFreigabe, setzeSteckbriefOeffentlich } from "@/daten/darstellungen";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { entferneDateien, kopiereInGalerie } from "@/daten/ablage";

type Steckbrief = Awaited<ReturnType<typeof ladeSteckbriefeZurFreigabe>>[number] & { owner: string; images?: string[]; public_images?: string[] };

/** Ob irgendwo im Inhalt einer Seite der Baustein „Darstellungen“ sitzt. */
const enthaeltDarstellungen = (x: unknown): boolean =>
  !!x && typeof x === "object" && ((x as { type?: string }).type === "Darstellungen" || Object.values(x).some(enthaeltDarstellungen));

/**
 * Freigabe von Darstellungen für die Website, je Steckbrief. Öffentlich
 * erscheinen Zeit, Darstellung, Kenntnisse und Bilder, nie der Name; hier
 * stehen die Namen, damit klar ist, wen man vorher fragt.
 */
export default function PersonaPublishAdmin() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [suche, setSuche] = useState("");
  const { data: alle = [], isLoading } = useQuery({ queryKey: darstellungSchluessel.freigabe(), queryFn: ladeSteckbriefeZurFreigabe });
  const { data: seiten = [] } = useQuery({
    queryKey: websiteSchluessel.seiten(),
    queryFn: ladeSeiten,
    select: (alle) => alle.filter(enthaeltDarstellungen),
  });

  const schalte = useMutation({
    // Bilder liegen im geschützten Speicher; Gäste sehen nur die Kopie in der Galerie.
    mutationFn: async ({ p, an }: { p: Steckbrief; an: boolean }) => {
      const oeffentlich: string[] = [];
      if (an) for (const pfad of p.images ?? []) {
        const ziel = `personas/${p.id}/${pfad.split("/").pop()}`;
        await kopiereInGalerie(pfad, ziel);
        oeffentlich.push(ziel);
      } else await entferneDateien("gallery", p.public_images ?? []);
      await setzeSteckbriefOeffentlich(p.id, an, oeffentlich);
    },
    onSettled: () => Promise.all([darstellungSchluessel.freigabe(), darstellungSchluessel.oeffentlich()].map((queryKey) => qc.invalidateQueries({ queryKey }))),
    onSuccess: (_, { p, an }) => toast({ variant: "erfolg", title: an ? `„${p.portrayal}“ steht auf der Website` : `„${p.portrayal}“ ist wieder intern` }),
    meta: { fehler: "Freigabe fehlgeschlagen" },
  });

  if (isLoading) return null;
  const wort = suche.trim().toLowerCase();
  const liste = (alle as Steckbrief[]).filter((p) => !wort || [p.owner, p.period, p.portrayal, p.expertise].join(" ").toLowerCase().includes(wort));
  const frei = (alle as Steckbrief[]).filter((p) => p.is_public).length;

  return (
    <div className="steckbriefe">
      <div className="wo-es-steht">
        <div>
          <h3>Was passiert hier?</h3>
          <p>Mitglieder beschreiben im Profil, wen sie darstellen. Was du hier freigibst, zeigen wir Veranstaltern als „Unsere Darstellungen“: Zeit, Darstellung, Kenntnisse und Bilder, <b>ohne Namen</b>. Auf Bildern sind Mitglieder oft zu erkennen, frag deshalb vorher.</p>
        </div>
        <div>
          <h3>Wo steht es?</h3>
          {seiten.length > 0
            ? seiten.map((s) => <p key={s.id}><Link to={`/${s.slug}`}>{s.title}<ExternalLink size={16} aria-hidden /></Link></p>)
            : <p>Noch auf keiner Seite. Öffne unter <Link className="im-satz" to="/intern/verwaltung?reiter=sitepages">Seiten</Link> die passende Seite und zieh den Baustein „Darstellungen“ hinein. Danach steht hier, wo er liegt.</p>}
        </div>
      </div>
      <div className="kopf-reihe">
        <h3>{frei} von {alle.length} freigegeben</h3>
        {alle.length > 8 && <input type="search" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Person, Zeit oder Kenntnis" aria-label="Darstellungen durchsuchen" />}
      </div>
      {liste.length === 0 && <p className="erklaert">{alle.length ? "Dazu gibt es keine Darstellung." : "Es hat noch niemand eine Darstellung im Profil hinterlegt."}</p>}
      <ul>
        {liste.map((p) => (
          <li key={p.id}>
            <label>
              <span><b>{p.portrayal || "Ohne Bezeichnung"}</b><small>{[p.owner, p.period, p.images?.length ? `${p.images.length} ${p.images.length === 1 ? "Bild" : "Bilder"}` : ""].filter(Boolean).join(", ")}</small>{p.expertise && <small>{p.expertise}</small>}</span>
              <i>{p.is_public ? "Auf der Website" : "Intern"}</i>
              <Switch checked={!!p.is_public} disabled={schalte.isPending} onCheckedChange={(an) => schalte.mutate({ p, an })} aria-label={`„${p.portrayal || "Ohne Bezeichnung"}“ auf der Website zeigen`} />
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
