import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { canAccess, normalizeRole } from "../lib/roles.js";

export default function ProtectedRoute({ children, allowedRoles }) {
  const { token, user } = useAuth();
  const location = useLocation();

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    const normalizedRole = normalizeRole(user?.role);
    const hasAdmin = allowedRoles.some((r) => String(r).toUpperCase() === "ADMIN");
    const hasInstructor = allowedRoles.some((r) => String(r).toUpperCase() === "INSTRUCTOR");
    const hasStudent = allowedRoles.some((r) => String(r).toUpperCase() === "STUDENT");
    const allowed =
      (hasAdmin && canAccess(normalizedRole, "admin")) ||
      (hasInstructor && canAccess(normalizedRole, "instructor")) ||
      (hasStudent && canAccess(normalizedRole, "student"));
    if (!allowed) {
      if (canAccess(normalizedRole, "admin")) {
        return <Navigate to="/admin" replace state={{ notice: "You do not have access to that page." }} />;
      }
      if (canAccess(normalizedRole, "instructor")) {
        return <Navigate to="/instructor" replace state={{ notice: "You do not have access to that page." }} />;
      }
      if (canAccess(normalizedRole, "student")) {
        return <Navigate to="/student" replace state={{ notice: "You do not have access to that page." }} />;
      }
      return <Navigate to="/login" replace />;
    }
  }

  return children;
}
