import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <div className="app-topbar__brand">LMS</div>
        <div className="app-topbar__role">
          {user?.role ? `Role: ${user.role}` : "No role"}
          {user?.id ? ` • ID: ${user.id}` : ""}
        </div>
        <button className="btn btn-secondary" type="button" onClick={handleLogout}>
          Logout
        </button>
      </header>
      <main className="app-main">{children}</main>
    </div>
  );
}
