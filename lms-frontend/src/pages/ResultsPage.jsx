import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import AppShell from "../components/AppShell.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import EmptyState from "../components/EmptyState.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import api from "../lib/api";

export default function ResultsPage() {
    const { t } = useTranslation();
    const { user } = useAuth();
    const role = user?.role?.toUpperCase() || "STUDENT";

    const [exams, setExams] = useState([]);
    const [selectedExam, setSelectedExam] = useState(null);
    const [attempts, setAttempts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [attemptsLoading, setAttemptsLoading] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        loadExams();
    }, []);

    const loadExams = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await api.get("/exams");
            setExams(res.data || []);
        } catch (err) {
            setError(err?.response?.data?.error || err.message);
        } finally {
            setLoading(false);
        }
    };

    const loadAttempts = async (examId) => {
        setAttemptsLoading(true);
        try {
            const res = await api.get(`/exams/${examId}/attempts`);
            setAttempts(res.data || []);
        } catch (err) {
            setAttempts([]);
        } finally {
            setAttemptsLoading(false);
        }
    };

    const handleExamSelect = (exam) => {
        setSelectedExam(exam);
        if (role === "INSTRUCTOR" || role === "ADMIN") {
            loadAttempts(exam.id);
        }
    };

    return (
        <AppShell title={t("nav.results")}>
            <div className="stack-lg">
                <h2 style={{ margin: 0 }}>{t("nav.results")}</h2>

                {error && <ErrorBanner message={error} />}

                {loading ? (
                    <div className="subtle">Loading...</div>
                ) : exams.length === 0 ? (
                    <EmptyState title="No exams" description="No exams available yet." />
                ) : (
                    <div className="results-layout">
                        {/* Exam List */}
                        <div className="card panel">
                            <h3 style={{ marginBottom: 12 }}>Exams</h3>
                            <div className="stack-sm">
                                {exams.map((exam) => (
                                    <button
                                        key={exam.id}
                                        className={`btn ${selectedExam?.id === exam.id ? "btn-primary" : "btn-ghost"}`}
                                        style={{ justifyContent: "flex-start", textAlign: "left" }}
                                        onClick={() => handleExamSelect(exam)}
                                    >
                                        {exam.title}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Results Panel */}
                        <div className="card panel" style={{ flex: 2 }}>
                            {!selectedExam ? (
                                <div className="subtle">Select an exam to view results</div>
                            ) : (
                                <>
                                    <h3 style={{ marginBottom: 12 }}>{selectedExam.title} - Results</h3>

                                    {role === "STUDENT" ? (
                                        <StudentResults examId={selectedExam.id} />
                                    ) : (
                                        <>
                                            {attemptsLoading ? (
                                                <div className="subtle">Loading attempts...</div>
                                            ) : attempts.length === 0 ? (
                                                <EmptyState title="No submissions" description="No students have submitted this exam yet." />
                                            ) : (
                                                <div className="table-wrap">
                                                    <table className="table sticky">
                                                        <thead>
                                                            <tr>
                                                                <th style={{ width: "10%" }}>ID</th>
                                                                <th style={{ width: "30%" }}>Student</th>
                                                                <th style={{ width: "20%" }}>Score</th>
                                                                <th style={{ width: "25%" }}>Submitted</th>
                                                                <th style={{ width: "15%" }}>Actions</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {attempts.map((a) => (
                                                                <tr key={a.attemptId}>
                                                                    <td>{a.attemptId}</td>
                                                                    <td className="cell-ellipsis">{a.studentEmail || a.studentId}</td>
                                                                    <td>
                                                                        <span className={`badge ${a.score >= 70 ? "badge--success" : a.score >= 50 ? "badge--warning" : "badge--danger"}`}>
                                                                            {a.score}%
                                                                        </span>
                                                                    </td>
                                                                    <td>{a.submittedAt ? new Date(a.submittedAt).toLocaleString() : "—"}</td>
                                                                    <td>
                                                                        <Link to={`/attempts/${a.attemptId}`} className="btn btn-ghost btn-sm">
                                                                            Review
                                                                        </Link>
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            )}
                                        </>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <style>{`
        .results-layout {
          display: flex;
          gap: var(--space-4);
          align-items: flex-start;
        }
        .results-layout > :first-child {
          flex: 1;
          min-width: 200px;
        }
        @media (max-width: 768px) {
          .results-layout {
            flex-direction: column;
          }
        }
        .badge--success { background: var(--success, #22c55e); color: white; }
        .badge--warning { background: var(--warning, #f59e0b); color: white; }
        .badge--danger { background: var(--danger, #ef4444); color: white; }
        .btn-sm { padding: 4px 8px; font-size: 0.75rem; }
      `}</style>
        </AppShell>
    );
}

function StudentResults({ examId }) {
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            try {
                const res = await api.get(`/attempts/my?examId=${examId}`);
                setResult(res.data);
            } catch {
                setResult(null);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [examId]);

    if (loading) return <div className="subtle">Loading your results...</div>;
    if (!result) return <EmptyState title="No submission" description="You haven't submitted this exam yet." />;

    return (
        <div className="stack">
            <div className="row" style={{ gap: 24 }}>
                <div>
                    <div className="stat-label">Score</div>
                    <div className="stat-value">{result.score ?? 0}%</div>
                </div>
                <div>
                    <div className="stat-label">Correct</div>
                    <div className="stat-value">{result.correctCount ?? 0}/{result.totalQuestions ?? 0}</div>
                </div>
                <div>
                    <div className="stat-label">Submitted</div>
                    <div>{result.submittedAt ? new Date(result.submittedAt).toLocaleString() : "—"}</div>
                </div>
            </div>
        </div>
    );
}
