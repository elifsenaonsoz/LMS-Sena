import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext.jsx";
import { canAccess, normalizeRole, roleLabel } from "../lib/roles.js";
import { lockBodyScroll, unlockBodyScroll } from "../lib/overlay.js";

export default function AppShell({ title, subtitle, children }) {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const [online, setOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [notice, setNotice] = useState(null);
  const [theme, setTheme] = useState(() => {
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem("theme");
      if (saved) return saved;
    }
    if (typeof window !== "undefined" && window.matchMedia) {
      return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    }
    return "dark";
  });

  const normalizedRole = normalizeRole(user?.role);
  const displayName = user?.name || user?.email || (user?.id ? `User ${user.id}` : "User");

  const navGroups = [
    {
      label: t("nav.main"),
      items: [
        { label: t("nav.dashboard"), to: "/dashboard", area: "student" },
      ],
    },
    {
      label: t("nav.instructorSection"),
      area: "instructor",
      items: [
        { label: t("nav.examManagement"), to: "/instructor", area: "instructor" },
        { label: t("nav.questionBank"), to: "/question-bank", area: "instructor" },
        { label: t("nav.assignments"), to: "/assignments", area: "instructor" },
        { label: t("nav.results"), to: "/results", area: "instructor" },
        { label: t("nav.reports"), to: "/reports", area: "instructor" },
        { label: t("nav.gradebook"), to: "/gradebook", area: "instructor" },
        { label: t("nav.omrnew"), to: "/omr-v2", area: "instructor" },
      ],
    },
    {
      label: t("nav.administration"),
      area: "admin",
      items: [
        { label: t("nav.adminPanel"), to: "/admin", area: "admin" },
        { label: t("nav.users"), to: "/users", area: "admin" },
        { label: t("nav.debug"), to: "/debug", area: "admin" },
      ],
    },
  ];

  const handleLogout = () => {
    logout();
    navigate("/login");
  };


  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (event) => {
      if (event.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    lockBodyScroll();
    return () => {
      window.removeEventListener("keydown", onKey);
      unlockBodyScroll();
    };
  }, [navOpen]);

  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (location.state?.notice) {
      setNotice(location.state.notice);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 900) setNavOpen(false);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return (
    <div className={`app-shell ${navOpen ? "nav-open" : ""}`}>
      {navOpen ? <div className="sidebar-backdrop" onClick={() => setNavOpen(false)} /> : null}
      <aside className="app-sidebar panel" id="app-drawer">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div className="app-brand">LMS</div>
          <button
            className="btn btn-ghost app-sidebar-close"
            type="button"
            onClick={() => setNavOpen(false)}
          >
            Close
          </button>
        </div>
        <nav className="stack">
          {navGroups.map((group) => {
            // Check if group should be visible based on area
            if (group.area && !canAccess(normalizedRole, group.area)) {
              return null;
            }
            const visibleItems = group.items.filter((item) =>
              canAccess(normalizedRole, item.area)
            );
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.label} className="nav-group">
                <div className="nav-group__label">{group.label}</div>
                {visibleItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `nav-item ${isActive ? "active" : ""}`
                    }
                    onClick={() => setNavOpen(false)}
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
      </aside>

      <div className="app-main">
        <header className="app-topbar panel row-between">
          <div className="row" style={{ flexWrap: "wrap" }}>
            <button
              className="btn btn-ghost app-sidebar-toggle"
              type="button"
              onClick={() => setNavOpen((open) => !open)}
              aria-label="Toggle navigation"
              aria-expanded={navOpen}
              aria-controls="app-drawer"
            >
              {t("common.menu")}
            </button>
            <div className="pageHeader">
              <div className="h1">{title}</div>
              {subtitle ? <div className="subtle small">{subtitle}</div> : null}
            </div>
          </div>
          <div className="row" style={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
            <div className={`status ${online ? "ok" : "danger"}`}>
              {online ? t("common.online") : t("common.offline")}
            </div>
            <select
              className="select"
              value={i18n.language}
              onChange={(e) => {
                i18n.changeLanguage(e.target.value);
                localStorage.setItem("lang", e.target.value);
              }}
              aria-label="Language"
            >
              <option value="tr">TR</option>
              <option value="en">EN</option>
              <option value="de">DE</option>
            </select>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
            >
              {theme === "dark" ? t("common.light") : t("common.dark")}
            </button>
            <div className="app-userchip">
              <div className="small subtle">{t("common.signedIn")}</div>
              <div className="app-userchip__name">{displayName}</div>
              <div className="small subtle">{roleLabel(normalizedRole)}</div>
            </div>
            <button className="btn btn-secondary" type="button" onClick={handleLogout}>
              {t("common.logout")}
            </button>
          </div>
        </header>
        <main className="app-content container stack-lg">
          {notice ? <div className="notice warn">{notice}</div> : null}
          {children}
        </main>
      </div>
    </div>
  );
}
