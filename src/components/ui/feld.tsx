import * as React from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger } from "@/components/ui/select";

/**
 * Eine Beschriftung und ihr Eingabefeld – miteinander verknüpft.
 *
 * Fehlen `htmlFor` und `id`, sieht man das nicht, aber ein Screenreader liest
 * das Feld ohne Namen vor, und ein Tipp auf die Beschriftung setzt den Cursor
 * nicht ins Feld. `Feld` vergibt eine Kennung und setzt sie an beide Seiten.
 *
 * Bei einer Auswahlliste bekommt die Schaltfläche (`SelectTrigger`) die
 * Kennung, denn sie ist es, die den Namen braucht. Hat das Feld schon eine
 * `id`, gilt die.
 */
export function Feld({
  label,
  labelClassName,
  hinweis,
  children,
}: {
  label: React.ReactNode;
  labelClassName?: string;
  /** Erklärt unter der Beschriftung, was hier hingehört. */
  hinweis?: React.ReactNode;
  children: React.ReactElement;
}) {
  const eigene = React.useId();
  const feld = React.Children.only(children) as React.ReactElement<{ id?: string; children?: React.ReactNode }>;
  const id = feld.props.id ?? eigene;
  return (
    <>
      <Label htmlFor={id} className={labelClassName}>{label}</Label>
      {hinweis && <p className="text-xs text-muted-foreground mb-1">{hinweis}</p>}
      {mitKennung(feld, id)}
    </>
  );
}

function mitKennung(feld: React.ReactElement<{ id?: string; children?: React.ReactNode }>, id: string): React.ReactElement {
  if (feld.type !== Select) return feld.props.id ? feld : React.cloneElement(feld, { id });
  return React.cloneElement(
    feld,
    undefined,
    React.Children.map(feld.props.children, (kind) =>
      React.isValidElement<{ id?: string }>(kind) && kind.type === SelectTrigger && !kind.props.id
        ? React.cloneElement(kind, { id })
        : kind
    )
  );
}
