import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/hooks/use-auth";
import type { Role } from "@/types/api";

/** Vollflächiger Ladezustand beim App-Start (Token wird geprüft). */
export function AppLoading() {
  return (
    <div className="flex min-h-dvh items-center justify-center" role="status" aria-live="polite">
      <Spinner className="size-6 text-muted-foreground" />
      <span className="sr-only">Anmeldung wird geprüft…</span>
    </div>
  );
}

export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <AppLoading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

export function RequireRole({ requiredRole }: { requiredRole: Role }) {
  const { user } = useAuth();
  if (!user || user.role !== requiredRole) return <Navigate to="/" replace />;
  return <Outlet />;
}
