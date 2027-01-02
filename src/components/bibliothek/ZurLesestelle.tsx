import { Link } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import type { Rueckweg } from "@/lib/lesestelle";

/** Führt von einer Karte, Tafel, Quelle oder Themenseite genau dorthin zurück, wo man gelesen hat. */
export const ZurLesestelle = ({ weg, className }: { weg: Rueckweg; className?: string }) => (
  <Link to={weg.to} state={weg.state} className={className}><ChevronLeft size={16} aria-hidden strokeWidth={1.7} />Zurück zur Lesestelle</Link>
);
