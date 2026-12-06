import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

/** Alte Adresse des Audit-Logs; leitet in die Verwaltung weiter. */
const AuditLog = () => {
  const { hasPermission } = useAuth();
  if (!hasPermission("audit.view")) return <Navigate to="/intern" replace />;
  return <Navigate to="/intern/verwaltung" replace />;
};

export default AuditLog;
