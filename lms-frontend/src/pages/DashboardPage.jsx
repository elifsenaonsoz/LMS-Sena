import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import AppShell from "../components/AppShell.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import api from "../lib/api";

export default function DashboardPage() {
    const { t } = useTranslation();
    const { user } = useAuth();
    const role = user?.role?.toUpperCase() || "STUDENT";

    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            try {
                const [coursesRes, examsRes] = await Promise.all([
                    api.get("/courses").catch(() => ({ data: [] })),
                    api.get("/exams").catch(() => ({ data: [] })),
                ]);
                setStats({
                    courses: coursesRes.data?.length || 0,
                    exams: examsRes.data?.length || 0,
                });
            } catch (err) {
                setError(err?.response?.data?.error || err.message);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    return (
        <AppShell title={t("nav.dashboard")}>
            <div className="stack-lg">
                {/* Welcome Banner */}
                <div className="card panel">
                    <h2 style={{ margin: 0 }}>
                        {t("dashboard.welcome") || "Welcome"}, {user?.name || "User"}
                    </h2>
                    <p className="subtle" style={{ marginTop: 8 }}>
                        {role === "ADMIN" && (t("dashboard.adminDesc") || "Manage courses, users, and system settings.")}
                        {role === "INSTRUCTOR" && (t("dashboard.instructorDesc") || "Manage your courses, exams, and view student progress.")}
                        {role === "STUDENT" && (t("dashboard.studentDesc") || "View your enrolled courses and upcoming exams.")}
                    </p>
                </div>

                {error && <ErrorBanner message={error} />}

                {loading ? (
                    <div className="subtle">Loading...</div>
                ) : (
                    <div className="dashboard-grid">
                        {/* Stats Cards */}
                        <div className="card panel">
                            <div className="stat-value">{stats?.courses || 0}</div>
                            <div className="stat-label">{t("dashboard.courses") || "Courses"}</div>
                            <Link to={role === "ADMIN" ? "/admin" : role === "INSTRUCTOR" ? "/instructor" : "/student"} className="btn btn-ghost" style={{ marginTop: 12 }}>
                                {t("dashboard.viewCourses") || "View Courses"}
                            </Link>
                        </div>

                        <div className="card panel">
                            <div className="stat-value">{stats?.exams || 0}</div>
                            <div className="stat-label">{t("dashboard.exams") || "Exams"}</div>
                            <Link to={role === "STUDENT" ? "/student" : "/instructor"} className="btn btn-ghost" style={{ marginTop: 12 }}>
                                {t("dashboard.viewExams") || "View Exams"}
                            </Link>
                        </div>

                        {role === "INSTRUCTOR" || role === "ADMIN" ? (
                            <div className="card panel">
                                <div className="stat-value">—</div>
                                <div className="stat-label">{t("dashboard.questionBank") || "Question Bank"}</div>
                                <Link to="/question-bank" className="btn btn-ghost" style={{ marginTop: 12 }}>
                                    {t("dashboard.manageQuestions") || "Manage Questions"}
                                </Link>
                            </div>
                        ) : null}

                        {role === "ADMIN" && (
                            <div className="card panel">
                                <div className="stat-value">—</div>
                                <div className="stat-label">{t("dashboard.users") || "Users"}</div>
                                <Link to="/users" className="btn btn-ghost" style={{ marginTop: 12 }}>
                                    {t("dashboard.manageUsers") || "Manage Users"}
                                </Link>
                            </div>
                        )}
                    </div>
                )}

                {/* Quick Actions */}
                <div className="card panel">
                    <h3 style={{ marginBottom: 12 }}>{t("dashboard.quickActions") || "Quick Actions"}</h3>
                    <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
                        {role === "ADMIN" && (
                            <>
                                <Link to="/admin" className="btn btn-secondary">Admin Panel</Link>
                                <Link to="/users" className="btn btn-secondary">Users</Link>
                            </>
                        )}
                        {(role === "INSTRUCTOR" || role === "ADMIN") && (
                            <>
                                <Link to="/instructor" className="btn btn-primary">Exam Management</Link>
                                <Link to="/question-bank" className="btn btn-secondary">Question Bank</Link>
                                <Link to="/gradebook" className="btn btn-secondary">Gradebook</Link>
                            </>
                        )}
                        {role === "STUDENT" && (
                            <Link to="/student" className="btn btn-primary">My Exams</Link>
                        )}
                    </div>
                </div>
            </div>

            <style>{`
        .dashboard-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: var(--space-4);
        }
        .stat-value {
          font-size: 2.5rem;
          font-weight: 700;
          color: var(--accent);
        }
        .stat-label {
          font-size: 0.875rem;
          color: var(--text-secondary);
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
      `}</style>
        </AppShell>
    );
}
