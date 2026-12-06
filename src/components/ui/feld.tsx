import * as React from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger } from "@/components/ui/select";

/**
 * Eine Beschriftung und ihr Eingabefeld – miteinander verknüpft.
 *
 * Vorher standen an 112 Stellen ein `<Label>` und darunter ein Feld, ohne
 * `htmlFor` und `id`. Sichtbar ist das nicht, aber ein Screenreader liest das
 * Feld ohne Namen vor, und ein Tipp auf die Beschriftung setzt den Cursor
 * nicht ins Feld. `Feld` vergibt eine Kennung und setzt sie an beide Seiten.
 * Es entstehen dieselben Elemente wie vorher; das Aussehen bleibt.
 *
 * Bei einer Auswahlliste bekommt die Schaltfläche (`SelectTrigger`) die
 * Kennung, denn sie ist es, die den Namen braucht. Hat das Feld schon eine
 * `id`, gilt die.
 */
export function Feld({
  label,
  labelClassName,
  children,
}: {
  label: React.ReactNode;
  labelClassName?: string;
  children: React.ReactElement;
}) {
  const eigene = React.useId();
  const feld = React.Children.only(children) as React.ReactElement<{ id?: string; children?: React.ReactNode }>;
  const id = feld.props.id ?? eigene;
  return (
    <>
      <Label htmlFor={id} className={labelClassName}>{label}</Label>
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
