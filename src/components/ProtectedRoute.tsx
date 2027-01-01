import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Ladekreis } from "@/components/ui/ladekreis";
import { Huelle } from "@/neu/Huelle";

/** Lässt nur Angemeldete auf eine Seite und legt in der neuen Ansicht den Seitenrahmen darum. */
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return <Ladekreis />;
  }

  if (!user) return <Navigate to="/login" replace />;

  return <Huelle>{children}</Huelle>;
};

export default ProtectedRoute;
