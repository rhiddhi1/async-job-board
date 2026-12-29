import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../features/auth";
import type { Role } from "../api/types";
import { Loading } from "../components/ui";

export function Guard({ roles }: { roles: Role[] }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  if (!roles.includes(user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}
