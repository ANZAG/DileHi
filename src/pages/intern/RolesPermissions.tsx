import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useRechteschranke } from "@/hooks/useRechteschranke";

/** Alte Adresse der Rechteverwaltung; leitet in die Verwaltung weiter. */
const RolesPermissions = () => {
  const { hasPermission } = useAuth();
  const schranke = useRechteschranke(hasPermission("roles.manage"), "roles.manage");
  if (schranke) return schranke;
  return <Navigate to="/intern/verwaltung" replace />;
};

export default RolesPermissions;
