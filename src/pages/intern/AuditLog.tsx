import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useRechteschranke } from "@/hooks/useRechteschranke";

/** Alte Adresse des Audit-Logs; leitet in die Verwaltung weiter. */
const AuditLog = () => {
  const { hasPermission } = useAuth();
  const schranke = useRechteschranke(hasPermission("audit.view"), "audit.view");
  if (schranke) return schranke;
  return <Navigate to="/intern/verwaltung" replace />;
};

export default AuditLog;
