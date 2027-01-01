import { Fragment, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Folder, FolderOpen, Plus } from "lucide-react";
import { ladeOrdner, legeOrdnerAn, quellenSchluessel } from "@/daten/quellen";
import { useAuth } from "@/hooks/useAuth";
import { useKategorien } from "@/hooks/useKategorien";

type Ordner = Awaited<ReturnType<typeof ladeOrdner>>[number];

/** Ordner in der Reihenfolge des Baums, jeder mit seiner Tiefe. */
function alsBaum(liste: Ordner[], ueber: string | null = null, tiefe = 0): { ordner: Ordner; tiefe: number }[] {
  return liste.filter((o) => o.parent_id === ueber).flatMap((ordner) => [{ ordner, tiefe }, ...alsBaum(liste, ordner.id, tiefe + 1)]);
}

/**
 * Wohin in der Quellensammlung: erst die Zeit, dann ein Ordner oder
 * Unterordner. Ein fehlender Ordner lässt sich gleich hier anlegen, und zwar
 * in dem, der gerade gewählt ist.
 */
export default function OrdnerWahl({ epoch, ordner, onWahl }: {
  epoch: string;
  /** Kennung des Ordners; `null` heißt: ohne Ordner. */
  ordner: string | null;
  onWahl: (epoch: string, ordner: string | null) => void;
}) {
  const kategorien = useKategorien();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [neu, setNeu] = useState<string | null>(null);
  const { data: liste = [] } = useQuery({ queryKey: quellenSchluessel.ordnerIn(epoch), queryFn: () => ladeOrdner(epoch), enabled: !!epoch });

  const anlegen = useMutation({
    mutationFn: async (name: string) => {
      const id = crypto.randomUUID();
      await legeOrdnerAn({ id, epoch, name, parent_id: ordner, created_by: user!.id });
      return id;
    },
    onSuccess: async (id) => {
      await qc.invalidateQueries({ queryKey: quellenSchluessel.ordner() });
      setNeu(null);
      onWahl(epoch, id);
    },
    meta: { fehler: "Ordner nicht angelegt" },
  });

  /** Steht gleich unter dem gewählten Ordner, eingerückt wie das, was darin entsteht. */
  const neuerOrdner = (tiefe: number) => neu === null ? (
    <button key="neu" type="button" className="neuerordner" style={{ paddingLeft: 14 + tiefe * 28 }} onClick={() => setNeu("")}><Plus aria-hidden /><span>{ordner ? "Neuer Unterordner" : "Neuer Ordner"}</span></button>
  ) : (
    <div key="neu" className="ordnername" style={{ paddingLeft: 14 + tiefe * 28 }}>
      <input autoFocus aria-label="Name des neuen Ordners" placeholder="Name" value={neu} onChange={(e) => setNeu(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); if (neu.trim()) anlegen.mutate(neu.trim()); }
          // Sonst schlösse Escape das ganze Fenster.
          if (e.key === "Escape") { e.stopPropagation(); setNeu(null); }
        }} />
      <button type="button" className="knopf" disabled={!neu.trim() || anlegen.isPending} onClick={() => anlegen.mutate(neu.trim())}>Anlegen</button>
    </div>
  );

  const zeile = (id: string | null, name: string, tiefe: number) => {
    const an = ordner === id;
    const Zeichen = an ? FolderOpen : Folder;
    return (
      <Fragment key={id ?? "ohne"}>
        <button type="button" role="radio" aria-checked={an} style={{ paddingLeft: 14 + tiefe * 28 }} onClick={() => { setNeu(null); onWahl(epoch, id); }}>
          {id && <Zeichen aria-hidden strokeWidth={1.7} />}<span>{name}</span>{an && <Check aria-hidden className="haken" />}
        </button>
        {an && neuerOrdner(id ? tiefe + 1 : 0)}
      </Fragment>
    );
  };

  return (
    <div className="ordnerwahl">
      <div className="antwortart" role="group" aria-label="Zeit">
        {kategorien.map((k) => <button key={k.value} type="button" aria-pressed={k.value === epoch} onClick={() => { setNeu(null); onWahl(k.value, null); }}>{k.label}</button>)}
      </div>
      <div className="baum" role="radiogroup" aria-label="Ordner">
        {zeile(null, "Ohne Ordner", 0)}
        {alsBaum(liste).map(({ ordner: o, tiefe }) => zeile(o.id, o.name, tiefe))}
      </div>
    </div>
  );
}
