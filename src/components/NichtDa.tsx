import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

/** Steht da, wo es zur Adresse nichts (mehr) gibt oder nichts gezeigt werden darf. */
export const NichtDa = ({ text, zurueck, ziel }: {
  text: string;
  zurueck: string;
  /** Beschriftung des Knopfes dorthin. */
  ziel: string;
}) => (
  <div className="container py-16 text-center max-w-lg px-4">
    <p className="text-muted-foreground">{text}</p>
    <Button variant="outline" className="mt-4" asChild>
      <Link to={zurueck}>{ziel}</Link>
    </Button>
  </div>
);
