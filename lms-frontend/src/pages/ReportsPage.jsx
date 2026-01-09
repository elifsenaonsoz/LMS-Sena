import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import AppShell from "../components/AppShell.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import EmptyState from "../components/EmptyState.jsx";
import { useToast } from "../components/Toast.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import api from "../lib/api";

export default function ReportsPage() {
    const { t } = useTranslation();
    const { user } = useAuth();
    const { addToast } = useToast();
    const role = user?.role?.toUpperCase() || "STUDENT";

    const [courses, setCourses] = useState([]);
    const [exams, setExams] = useState([]);
    const [selectedCourse, setSelectedCourse] = useState("");
    const [selectedExam, setSelectedExam] = useState("");
    const [analytics, setAnalytics] = useState(null);
    const [loading, setLoading] = useState(true);
    const [analyticsLoading, setAnalyticsLoading] = useState(false);
    const [error, setError] = useState(null);
    const [exporting, setExporting] = useState(false);

    useEffect(() => {
        loadCourses();
    }, []);

    useEffect(() => {
        if (selectedCourse) {
            loadExams(selectedCourse);
        } else {
            setExams([]);
            setSelectedExam("");
        }
    }, [selectedCourse]);

    useEffect(() => {
        if (selectedExam) {
            loadAnalytics(selectedExam);
        } else {
            setAnalytics(null);
        }
    }, [selectedExam]);

    const loadCourses = async () => {
        setLoading(true);
        try {
            const res = await api.get("/courses");
            setCourses(res.data || []);
        } catch (err) {
            setError(err?.response?.data?.error || err.message);
        } finally {
            setLoading(false);
        }
    };

    const loadExams = async (courseId) => {
        try {
            const res = await api.get(`/exams?courseId=${courseId}`);
            setExams(res.data || []);
        } catch {
            setExams([]);
        }
    };

    const loadAnalytics = async (examId) => {
        setAnalyticsLoading(true);
        try {
            const res = await api.get(`/exams/${examId}/analytics`);
            setAnalytics(res.data);
        } catch {
            setAnalytics(null);
        } finally {
            setAnalyticsLoading(false);
        }
    };

    const handleExportGradebook = async () => {
        if (!selectedCourse) {
            addToast("Select a course first");
            return;
        }
        setExporting(true);
        try {
            const res = await api.get(`/courses/${selectedCourse}/gradebook/export`, { responseType: "blob" });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const a = document.createElement("a");
            a.href = url;
            a.download = `gradebook_${selectedCourse}_${Date.now()}.xlsx`;
            a.click();
            window.URL.revokeObjectURL(url);
            addToast("Gradebook exported");
        } catch (err) {
            addToast("Export failed");
        } finally {
            setExporting(false);
        }
    };

    if (role === "STUDENT") {
        return (
            <AppShell title={t("nav.reports")}>
                <EmptyState title="Access Denied" description="Reports are only available for instructors and administrators." />
            </AppShell>
        );
    }

    return (
        <AppShell title={t("nav.reports")}>
            <div className="stack-lg">
                <h2 style={{ margin: 0 }}>{t("nav.reports")}</h2>

                {error && <ErrorBanner message={error} />}

                {/* Filters */}
                <div className="card panel">
                    <div className="row" style={{ gap: 16, flexWrap: "wrap", alignItems: "flex-end" }}>
                        <label className="stack-sm" style={{ flex: 1, minWidth: 200 }}>
                            <span className="small subtle">Course</span>
                            <select className="select" value={selectedCourse} onChange={(e) => setSelectedCourse(e.target.value)}>
                                <option value="">Select course</option>
                                {courses.map((c) => (
                                    <option key={c.id} value={c.id}>{c.title}</option>
                                ))}
                            </select>
                        </label>
                        <label className="stack-sm" style={{ flex: 1, minWidth: 200 }}>
                            <span className="small subtle">Exam</span>
                            <select className="select" value={selectedExam} onChange={(e) => setSelectedExam(e.target.value)} disabled={!selectedCourse}>
                                <option value="">Select exam</option>
                                {exams.map((e) => (
                                    <option key={e.id} value={e.id}>{e.title}</option>
                                ))}
                            </select>
                        </label>
                        <button className="btn btn-secondary" onClick={handleExportGradebook} disabled={!selectedCourse || exporting}>
                            {exporting ? "Exporting..." : "Export Gradebook (Excel)"}
                        </button>
                    </div>
                </div>

                {/* Analytics */}
                {analyticsLoading ? (
                    <div className="subtle">Loading analytics...</div>
                ) : analytics ? (
                    <div className="stack">
                        <div className="card panel">
                            <h3 style={{ marginBottom: 16 }}>Exam Analytics: {analytics.examTitle || selectedExam}</h3>
                            <div className="analytics-grid">
                                <div className="analytics-card">
                                    <div className="stat-value">{analytics.totalAttempts || 0}</div>
                                    <div className="stat-label">Total Attempts</div>
                                </div>
                                <div className="analytics-card">
                                    <div className="stat-value">{analytics.averageScore?.toFixed(1) || 0}%</div>
                                    <div className="stat-label">Average Score</div>
                                </div>
                                <div className="analytics-card">
                                    <div className="stat-value">{analytics.minScore?.toFixed(1) || 0}%</div>
                                    <div className="stat-label">Min Score</div>
                                </div>
                                <div className="analytics-card">
                                    <div className="stat-value">{analytics.maxScore?.toFixed(1) || 0}%</div>
                                    <div className="stat-label">Max Score</div>
                                </div>
                            </div>
                        </div>

                        {/* Question Stats */}
                        {analytics.perQuestion?.length > 0 && (
                            <div className="card panel">
                                <h3 style={{ marginBottom: 12 }}>Question Performance</h3>
                                <div className="table-wrap">
                                    <table className="table sticky">
                                        <thead>
                                            <tr>
                                                <th style={{ width: "10%" }}>Q#</th>
                                                <th style={{ width: "50%" }}>Question</th>
                                                <th style={{ width: "20%" }}>Correct %</th>
                                                <th style={{ width: "20%" }}>Blank %</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {analytics.perQuestion.map((q, idx) => (
                                                <tr key={q.questionId || idx}>
                                                    <td>{idx + 1}</td>
                                                    <td className="cell-ellipsis">{q.questionText || `Question ${q.questionId}`}</td>
                                                    <td>{q.correctPercent?.toFixed(1) || 0}%</td>
                                                    <td>{q.blankPercent?.toFixed(1) || 0}%</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                ) : selectedExam ? (
                    <EmptyState title="No analytics" description="No data available for this exam." />
                ) : (
                    <EmptyState title="Select an exam" description="Choose a course and exam to view analytics." />
                )}
            </div>

            <style>{`
        .analytics-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
          gap: var(--space-4);
        }
        .analytics-card {
          background: var(--surface-elevated);
          padding: var(--space-4);
          border-radius: var(--radius-md);
          text-align: center;
        }
        .stat-value {
          font-size: 2rem;
          font-weight: 700;
          color: var(--accent);
        }
        .stat-label {
          font-size: 0.75rem;
          color: var(--text-secondary);
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
      `}</style>
        </AppShell>
    );
}
