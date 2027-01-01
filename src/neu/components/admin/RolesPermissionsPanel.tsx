import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useBreit } from "@/neu/hooks/useBereiche";
import { useRechte } from "@/neu/components/rollen/rechte";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRollenkatalog } from "@/daten/mitglieder";
import { rollenSchluessel, setzeRollenrecht } from "@/daten/rollen";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

const RolesPermissionsPanel = () => {
  const queryClient = useQueryClient();
  const { startImpersonation } = useAuth();

  const [pendingToggles, setPendingToggles] = useState<Set<string>>(new Set());

  const toggleMutation = useMutation({
    // Der Rollenschluessel ist freier Text: Welche Rollen es gibt, entscheidet
    // der Verein.
    mutationFn: ({ role, permission, granted }: { role: string; permission: string; granted: boolean }) =>
      setzeRollenrecht(role, permission, granted),
    onMutate: ({ role, permission }) => {
      setPendingToggles((prev) => new Set(prev).add(`${role}:${permission}`));
    },
    onSettled: (_data, _err, { role, permission }) => {
      setPendingToggles((prev) => {
        const next = new Set(prev);
        next.delete(`${role}:${permission}`);
        return next;
      });
      queryClient.invalidateQueries({ queryKey: rollenSchluessel.rechte() });
    },
    onSuccess: () => {
      toast({ variant: "erfolg", title: "Berechtigung aktualisiert" });
    },
  });

  const [params, setParams] = useSearchParams();
  const breit = useBreit(760);
  const { bereiche, darf, laedt } = useRechte();
  const { data: rollen = [], isLoading } = useRollenkatalog();
  // Die Leitung darf alles und hat deshalb keine eigene Ansicht zum Testen.
  const testbar = rollen.filter((r) => !r.key.startsWith("officiatus"));
  const gewaehlt = rollen.find((r) => r.key === params.get("rolle"))?.key;
  const waehle = (key: string) => setParams((p) => { p.set("rolle", key); return p; }, { replace: true });

  const kopf = useRef<HTMLTableCellElement>(null);
  useEffect(() => { if (gewaehlt) kopf.current?.scrollIntoView({ inline: "center", block: "nearest" }); }, [gewaehlt, laedt, isLoading]);

  if (laedt || isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="animate-spin h-6 w-6 text-muted-foreground" />
      </div>
    );
  }

  const schalter = (rolle: { key: string; label: string }, recht: { key: string; label: string }) => (
    <Switch
      aria-label={`${recht.label} für ${rolle.label}`}
      checked={darf(rolle.key, recht.key)}
      disabled={pendingToggles.has(`${rolle.key}:${recht.key}`)}
      onCheckedChange={(granted) => toggleMutation.mutate({ role: rolle.key, permission: recht.key, granted })}
    />
  );
  const eine = rollen.find((r) => r.key === gewaehlt) ?? rollen[0];

  return (
    <div>
      <p className="erklaert">Jeder Schalter gilt sofort. Vergib Rechte sparsam: Wer Rechte vergeben darf, kann sie sich auch selbst geben.</p>

      {breit ? (
        <div className="rechtetafel" tabIndex={0} role="region" aria-label="Rechte je Rolle">
          <table>
            <thead>
              <tr>
                <th scope="col">Recht</th>
                {rollen.map((r) => <th key={r.key} ref={r.key === gewaehlt ? kopf : undefined} scope="col" className={r.key === gewaehlt ? "hier" : undefined}>{r.label}</th>)}
              </tr>
            </thead>
            {bereiche.map((b) => (
              <tbody key={b.name}>
                <tr className="bereich"><th colSpan={rollen.length + 1} scope="rowgroup"><span>{b.name}</span></th></tr>
                {b.rechte.map((recht) => (
                  <tr key={recht.key}>
                    <th scope="row">{recht.label}</th>
                    {rollen.map((r) => <td key={r.key} className={r.key === gewaehlt ? "hier" : undefined}>{schalter(r, recht)}</td>)}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      ) : eine && (
        <div className="rechte-einzeln">
          <div className="pillen" role="group" aria-label="Rolle">
            {rollen.map((r) => <button key={r.key} type="button" aria-pressed={r.key === eine.key} onClick={() => waehle(r.key)}>{r.label}</button>)}
          </div>
          {bereiche.map((b) => (
            <section key={b.name}>
              <h3>{b.name}</h3>
              {b.rechte.map((recht) => <label key={recht.key} className="schalterzeile"><span>{recht.label}</span>{schalter(eine, recht)}</label>)}
            </section>
          ))}
        </div>
      )}

      <div className="ansicht-testen">
        <h3>Mitgliederbereich mit den Augen einer Rolle ansehen</h3>
        <div className="pillen">
          {testbar.map((r) => <button key={r.key} type="button" onClick={() => startImpersonation(r.key)}>{r.label}</button>)}
        </div>
      </div>
    </div>
  );
};

export default RolesPermissionsPanel;
