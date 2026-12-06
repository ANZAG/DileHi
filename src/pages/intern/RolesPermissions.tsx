import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

/** Alte Adresse der Rechteverwaltung; leitet in die Verwaltung weiter. */
const RolesPermissions = () => {
  const { hasPermission } = useAuth();
  if (!hasPermission("roles.manage")) return <Navigate to="/intern" replace />;
  return <Navigate to="/intern/verwaltung" replace />;
};

export default RolesPermissions;
