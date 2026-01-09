import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppShell from "../components/AppShell.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import IntegrityTimeline from "../components/IntegrityTimeline.jsx";
import api from "../lib/api";
import { getApiErrorMessage } from "../lib/apiError.js";

export default function AttemptDetail() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [gradingInputs, setGradingInputs] = useState({});
  const [gradingSaving, setGradingSaving] = useState(null);

  const loadAttempt = async () => {
    if (!attemptId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/attempts/${attemptId}`);
      setAttempt(res.data || null);
    } catch (err) {
      setError(await getApiErrorMessage(err, "Failed to load attempt."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttempt();
  }, [attemptId]);

  useEffect(() => {
    if (!attempt?.answers) return;
    setGradingInputs((prev) => {
      const next = { ...prev };
      attempt.answers.forEach((a) => {
        if (a.requiresManual) {
          next[a.questionId] = {
            score: a.manualScore ?? a.autoScore ?? 0,
            feedback: a.feedback ?? "",
          };
        }
      });
      return next;
    });
  }, [attempt]);

  const downloadPdf = async () => {
    if (!attemptId) return;
    setDownloading(true);
    setError(null);
    try {
      const res = await api.get(`/attempts/${attemptId}/export.pdf`, { responseType: "blob" });
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `attempt_${attemptId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(await getApiErrorMessage(err, "Failed to download PDF."));
    } finally {
      setDownloading(false);
    }
  };

  const submitGrade = async (questionId) => {
    if (!attemptId) return;
    const payload = gradingInputs[questionId];
    if (!payload) return;
    setGradingSaving(questionId);
    setError(null);
    try {
      await api.post(`/attempts/${attemptId}/grade`, {
        questionId,
        score: Number(payload.score),
        feedback: payload.feedback,
      });
      await loadAttempt();
    } catch (err) {
      setError(await getApiErrorMessage(err, "Failed to save grade."));
    } finally {
      setGradingSaving(null);
    }
  };

  return (
    <AppShell title="Attempt Detail">
      <div className="card panel stack-lg">
        <div className="row-between">
          <div className="pageHeader">
            <div className="h2">Summary</div>
            <div className="subtle small">Attempt ID: {attemptId || "—"}</div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              className="btn btn-secondary"
              type="button"
              onClick={downloadPdf}
              disabled={downloading}
            >
              {downloading ? "Downloading..." : "Download PDF"}
            </button>
            <button className="btn btn-secondary" type="button" onClick={() => navigate("/instructor")}>
              Back to Instructor
            </button>
          </div>
        </div>
        {error && <ErrorBanner message={error} />}
        {loading ? (
          <div className="subtle">Loading...</div>
        ) : !attempt ? (
          <div className="emptyState small">No data yet.</div>
        ) : (
          <>
            <div className="cardGrid">
              <div className="kpi">
                <div className="subtle small">Exam</div>
                <div>{attempt.examTitle || "—"}</div>
              </div>
              <div className="kpi">
                <div className="subtle small">Student</div>
                <div>{attempt.studentEmail || "—"}</div>
              </div>
              <div className="kpi">
                <div className="subtle small">Submitted</div>
                <div>{attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleString() : "—"}</div>
              </div>
              <div className="kpi">
                <div className="subtle small">Score</div>
                <div>{typeof attempt.score === "number" ? `${attempt.score}%` : "—"}</div>
              </div>
              <div className="kpi">
                <div className="subtle small">Points</div>
                <div>
                  {typeof attempt.pointsEarned === "number" && typeof attempt.maxPoints === "number"
                    ? `${attempt.pointsEarned} / ${attempt.maxPoints}`
                    : "—"}
                </div>
              </div>
              <div className="kpi">
                <div className="subtle small">Plagiarism</div>
                <div>
                  {typeof attempt.plagiarism?.score === "number"
                    ? `${Math.round(attempt.plagiarism.score * 100)}%`
                    : "—"}
                </div>
              </div>
            </div>

            {/* Integrity Timeline */}
            <IntegrityTimeline
              events={attempt.integrityEvents || []}
              snapshots={attempt.proctoringSnapshots || []}
              attemptId={attemptId}
              initialStatus={attempt.reviewStatus || "not_reviewed"}
              initialNote={attempt.internalNote || ""}
              onStatusChange={async (status) => {
                try {
                  await api.post(`/attempts/${attemptId}/review-status`, { status });
                } catch (err) {
                  setError(await getApiErrorMessage(err, "Failed to update status."));
                }
              }}
              onNoteChange={async (note) => {
                try {
                  await api.post(`/attempts/${attemptId}/internal-note`, { note });
                } catch (err) {
                  setError(await getApiErrorMessage(err, "Failed to save note."));
                }
              }}
            />

            {attempt.answers?.length ? (
              <div style={{ overflowX: "auto" }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Question</th>
                      <th>Type</th>
                      <th>Student Answer</th>
                      <th>Auto</th>
                      <th>Manual</th>
                      <th>Max</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attempt.answers.map((a) => {
                      const formattedStudent =
                        Array.isArray(a.studentAnswer)
                          ? a.studentAnswer.join(", ")
                          : typeof a.studentAnswer === "object" && a.studentAnswer !== null
                            ? JSON.stringify(a.studentAnswer)
                            : a.studentAnswer ?? "—";
                      const statusLabel = a.requiresManual
                        ? typeof a.manualScore === "number"
                          ? "Graded"
                          : "Manual"
                        : a.autoScore > 0
                          ? "Auto"
                          : "—";
                      return (
                        <tr key={a.questionId}>
                          <td>{a.questionText}</td>
                          <td>{a.type}</td>
                          <td>{formattedStudent}</td>
                          <td>{typeof a.autoScore === "number" ? a.autoScore : "—"}</td>
                          <td>{typeof a.manualScore === "number" ? a.manualScore : "—"}</td>
                          <td>{typeof a.maxScore === "number" ? a.maxScore : "—"}</td>
                          <td>{statusLabel}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="emptyState small">No data yet.</div>
            )}
            {attempt.answers?.some((a) => a.requiresManual) ? (
              <div className="card panel stack" style={{ marginTop: 16 }}>
                <h3 className="section-title">Manual Grading</h3>
                {attempt.answers
                  .filter((a) => a.requiresManual)
                  .map((a) => (
                    <div key={`manual-${a.questionId}`} className="card panel stack">
                      <div style={{ fontWeight: 600 }}>{a.questionText}</div>
                      {a.question?.rubric?.criteria?.length ? (
                        <div className="subtle small">
                          Rubric: {a.question.rubric.criteria.map((c) => c.label || c.name).join(", ")}
                        </div>
                      ) : null}
                      <label className="form-row">
                        <span>Score</span>
                        <input
                          className="input"
                          type="number"
                          value={gradingInputs[a.questionId]?.score ?? ""}
                          onChange={(e) =>
                            setGradingInputs((prev) => ({
                              ...prev,
                              [a.questionId]: {
                                ...prev[a.questionId],
                                score: e.target.value,
                              },
                            }))
                          }
                        />
                      </label>
                      <label className="form-row">
                        <span>Feedback</span>
                        <textarea
                          className="textarea"
                          rows={2}
                          value={gradingInputs[a.questionId]?.feedback ?? ""}
                          onChange={(e) =>
                            setGradingInputs((prev) => ({
                              ...prev,
                              [a.questionId]: {
                                ...prev[a.questionId],
                                feedback: e.target.value,
                              },
                            }))
                          }
                        />
                      </label>
                      <button
                        className="btn btn-primary"
                        type="button"
                        onClick={() => submitGrade(a.questionId)}
                        disabled={gradingSaving === a.questionId}
                      >
                        {gradingSaving === a.questionId ? "Saving..." : "Save Grade"}
                      </button>
                    </div>
                  ))}
              </div>
            ) : null}
            {attempt.plagiarism?.details?.questions?.length ? (
              <div className="card panel stack" style={{ marginTop: 16 }}>
                <h3 className="section-title">Plagiarism Matches</h3>
                {attempt.plagiarism.details.questions.map((q) => (
                  <div key={`plag-${q.questionId}`} className="card panel stack">
                    <div style={{ fontWeight: 600 }}>Question {q.questionId}</div>
                    <div className="subtle">Top similarity: {Math.round(q.score * 100)}%</div>
                    {q.matches?.length ? (
                      <ul className="stack">
                        {q.matches.map((m) => (
                          <li key={`match-${q.questionId}-${m.submissionId}`}>
                            <span className="subtle">Attempt {m.submissionId}</span>: {m.snippet}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="subtle">No matches found.</div>
                    )}
                  </div>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
    </AppShell>
  );
}
