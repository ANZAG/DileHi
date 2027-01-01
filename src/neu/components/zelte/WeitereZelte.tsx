import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Feld } from "@/components/ui/feld";
import { Input } from "@/components/ui/input";
import { Abschnitt } from "@/neu/components/anmeldung/Dashboard";
import { Grundriss, zeltgroesse } from "@/neu/components/anmeldung/Grundriss";
import type { EigenesZelt } from "@/components/evaluation/lagerzelte";
import { ZELTARTEN } from "@/components/evaluation/freierPlan";

/**
 * Zelte, die nur in diesem Plan stehen: von Hand eingetragen, etwa für eine
 * befreundete Gruppe, die sich selbst anmeldet.
 */
export default function WeitereZelte({ titel, hinweis, neu = "Zelt dazustellen", abgang = "Herausnehmen", zelte, onEintragen, onHerausnehmen }: {
  titel: string;
  hinweis?: string;
  /** Beschriftung der Kachel für ein neues Zelt. */
  neu?: string;
  abgang?: string;
  zelte: EigenesZelt[];
  onEintragen: (zelt: EigenesZelt) => void;
  onHerausnehmen: (id: string) => void;
}) {
  const [offen, setOffen] = useState<Partial<EigenesZelt> | null>(null);
  const speichere = (zelt: EigenesZelt) => {
    onEintragen(zelt);
    setOffen(null);
  };
  return (
    <Abschnitt titel={titel}>
      {hinweis && <p className="dash-hinweis zeltpflege">{hinweis}</p>}
      <div className="zeltkacheln">
        {zelte.map((z) => (
          <div key={z.id} className="zeltkachel an">
            <button type="button" aria-label={`${z.name} ändern`} onClick={() => setOffen(z)}>
              <Grundriss zelt={z} />
              <span><b>{z.name}</b><small>{zeltgroesse(z)}</small></span>
              <i aria-hidden><Pencil size={15} /></i>
            </button>
          </div>
        ))}
        <button type="button" className="zeltkachel neues-zelt" onClick={() => setOffen({})}><Plus size={26} aria-hidden /><b>{neu}</b></button>
      </div>
      {offen && (
        <Fenster
          zelt={offen} nummer={zelte.length + 1} onSpeichern={speichere} onClose={() => setOffen(null)}
          neu={neu} abgang={abgang} onWeg={() => { onHerausnehmen(offen.id!); setOffen(null); }}
        />
      )}
    </Abschnitt>
  );
}

const alsText = (n?: number | string | null) => (n ? String(n).replace(".", ",") : "");
const alsZahl = (t: string) => Number(t.replace(",", ".")) || 0;

function Fenster({ zelt, nummer, neu, abgang, onSpeichern, onWeg, onClose }: {
  zelt: Partial<EigenesZelt>; nummer: number; neu: string; abgang: string;
  onSpeichern: (z: EigenesZelt) => void; onWeg: () => void; onClose: () => void;
}) {
  const [w, setW] = useState({
    name: zelt.name ?? "", art: zelt.art ?? (zelt.shape ? (zelt.shape === "circle" ? "rund" : "eckig") : ZELTARTEN[0].value),
    laenge: alsText(zelt.diameter ?? zelt.length), breite: alsText(zelt.width), seile: alsText(zelt.guyRope ?? ZELTARTEN[0].guyRope),
  });
  const art = ZELTARTEN.find((a) => a.value === w.art) ?? ZELTARTEN[0];
  const rund = art.shape === "circle";
  const vollstaendig = alsZahl(w.laenge) > 0 && (rund || alsZahl(w.breite) > 0);
  const masse = rund ? { diameter: alsZahl(w.laenge) } : { length: alsZahl(w.laenge), width: alsZahl(w.breite) };
  const zahlfeld = (k: "laenge" | "breite" | "seile", label: string, platz: string) => (
    <div><Feld label={label}><Input inputMode="decimal" value={w[k]} placeholder={platz} onChange={(e) => /^\d{0,2}([.,]\d{0,2})?$/.test(e.target.value) && setW({ ...w, [k]: e.target.value })} /></Feld></div>
  );
  return (
    <Dialog open onOpenChange={(auf) => !auf && onClose()}>
      <DialogContent className="punktwahl zeltfenster">
        <DialogHeader>
          <DialogTitle>{zelt.id ? zelt.name : neu}</DialogTitle>
          <DialogDescription className="sr-only">Name, Art und Maße des Zeltes</DialogDescription>
        </DialogHeader>
        <form className="angabe-offen zeltform" onSubmit={(e) => {
          e.preventDefault();
          onSpeichern({
            id: zelt.id ?? crypto.randomUUID(), name: w.name.trim() || `Zelt ${nummer}`, art: art.value, shape: art.shape, guyRope: alsZahl(w.seile), ...masse,
          });
        }}>
          <div className="angabe-felder">
            <div><Feld label="Name"><Input value={w.name} placeholder="z. B. Gastgruppe" onChange={(e) => setW({ ...w, name: e.target.value })} /></Feld></div>
            <div>
              <p className="feldname">Art</p>
              <div className="pillen" role="group" aria-label="Art">{ZELTARTEN.map((a) => <button key={a.value} type="button" aria-pressed={art.value === a.value} onClick={() => setW({ ...w, art: a.value, seile: alsText(a.guyRope) })}>{a.label}</button>)}</div>
            </div>
            <div className="zeltform-masse">
              <Grundriss zelt={{ shape: art.shape, diameter: w.laenge || 5, length: w.laenge || 5, width: w.breite || 3 }} hoechstens={Math.max(8, alsZahl(w.laenge), alsZahl(w.breite))} />
              <div>
                {rund ? zahlfeld("laenge", "Durchmesser in m", "5") : <div className="masspaar">{zahlfeld("laenge", "Länge in m", "5")}{zahlfeld("breite", "Breite in m", "3")}</div>}
                {zahlfeld("seile", "Platz für die Seile je Seite in m", "0")}
              </div>
            </div>
          </div>
          <div className="angabe-taten">
            <Button type="submit" disabled={!vollstaendig}>{zelt.id ? "Speichern" : "Eintragen"}</Button>
            {zelt.id && <button type="button" className="textknopf" onClick={onWeg}>{abgang}</button>}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
