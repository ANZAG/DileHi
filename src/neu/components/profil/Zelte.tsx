import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Feld } from "@/components/ui/feld";
import { Input } from "@/components/ui/input";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { Hilfe } from "@/components/Hilfe";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { ladeZelte, legeZeltAn, loescheZelt, mitgliedSchluessel } from "@/daten/mitglieder";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { Grundriss, zeltgroesse } from "@/neu/components/anmeldung/Grundriss";

const ARTEN = [
  { value: "speichenrad", label: "Speichenrad", shape: "circle" },
  { value: "doppelspeichenrad", label: "Doppelspeichenrad", shape: "rect" },
  { value: "kegelzelt", label: "Kegelzelt", shape: "circle" },
  { value: "a_tent", label: "A-Zelt", shape: "rect" },
];
const LEER = { name: "", art: "kegelzelt", diameter: "", length: "", width: "", seile: "" };
const zahl = (w: string) => Number(w.replace(",", ".")) || null;

/** Die eigenen Zelte als Grundrisse in einem Maßstab. Sie stehen bei Anmeldungen zur Auswahl. */
export default function Zelte() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [neu, setNeu] = useState<typeof LEER | null>(null);
  const [loeschen, setLoeschen] = useState<string | null>(null);
  const { data: zelte = [] } = useQuery({
    queryKey: mitgliedSchluessel.zelteVon(user?.id), enabled: !!user, queryFn: () => ladeZelte(user!.id),
  });
  const neuLaden = () => queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.zelte() });
  const melden = (err: unknown) => toast({ title: "Das hat nicht geklappt", description: fehlermeldung(err), variant: "destructive" });

  const form = ARTEN.find((a) => a.value === neu?.art)?.shape ?? "circle";
  const vorschau = neu && { shape: form, diameter: neu.diameter || 5, length: neu.length || 4, width: neu.width || 3 };
  const anlegen = async () => {
    if (!user || !neu?.name.trim()) return;
    try {
      await legeZeltAn({
        user_id: user.id, name: neu.name.trim(), tent_type: neu.art, shape: form,
        diameter: form === "circle" ? zahl(neu.diameter) : null,
        length: form === "rect" ? zahl(neu.length) : null,
        width: form === "rect" ? zahl(neu.width) : null,
        guy_rope: zahl(neu.seile) ?? 0,
      });
      setNeu(null);
      neuLaden();
    } catch (err) { melden(err); }
  };
  const entfernen = async (id: string) => {
    setLoeschen(null);
    try { await loescheZelt(id); neuLaden(); } catch (err) { melden(err); }
  };
  const feld = (k: keyof typeof LEER, label: string, platz = "") => (
    <div><Feld label={label}><Input inputMode={k === "name" ? "text" : "decimal"} value={neu![k]} placeholder={platz} onChange={(e) => setNeu({ ...neu!, [k]: e.target.value })} /></Feld></div>
  );
  const gefragt = zelte.find((z) => z.id === loeschen);

  return (
    <section data-tour="profil-zelte" className="profil-gruppe">
      <h3>Meine Zelte<Hilfe k="zeltmasse" /></h3>
      {zelte.length === 0 && !neu && <p>Trag dein Zelt einmal ein, dann steht es bei jeder Anmeldung zur Auswahl.</p>}
      <div className="zeltkacheln">
        {zelte.map((z) => (
          <div key={z.id} className="zeltkachel mein">
            <Grundriss zelt={z} />
            <b>{z.name || ARTEN.find((a) => a.value === z.tent_type)?.label}</b>
            <small>{zeltgroesse(z)}{z.guy_rope > 0 && <> <span className="halt">+ {String(z.guy_rope).replace(".", ",")} m Seile</span></>}</small>
            <button type="button" aria-label={`Zelt „${z.name}“ löschen`} aria-expanded={loeschen === z.id} onClick={() => setLoeschen(loeschen === z.id ? null : z.id)}><Trash2 size={17} /></button>
          </div>
        ))}
        {!neu && <button type="button" className="zeltkachel zelt-neu" onClick={() => setNeu(LEER)}><Plus size={26} aria-hidden /><b>Zelt eintragen</b></button>}
      </div>
      {/* Ein gelöschtes Zelt ist sofort weg; es gibt weder Papierkorb noch Zurück. */}
      {gefragt && <Rueckfrage frage={`Zelt „${gefragt.name}“ löschen?`} onBestaetigen={() => entfernen(gefragt.id)} onAbbrechen={() => setLoeschen(null)} />}
      {neu && (
        <form className="angabe-offen zeltform" onSubmit={(e) => { e.preventDefault(); anlegen(); }}>
          <div className="angabe-felder">
            {feld("name", "Name", "z. B. Mein Speichenrad")}
            <div>
              <p className="feldname">Art</p>
              <div className="pillen" role="group" aria-label="Art">
                {ARTEN.map((a) => <button key={a.value} type="button" aria-pressed={neu.art === a.value} onClick={() => setNeu({ ...neu, art: a.value })}>{a.label}</button>)}
              </div>
            </div>
            <div className="zeltform-masse">
              <Grundriss zelt={vorschau!} />
              <div>
                {form === "circle" ? feld("diameter", "Durchmesser in m", "5") : <>{feld("length", "Länge in m", "4")}{feld("width", "Breite in m", "3")}</>}
                {feld("seile", "Platz für die Seile in m", "0")}
              </div>
            </div>
          </div>
          <div className="angabe-taten">
            <Button type="submit" disabled={!neu.name.trim()}>Eintragen</Button>
            <Button type="button" variant="outline" onClick={() => setNeu(null)}>Abbrechen</Button>
          </div>
        </form>
      )}
    </section>
  );
}
