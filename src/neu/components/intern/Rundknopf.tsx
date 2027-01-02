import { forwardRef, type ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";

interface RundknopfProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Erscheint beim Zeigen neben dem Knopf. */
  name: string;
  icon: LucideIcon;
}

/**
 * Der runde Knopf mit Symbol im Seitenkopf. Reicht alles Übrige durch und
 * eignet sich damit auch als Auslöser eines Fensters oder Menüs.
 */
export const Rundknopf = forwardRef<HTMLButtonElement, RundknopfProps>(
  ({ name, icon: Bild, className = "", ...rest }, ref) => (
    <button ref={ref} type="button" aria-label={name} {...rest} className={`rund ${className}`.trim()} data-name={name}>
      <Bild aria-hidden strokeWidth={1.7} />
    </button>
  ),
);
Rundknopf.displayName = "Rundknopf";
