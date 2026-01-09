import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppShell from "../components/AppShell.jsx";
import EmptyState from "../components/EmptyState.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import api from "../lib/api";
import { getApiErrorMessage } from "../lib/apiError.js";

export default function InstructorExamResults() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [csvLoading, setCsvLoading] = useState(false);
  const [csvStatus, setCsvStatus] = useState(null);

  const loadAttempts = async () => {
    if (!examId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/exams/${examId}/attempts`);
      setAttempts(res.data || []);
    } catch (err) {
      setError(await getApiErrorMessage(err, "Failed to load attempts."));
    } finally {
      setLoading(false);
    }
  };

  const loadAnalytics = async () => {
    if (!examId) return;
    setAnalyticsLoading(true);
    try {
      const res = await api.get(`/exams/${examId}/analytics`);
      setAnalytics(res.data || null);
    } catch (err) {
      setError(await getApiErrorMessage(err, "Failed to load analytics."));
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const exportAttemptsCsv = async () => {
    if (!examId) return;
    setCsvLoading(true);
    setCsvStatus(null);
    try {
      const res = await api.get(`/exams/${examId}/attempts/export.csv`, {
        responseType: "blob",
      });
      const blob = new Blob([res.data], { type: "text/csv" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `exam_${examId}_attempts.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 0);
      setCsvStatus({ type: "success", message: "CSV downloaded." });
    } catch (err) {
      setCsvStatus({
        type: "error",
        message: await getApiErrorMessage(err, "Failed to export CSV."),
      });
    } finally {
      setCsvLoading(false);
    }
  };

  useEffect(() => {
    loadAttempts();
    loadAnalytics();
  }, [examId]);

  return (
    <AppShell title="Exam Results">
      <div className="card panel stack-lg">
        <div className="row-between">
          <div className="pageHeader">
            <div className="h2">Overview</div>
            <div className="subtle small">Exam ID: {examId || "—"}</div>
          </div>
          <div className="row">
            <button
              className="btn btn-secondary"
              type="button"
              onClick={exportAttemptsCsv}
              disabled={!examId || csvLoading}
            >
              {csvLoading ? "Exporting..." : "Export CSV"}
            </button>
            <button className="btn btn-secondary" type="button" onClick={() => navigate("/instructor")}>
              Back to Instructor
            </button>
          </div>
        </div>
        {csvStatus ? (
          <div className={`notice ${csvStatus.type}`}>{csvStatus.message}</div>
        ) : null}
        {error && <ErrorBanner message={error} />}
        {analyticsLoading ? (
          <div className="subtle">Loading...</div>
        ) : analytics ? (
          <div className="card panel stack">
            <div className="cardGrid">
              <div className="kpi">
                <div className="subtle">Total Attempts</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>{analytics.totalAttempts ?? 0}</div>
              </div>
              <div className="kpi">
                <div className="subtle">Avg Score</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>
                  {typeof analytics.avgScore === "number" ? `${analytics.avgScore}%` : "—"}
                </div>
              </div>
              <div className="kpi">
                <div className="subtle">Min Score</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>
                  {typeof analytics.minScore === "number" ? `${analytics.minScore}%` : "—"}
                </div>
              </div>
              <div className="kpi">
                <div className="subtle">Max Score</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>
                  {typeof analytics.maxScore === "number" ? `${analytics.maxScore}%` : "—"}
                </div>
              </div>
              <div className="kpi">
                <div className="subtle">Blank Rate</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>
                  {typeof analytics.blankRateOverall === "number"
                    ? `${Math.round(analytics.blankRateOverall * 100)}%`
                    : "—"}
                </div>
              </div>
            </div>
            <div>
              <div className="row-between">
                <h3 className="section-title" style={{ margin: 0 }}>Per-Question</h3>
              </div>
              {analytics.perQuestion?.length ? (
                <div className="table-wrap" style={{ marginTop: 8 }}>
                  <table className="table sticky">
                    <thead>
                      <tr>
                        <th>Question</th>
                        <th>Type</th>
                        <th>Correct Rate</th>
                        <th>Blank Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.perQuestion.map((q) => (
                        <tr key={q.questionId}>
                          <td>{q.questionText}</td>
                          <td>{q.type}</td>
                          <td>{Math.round((q.correctRate ?? 0) * 100)}%</td>
                          <td>{Math.round((q.blankRate ?? 0) * 100)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="No analytics yet" description="Question stats will appear after attempts." />
              )}
            </div>
          </div>
        ) : (
          <EmptyState title="No analytics yet" description="No attempts have been recorded." />
        )}
        {loading ? (
          <div className="subtle">Loading...</div>
        ) : attempts.length === 0 ? (
          <EmptyState title="No attempts yet" description="Attempts will appear once students submit." />
        ) : (
          <div className="table-wrap">
            <table className="table sticky">
              <thead>
                <tr>
                  <th>Student Email</th>
                  <th>Score</th>
                  <th>Points</th>
                  <th>Submitted At</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.attemptId}>
                    <td>{a.studentEmail || "—"}</td>
                    <td>{typeof a.score === "number" ? `${a.score}%` : "—"}</td>
                    <td>
                      {a.correctCount ?? 0} / {a.totalQuestions ?? 0}
                    </td>
                    <td>{a.submittedAt ? new Date(a.submittedAt).toLocaleString() : "—"}</td>
                    <td>
                      <button
                        className="btn btn-secondary"
                        type="button"
                        onClick={() => navigate(`/attempts/${a.attemptId}`)}
                      >
                        View Attempt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
