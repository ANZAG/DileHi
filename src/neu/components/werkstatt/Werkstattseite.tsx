import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import ModuleRoute from "@/components/ModuleRoute";
import ProtectedRoute from "@/components/ProtectedRoute";
import { NEUE_ANSICHT } from "@/lib/neueAnsicht";

/** Der Weg zu einer Seite der Bücherwerkstatt: nur für Mitglieder. In der bisherigen Ansicht gibt es sie nicht. */
export function Werkstattseite({ children }: { children: ReactNode }) {
  if (!NEUE_ANSICHT) return <Navigate to="/intern/bibliothek" replace />;
  return <ModuleRoute k="library"><ProtectedRoute>{children}</ProtectedRoute></ModuleRoute>;
}
