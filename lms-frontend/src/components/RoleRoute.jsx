import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { canAccess, normalizeRole } from "../lib/roles.js";

export default function RoleRoute({ allowedRoles = [], children }) {
  const { token, user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const normalizedRole = normalizeRole(user?.role);
  if (allowedRoles.length > 0) {
    const hasAdmin = allowedRoles.some((r) => String(r).toUpperCase() === "ADMIN");
    const hasInstructor = allowedRoles.some((r) => String(r).toUpperCase() === "INSTRUCTOR");
    const hasStudent = allowedRoles.some((r) => String(r).toUpperCase() === "STUDENT");
    const allowed =
      (hasAdmin && canAccess(normalizedRole, "admin")) ||
      (hasInstructor && canAccess(normalizedRole, "instructor")) ||
      (hasStudent && canAccess(normalizedRole, "student"));
    if (allowed) return children;
    return (
      <div className="container stack-lg" style={{ padding: 24 }}>
        <div className="panel stack-lg" style={{ padding: 20 }}>
          <div className="h2">Unauthorized</div>
          <p className="subtle">You do not have permission to view this page.</p>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate("/login");
              }}
              className="btn"
            >
              Logout
            </button>
            <Link to="/debug" className="subtle">
              Go to debug panel
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return children;
}
