import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Ladekreis } from "@/components/ui/ladekreis";

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return <Ladekreis />;
  }

  if (!user) return <Navigate to="/login" replace />;

  return <>{children}</>;
};

export default ProtectedRoute;
