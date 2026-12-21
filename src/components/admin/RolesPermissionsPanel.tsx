import { Fragment, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRollenkatalog } from "@/daten/mitglieder";
import { ladeRechtekatalog, ladeRollenrechte, rollenSchluessel, setzeRollenrecht } from "@/daten/rollen";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { Loader2, Eye } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

const RolesPermissionsPanel = () => {
  const queryClient = useQueryClient();
  const { startImpersonation } = useAuth();

  const [pendingToggles, setPendingToggles] = useState<Set<string>>(new Set());

  const { data: rolePermissions = [], isLoading: rpLoading } = useQuery({
    queryKey: rollenSchluessel.rechte(),
    queryFn: ladeRollenrechte,
  });

  const { data: roleCatalog = [], isLoading: rcLoading } = useRollenkatalog();

  const { data: permCatalog = [], isLoading: pcLoading } = useQuery({
    queryKey: rollenSchluessel.rechtekatalog(),
    queryFn: ladeRechtekatalog,
  });

  const isLoading = rpLoading || rcLoading || pcLoading;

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
    onError: (err) => {
      toast({ title: "Fehler", description: (err as Error).message, variant: "destructive" });
    },
    onSuccess: () => {
      toast({ variant: "erfolg", title: "Berechtigung aktualisiert" });
    },
  });

  const isGranted = (role: string, permission: string) =>
    rolePermissions.some((rp) => rp.role === role && rp.permission === permission && rp.granted);

  const categories = [...new Set(permCatalog.map((p) => p.category))];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="animate-spin h-6 w-6 text-muted-foreground" />
      </div>
    );
  }

  return (
    <div>
      <h2 className="font-serif text-lg font-semibold mb-1">Berechtigungen</h2>
      <p className="text-sm text-muted-foreground max-w-prose mb-6">
        Ein Häkchen heißt: Alle mit dieser Rolle dürfen das ab sofort. Gib Rechte sparsam – wer Rechte vergeben darf, kann sie sich auch selbst geben.
      </p>

      <div className="mb-6 p-4 rounded-lg border bg-muted/30">
        <p className="text-sm font-semibold mb-2 flex items-center gap-2">
          <Eye size={16} /> Ansicht testen als:
        </p>
        <div className="flex flex-wrap gap-2">
          {roleCatalog.filter((role) => role.key !== "officiatus_1" && role.key !== "officiatus_2").map((role) => (
            <Button
              key={role.key}
              variant="outline"
              size="sm"
              onClick={() => startImpersonation(role.key)}
            >
              {role.label}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          So prüfst du, was ein Mitglied mit dieser Rolle sieht. Über den Hinweis oben auf der Seite kommst du zurück.
        </p>
      </div>

      <div className="border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th scope="col" className="text-left p-3 font-semibold min-w-[220px]">Berechtigung</th>
              {roleCatalog.map((role) => (
                <th key={role.key} scope="col" className="p-3 text-center font-semibold min-w-[100px]">
                  {role.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {categories.map((cat) => (
              <Fragment key={cat}>
                <tr>
                  <td colSpan={roleCatalog.length + 1} className="px-3 pt-4 pb-1">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{cat}</span>
                  </td>
                </tr>
                {permCatalog.filter((p) => p.category === cat).map((perm) => (
                  <tr key={perm.key} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                    <th scope="row" className="p-3 text-foreground text-left font-normal">{perm.label}</th>
                    {roleCatalog.map((role) => {
                      const toggleKey = `${role.key}:${perm.key}`;
                      const isPending = pendingToggles.has(toggleKey);
                      const granted = isGranted(role.key, perm.key);
                      return (
                        <td key={role.key} className="p-3 text-center">
                          {/* Ohne Namen hiesse in dieser Tafel jeder der
                              Hunderte Schalter gleich. */}
                          <Switch
                            aria-label={`${perm.label} für ${role.label}`}
                            checked={granted}
                            disabled={isPending}
                            onCheckedChange={(checked) =>
                              toggleMutation.mutate({ role: role.key, permission: perm.key, granted: checked })
                            }
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground mt-4">
        Jedes Häkchen gilt sofort, ein Speichern gibt es hier nicht.
      </p>
    </div>
  );
};

export default RolesPermissionsPanel;
