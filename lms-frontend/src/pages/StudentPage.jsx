import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ErrorBanner from "../components/ErrorBanner.jsx";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext.jsx";
import AppShell from "../components/AppShell.jsx";
import EmptyState from "../components/EmptyState.jsx";
import { getApiErrorMessage } from "../lib/apiError.js";
import CameraCheckModal from "../components/CameraCheckModal.jsx";
import "./StudentPage.css";

const getExamIdFromUrl = () => {
  const search = window.location.search || "";
  let params = new URLSearchParams(search);
  let examId = params.get("examId") || params.get("exam_id");
  if (examId) return examId;

  const hash = window.location.hash || "";
  const queryIndex = hash.indexOf("?");
  if (queryIndex === -1) return null;
  params = new URLSearchParams(hash.slice(queryIndex + 1));
  examId = params.get("examId") || params.get("exam_id");
  return examId;
};

export default function StudentPage() {
  return (
    <AppShell title="Student Dashboard">
      <StudentDashboard />
    </AppShell>
  );
}

function StudentDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [exams, setExams] = useState([]);
  const [examsLoading, setExamsLoading] = useState(false);
  const [examsError, setExamsError] = useState(null);

  const [courses, setCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState(null);
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const [contentModules, setContentModules] = useState([]);
  const [contentLoading, setContentLoading] = useState(false);
  const [contentError, setContentError] = useState(null);

  const [assignments, setAssignments] = useState([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [assignmentsError, setAssignmentsError] = useState(null);
  const [assignmentUploads, setAssignmentUploads] = useState({});
  const [assignmentUploadErrors, setAssignmentUploadErrors] = useState({});
  const [assignmentUploadingIds, setAssignmentUploadingIds] = useState([]);

  const [selectedExamId, setSelectedExamId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionsError, setQuestionsError] = useState(null);
  const [attemptId, setAttemptId] = useState(null);
  const [showCameraCheck, setShowCameraCheck] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  const [cameraError, setCameraError] = useState(null);
  const [proctoringStartError, setProctoringStartError] = useState(null);
  const [proctoringActive, setProctoringActive] = useState(false);
  const [proctoringIntervalSec, setProctoringIntervalSec] = useState(10);
  const [proctoringWarning, setProctoringWarning] = useState(null);
  const [proctoringStarting, setProctoringStarting] = useState(false);
  const captureVideoRef = useRef(null);
  const uploadInFlightRef = useRef(false);

  const [sebUnlockPassword, setSebUnlockPassword] = useState("");
  const [sebUnlocking, setSebUnlocking] = useState(false);
  const [sebUnlocked, setSebUnlocked] = useState(false);
  const [sebUnlockError, setSebUnlockError] = useState(null);

  const [autoSelectExamId, setAutoSelectExamId] = useState(null);

  const [answers, setAnswers] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedExamIds, setSubmittedExamIds] = useState([]);
  const [uploadingQuestionIds, setUploadingQuestionIds] = useState([]);
  const [uploadErrors, setUploadErrors] = useState({});

  const isSebClient = useMemo(() => {
    const ua = (navigator.userAgent || "").toLowerCase();
    return ua.includes("safeexambrowser") || ua.includes("seb");
  }, []);

  const selectedExam = useMemo(
    () => exams.find((e) => String(e.id) === String(selectedExamId)) || null,
    [exams, selectedExamId]
  );

  const selectedExamSebRequired = !!(selectedExam?.seb_required ?? selectedExam?.sebRequired);

  const normalizeQuestion = (q) => ({
    id: q.id,
    examId: q.exam_id ?? q.examId ?? "",
    questionText: q.question_text ?? q.questionText ?? "",
    prompt: q.prompt ?? q.question_text ?? q.questionText ?? "",
    type: q.type ?? q.question_type ?? "MCQ",
    points: q.points ?? 1,
    data: q.data ?? {},
    optionA: q.option_a ?? q.optionA ?? "",
    optionB: q.option_b ?? q.optionB ?? "",
    optionC: q.option_c ?? q.optionC ?? "",
    optionD: q.option_d ?? q.optionD ?? "",
    correctOption: q.correct_answer ?? q.correctOption ?? "",
    tfCorrect: q.tf_correct ?? q.tfCorrect ?? null,
    orderingItems: q.ordering_items ?? q.orderingItems ?? [],
  });

  const stopCameraStream = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
    }
    setCameraStream(null);
  };

  const resetProctoringState = () => {
    setShowCameraCheck(false);
    setProctoringActive(false);
    setProctoringIntervalSec(10);
    setProctoringWarning(null);
    setProctoringStartError(null);
    setProctoringStarting(false);
    stopCameraStream();
  };

  const loadExams = async () => {
    setExamsLoading(true);
    setExamsError(null);
    try {
      const res = await api.get("/exams");
      setExams(res.data || []);
    } catch (err) {
      setExamsError(await getApiErrorMessage(err, "Failed to load exams."));
    } finally {
      setExamsLoading(false);
    }
  };

  const loadCourses = async () => {
    setCoursesLoading(true);
    setCoursesError(null);
    try {
      const res = await api.get("/courses");
      setCourses(res.data || []);
      if (!selectedCourseId && res.data?.length) {
        setSelectedCourseId(res.data[0].id);
      }
    } catch (err) {
      setCoursesError(await getApiErrorMessage(err, "Failed to load courses."));
    } finally {
      setCoursesLoading(false);
    }
  };

  const loadAssignments = async (courseId) => {
    if (!courseId) return;
    setAssignmentsLoading(true);
    setAssignmentsError(null);
    try {
      const res = await api.get(`/assignments?courseId=${courseId}`);
      setAssignments(res.data || []);
    } catch (err) {
      setAssignmentsError(await getApiErrorMessage(err, "Failed to load assignments."));
    } finally {
      setAssignmentsLoading(false);
    }
  };

  const loadCourseContent = async (courseId) => {
    if (!courseId) return;
    setContentLoading(true);
    setContentError(null);
    try {
      const res = await api.get(`/courses/${courseId}/content`);
      setContentModules(res.data?.modules || []);
    } catch (err) {
      setContentError(await getApiErrorMessage(err, "Failed to load course content."));
      setContentModules([]);
    } finally {
      setContentLoading(false);
    }
  };

  const loadQuestions = async (examId) => {
    resetProctoringState();
    setQuestions([]);
    setAnswers({});
    setQuestionsError(null);
    setAttemptId(null);
    if (!examId) return;
    setQuestionsLoading(true);
    try {
      const res = await api.post(`/exams/${examId}/attempts/start`);
      const list = res.data?.questions || [];
      const normalized = list.map((q) => normalizeQuestion(q));
      setAttemptId(res.data?.attemptId ?? null);
      setQuestions(normalized);
      if (normalized.length > 0) {
        setShowCameraCheck(true);
        setProctoringActive(false);
        setProctoringWarning(null);
        setCameraError(null);
        setProctoringStartError(null);
      }
    } catch (err) {
      const status = err?.response?.status;
      const payload = err?.response?.data;
      if (status === 400) setQuestionsError("Invalid exam selection.");
      else if (status === 403 && (payload?.error === "SEB_REQUIRED" || payload === "SEB_REQUIRED")) {
        setQuestionsError("This exam must be opened with Safe Exam Browser (SEB).");
        setSebUnlocked(false);
      } else if (status === 403 && payload?.error === "SEB exam locked. Please unlock with password.") {
        setQuestionsError(payload.error);
        setSebUnlocked(false);
      } else if (status === 403) setQuestionsError("You are not allowed to view these questions.");
      else setQuestionsError(await getApiErrorMessage(err, "Failed to load questions."));
    } finally {
      setQuestionsLoading(false);
    }
  };

  useEffect(() => {
    if (!showCameraCheck) return;
    if (cameraStream) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is not supported in this browser.");
      return;
    }
    let cancelled = false;
    setCameraError(null);
    setProctoringStartError(null);
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        setCameraStream(stream);
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError("Camera access was denied.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [showCameraCheck, cameraStream]);

  useEffect(() => {
    const video = captureVideoRef.current;
    if (video && cameraStream) {
      video.srcObject = cameraStream;
      video.play().catch(() => { });
    }
    if (video && !cameraStream) {
      video.srcObject = null;
    }
  }, [cameraStream]);

  useEffect(() => {
    if (!proctoringActive || !attemptId || !cameraStream) return;
    let cancelled = false;
    const intervalMs = Math.max(5, Number(proctoringIntervalSec) || 10) * 1000;

    const captureAndUpload = async () => {
      if (cancelled || uploadInFlightRef.current) return;
      const video = captureVideoRef.current;
      if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;
      const width = 640;
      const height = Math.max(1, Math.round((video.videoHeight / video.videoWidth) * width));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, width, height);
      const imageBase64 = canvas.toDataURL("image/jpeg", 0.7);
      uploadInFlightRef.current = true;
      try {
        await api.post(`/proctoring/${attemptId}/snapshot`, { imageBase64 });
        setProctoringWarning(null);
      } catch (err) {
        const requestId = err?.response?.data?.requestId;
        const message = await getApiErrorMessage(err, "Proctoring upload failed.");
        setProctoringWarning(requestId ? `${message} (Request ${requestId})` : message);
      } finally {
        uploadInFlightRef.current = false;
      }
    };

    captureAndUpload();
    const timer = setInterval(captureAndUpload, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [proctoringActive, attemptId, cameraStream, proctoringIntervalSec]);

  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [cameraStream]);

  useEffect(() => {
    loadExams();
    loadCourses();
    setAutoSelectExamId(getExamIdFromUrl());
  }, []);

  useEffect(() => {
    if (selectedCourseId) {
      loadAssignments(selectedCourseId);
      loadCourseContent(selectedCourseId);
    } else {
      setAssignments([]);
      setContentModules([]);
    }
  }, [selectedCourseId]);

  useEffect(() => {
    if (!autoSelectExamId || exams.length === 0) return;
    const match = exams.find((e) => String(e.id) === String(autoSelectExamId));
    if (match) {
      handleTakeExam(match.id);
      setAutoSelectExamId(null);
    }
  }, [autoSelectExamId, exams]);

  const handleTakeExam = (examId) => {
    resetProctoringState();
    const exam = exams.find((e) => String(e.id) === String(examId)) || null;
    setSelectedExamId(examId);
    setSubmitError(null);
    setQuestionsError(null);
    setSebUnlockError(null);
    setSebUnlockPassword("");
    setSebUnlocked(false);
    setQuestions([]);
    setAnswers({});
    setAttemptId(null);

    if (!exam) return;
    const requiresSeb = exam.seb_required ?? exam.sebRequired ?? false;
    if (!requiresSeb) {
      loadQuestions(examId);
      return;
    }
    if (!isSebClient) {
      setQuestionsError("This exam must be opened with Safe Exam Browser (SEB).");
      return;
    }
  };

  const handleUnlockExam = async () => {
    if (!selectedExamId) return;
    setSebUnlocking(true);
    setSebUnlockError(null);
    try {
      await api.post(`/exams/${selectedExamId}/unlock`, { password: sebUnlockPassword });
      setSebUnlocked(true);
      setSebUnlockPassword("");
      await loadQuestions(selectedExamId);
    } catch (err) {
      const status = err?.response?.status;
      const payload = err?.response?.data;
      if (status === 403 && payload?.error === "Invalid SEB password") {
        setSebUnlockError("Invalid SEB password.");
      } else if (status === 400 && payload?.error) {
        setSebUnlockError(payload.error);
      } else {
        setSebUnlockError(payload || err.message);
      }
    } finally {
      setSebUnlocking(false);
    }
  };

  const handleStartProctoring = async () => {
    if (!attemptId) return;
    setProctoringStarting(true);
    setProctoringStartError(null);
    try {
      const res = await api.post(`/proctoring/${attemptId}/start`);
      const interval = Number(res.data?.uploadIntervalSec) || 10;
      setProctoringIntervalSec(interval);
      setShowCameraCheck(false);
      setProctoringActive(true);
      setProctoringWarning(null);
    } catch (err) {
      const msg = await getApiErrorMessage(err, "Failed to start proctoring.");
      setProctoringStartError(msg);
    } finally {
      setProctoringStarting(false);
    }
  };

  const handleCancelCamera = () => {
    resetProctoringState();
    setQuestions([]);
    setAnswers({});
    setSelectedExamId(null);
    setAttemptId(null);
  };

  const handleAnswer = (questionId, value) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: value,
    }));
  };

  const toggleMultiSelect = (questionId, optionId) => {
    setAnswers((prev) => {
      const current = Array.isArray(prev[questionId]) ? prev[questionId] : [];
      const exists = current.includes(optionId);
      const next = exists ? current.filter((item) => item !== optionId) : [...current, optionId];
      return { ...prev, [questionId]: next };
    });
  };

  const updateMatchingAnswer = (questionId, left, right) => {
    setAnswers((prev) => {
      const current = Array.isArray(prev[questionId]) ? [...prev[questionId]] : [];
      const idx = current.findIndex((pair) => pair.left === left);
      if (idx >= 0) current[idx] = { left, right };
      else current.push({ left, right });
      return { ...prev, [questionId]: current };
    });
  };

  const handleHotspotClick = (questionId, event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.round(event.clientX - rect.left);
    const y = Math.round(event.clientY - rect.top);
    handleAnswer(questionId, { x, y });
  };

  const handleFileUpload = async (questionId, file) => {
    if (!file) return;
    setUploadErrors((prev) => ({ ...prev, [questionId]: null }));
    setUploadingQuestionIds((prev) => [...prev, questionId]);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await api.post("/uploads", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      handleAnswer(questionId, res.data);
    } catch (err) {
      const msg = await getApiErrorMessage(err, "Upload failed.");
      setUploadErrors((prev) => ({ ...prev, [questionId]: msg }));
    } finally {
      setUploadingQuestionIds((prev) => prev.filter((id) => id !== questionId));
    }
  };

  const handleAssignmentFileChange = (assignmentId, file) => {
    setAssignmentUploads((prev) => ({ ...prev, [assignmentId]: file }));
    setAssignmentUploadErrors((prev) => ({ ...prev, [assignmentId]: null }));
  };

  const submitAssignment = async (assignmentId) => {
    const file = assignmentUploads[assignmentId];
    if (!file) {
      setAssignmentUploadErrors((prev) => ({
        ...prev,
        [assignmentId]: "Please select a PDF file.",
      }));
      return;
    }
    setAssignmentUploadingIds((prev) => [...prev, assignmentId]);
    setAssignmentUploadErrors((prev) => ({ ...prev, [assignmentId]: null }));
    try {
      const formData = new FormData();
      formData.append("file", file);
      await api.post(`/assignments/${assignmentId}/submissions`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setAssignmentUploads((prev) => ({ ...prev, [assignmentId]: null }));
      await loadAssignments(selectedCourseId);
    } catch (err) {
      const status = err?.response?.status;
      const payload = err?.response?.data;
      if (status === 409 && payload?.error === "Already submitted") {
        setAssignmentUploadErrors((prev) => ({
          ...prev,
          [assignmentId]: "Already submitted.",
        }));
        await loadAssignments(selectedCourseId);
      } else {
        const msg = await getApiErrorMessage(err, "Upload failed.");
        setAssignmentUploadErrors((prev) => ({ ...prev, [assignmentId]: msg }));
      }
    } finally {
      setAssignmentUploadingIds((prev) => prev.filter((id) => id !== assignmentId));
    }
  };

  const moveOrderingItem = (questionId, index, direction, fallbackItems) => {
    const current = Array.isArray(answers[questionId])
      ? answers[questionId]
      : Array.isArray(fallbackItems)
        ? fallbackItems
        : [];
    const swapIndex = index + direction;
    if (swapIndex < 0 || swapIndex >= current.length) return;
    const next = [...current];
    [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
    setAnswers((prev) => ({
      ...prev,
      [questionId]: next,
    }));
  };

  const submitExam = async () => {
    if (!selectedExamId || questions.length === 0) return;
    const unansweredCount = questions.filter((q) => {
      const value = answers[q.id];
      if (Array.isArray(value)) return value.length === 0;
      return value === undefined || value === null || value === "";
    }).length;
    if (unansweredCount > 0) {
      const confirmSubmit = window.confirm(
        "Some questions are unanswered. Submit anyway?"
      );
      if (!confirmSubmit) return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const payload = {
        examId: selectedExamId,
        attemptId: attemptId ?? undefined,
        answers: questions.map((q) => ({
          questionId: q.id,
          answer: answers[q.id] ?? null,
        })),
      };
      await api.post("/submissions", payload);
      alert("Exam submitted");
      resetProctoringState();
      setSubmittedExamIds((prev) =>
        prev.includes(selectedExamId) ? prev : [...prev, selectedExamId]
      );
      setAnswers({});
      setQuestions([]);
      setSelectedExamId(null);
      setSebUnlocked(false);
      setSebUnlockPassword("");
      setAttemptId(null);
    } catch (err) {
      const status = err?.response?.status;
      const payload = err?.response?.data;
      if (status === 400) setSubmitError("Invalid submission payload.");
      else if (status === 409 && payload?.error === "Already submitted") {
        setSubmitError("You have already submitted this exam.");
        setSubmittedExamIds((prev) =>
          prev.includes(selectedExamId) ? prev : [...prev, selectedExamId]
        );
      }
      else if (status === 403 && (payload?.error === "SEB_REQUIRED" || payload === "SEB_REQUIRED")) {
        setSubmitError("This exam must be opened with Safe Exam Browser (SEB).");
      } else if (status === 403 && payload?.error === "SEB exam locked. Please unlock with password.") {
        setSubmitError(payload.error);
      } else if (status === 403) setSubmitError("You are not allowed to submit this exam.");
      else setSubmitError(await getApiErrorMessage(err, "Failed to submit exam."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card panel stack-lg">
      <div className="row-between">
        <div className="pageHeader">
          <div className="h2">Overview</div>
          <div className="subtle small">Welcome back, {user?.name || user?.email || "Student"}.</div>
        </div>
        <span className="pill neutral">ID {user?.id || "—"}</span>
      </div>

      <section>
        <div className="row-between">
          <h2 className="section-title">{t("content.courses")}</h2>
        </div>
        {coursesError && <ErrorBanner message={coursesError} />}
        {coursesLoading ? (
          <div className="subtle">Loading...</div>
        ) : (
          <div className="table-wrap">
            <table className="table sticky">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Title</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {courses.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ padding: 12 }}>
                      <EmptyState
                        title={t("empty.noData")}
                        description={t("content.noCourses")}
                        role={user?.role}
                      />
                    </td>
                  </tr>
                ) : (
                  courses.map((c) => (
                    <tr key={c.id}>
                      <td>{c.id}</td>
                      <td>{c.title}</td>
                      <td>
                        <button
                          className="btn btn-ghost"
                          type="button"
                          onClick={() => setSelectedCourseId(c.id)}
                        >
                          {t("assessment.selectCourseTitle")}
                        </button>
                        <button
                          className="btn btn-secondary"
                          type="button"
                          onClick={() => navigate(`/courses/${c.id}`)}
                        >
                          {t("content.openCourse")}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <div className="row-between">
          <h2 className="section-title">{t("content.content")}</h2>
          {selectedCourseId ? (
            <span className="subtle">ID {selectedCourseId}</span>
          ) : null}
        </div>
        {contentError && <ErrorBanner message={contentError} />}
        {contentLoading ? (
          <div className="subtle">Loading...</div>
        ) : contentModules.length === 0 ? (
          <EmptyState
            title={t("empty.noData")}
            description={t("content.noModules")}
            role={user?.role}
          />
        ) : (
          <div className="stack">
            {contentModules.map((module) => (
              <div key={module.id} className="panel stack">
                <div className="row-between">
                  <div>
                    <div className="content-item__title">{module.title}</div>
                    {module.description ? (
                      <div className="subtle small">{module.description}</div>
                    ) : null}
                  </div>
                  <span className="pill neutral">{t("content.items")}: {module.items?.length || 0}</span>
                </div>
                {(module.items || []).length === 0 ? (
                  <div className="subtle small">{t("content.noContent")}</div>
                ) : (
                  <div className="stack">
                    {module.items.map((item) => (
                      <div key={item.id} className="row-between">
                        <div>
                          <div className="content-item__title">{item.title}</div>
                          <div className="subtle small">{item.type}</div>
                        </div>
                        <button
                          className="btn btn-ghost"
                          type="button"
                          onClick={() => navigate(`/courses/${selectedCourseId}`)}
                        >
                          {t("content.openCourse")}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="row-between">
          <h2 className="section-title">Exams</h2>
        </div>
        {examsError && <ErrorBanner message={examsError} />}
        {examsLoading ? (
          <div className="subtle">Loading...</div>
        ) : (
          <div className="table-wrap">
            <table className="table sticky">
              <thead>
                <tr>
                  <th>#</th>
                  <th>ID</th>
                  <th>Title</th>
                  <th>Duration</th>
                  <th>Mode</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {exams.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: 12 }}>
                      <EmptyState
                        title="No exams yet"
                        description="Exams will appear here when assigned."
                        role={user?.role}
                      />
                    </td>
                  </tr>
                ) : (
                  exams.map((e, idx) => (
                    <tr key={e.id}>
                      <td>{idx + 1}</td>
                      <td>{e.id}</td>
                      <td>{e.title || e.name}</td>
                      <td>{e.duration ?? "—"}</td>
                      <td>
                        {e.seb_required || e.sebRequired ? (
                          <span className="status warn">SEB Required</span>
                        ) : (
                          <span className="status ok">Standard</span>
                        )}
                      </td>
                      <td>
                        {submittedExamIds.includes(e.id) ? (
                          <span className="status ok">Submitted</span>
                        ) : (
                          <span className="status warn">Not submitted</span>
                        )}
                      </td>
                      <td>
                        <button
                          className="btn btn-secondary"
                          type="button"
                          onClick={() => handleTakeExam(e.id)}
                          disabled={submittedExamIds.includes(e.id)}
                        >
                          Take Exam
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <div className="row-between">
          <h2 className="section-title">Assignments</h2>
        </div>
        {coursesError && <ErrorBanner message={coursesError} />}
        <div className="row" style={{ flexWrap: "wrap" }}>
          <label className="row">
            <span className="subtle">Course</span>
            <select
              className="select"
              value={selectedCourseId ?? ""}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              disabled={coursesLoading}
            >
              <option value="" disabled>
                Select course
              </option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        {assignmentsError && <ErrorBanner message={assignmentsError} />}
        {assignmentsLoading ? (
          <div className="subtle">Loading...</div>
        ) : assignments.length === 0 ? (
          <EmptyState
            title="No assignments yet"
            description="Assignments will appear here when available."
            role={user?.role}
          />
        ) : (
          <div className="table-wrap">
            <table className="table sticky">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th>Upload</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {assignments.map((a) => (
                  <tr key={a.id}>
                    <td>{a.title}</td>
                    <td>{a.dueAt ? new Date(a.dueAt).toLocaleString() : "—"}</td>
                    <td>
                      {a.submitted ? (
                        <span className="status ok">Submitted</span>
                      ) : (
                        <span className="status warn">Not submitted</span>
                      )}
                    </td>
                    <td>
                      <input
                        className="input"
                        type="file"
                        accept="application/pdf"
                        onChange={(e) => handleAssignmentFileChange(a.id, e.target.files?.[0] || null)}
                        disabled={a.submitted || assignmentUploadingIds.includes(a.id)}
                      />
                      {assignmentUploadErrors[a.id] && (
                        <div className="notice error small">{assignmentUploadErrors[a.id]}</div>
                      )}
                    </td>
                    <td>
                      <button
                        className="btn btn-secondary"
                        type="button"
                        onClick={() => submitAssignment(a.id)}
                        disabled={a.submitted || assignmentUploadingIds.includes(a.id)}
                      >
                        {assignmentUploadingIds.includes(a.id) ? "Uploading..." : "Submit PDF"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <div className="row-between">
          <h2 className="section-title">Questions</h2>
          {selectedExam && (
            <span className="subtle">
              Exam: {selectedExam.title || selectedExam.name} (ID {selectedExam.id})
            </span>
          )}
        </div>
        {questionsError && questionsError.includes("Safe Exam Browser") ? (
          <div className="card panel stack" style={{ background: "var(--warn-bg)", borderColor: "var(--warn)" }}>
            <div style={{ fontWeight: 600, fontSize: "18px" }}>
              🔒 Bu sınav Safe Exam Browser (SEB) ile açılmalıdır
            </div>
            <div className="subtle" style={{ marginTop: 8 }}>
              This exam requires Safe Exam Browser. Please follow these steps:
            </div>
            <ol style={{ paddingLeft: 20, marginTop: 12, lineHeight: 1.8 }}>
              <li>Download the SEB configuration file using the button below</li>
              <li>Open the downloaded .seb file (Safe Exam Browser will launch automatically)</li>
              <li>Return to this page and click "Take Exam" again</li>
            </ol>
            <div style={{ marginTop: 16, display: "flex", gap: 12 }}>
              <button
                className="btn btn-primary"
                type="button"
                onClick={async () => {
                  try {
                    console.log('SEB Config indiriliyor, Exam ID:', selectedExamId);

                    // Use existing api client with blob response type
                    const res = await api.get(`/exams/${selectedExamId}/seb-config`, {
                      responseType: 'blob'
                    });

                    console.log('Response alındı, blob oluşturuluyor...');

                    if (!res.data) {
                      throw new Error('Dosya içeriği boş');
                    }

                    // Create blob URL
                    const blob = new Blob([res.data], { type: 'application/octet-stream' });
                    const url = window.URL.createObjectURL(blob);

                    // Create download link
                    const a = document.createElement("a");
                    a.style.display = 'none';
                    a.href = url;
                    a.download = `Exam_${selectedExamId}.seb`;

                    // Trigger download
                    document.body.appendChild(a);
                    a.click();

                    // Cleanup
                    setTimeout(() => {
                      document.body.removeChild(a);
                      window.URL.revokeObjectURL(url);
                    }, 100);

                    console.log('✅ SEB config başarıyla indirildi');
                    alert('✅ SEB config dosyası indirildi! İndirilenler klasörünü kontrol edin.');

                  } catch (err) {
                    console.error('❌ SEB config indirme hatası:', err);
                    const errorMsg = err.response?.data?.error || err.message || 'Bilinmeyen hata';
                    alert(`❌ SEB config indirilemedi: ${errorMsg}\n\nLütfen tekrar deneyin veya sistem yöneticisine başvurun.`);
                  }
                }}
              >
                📥 SEB Config indir (.seb)
              </button>
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => {
                  setQuestionsError(null);
                  loadQuestions(selectedExamId);
                }}
              >
                Tekrar dene
              </button>
            </div>
          </div>
        ) : questionsError ? (
          <ErrorBanner message={questionsError} />
        ) : null}
        {proctoringWarning && (
          <div className="notice warn small" style={{ marginBottom: 8 }}>
            {proctoringWarning}
          </div>
        )}
        {selectedExamId ? (
          <>
            {questionsLoading ? (
              <div className="subtle">Loading...</div>
            ) : selectedExamSebRequired && isSebClient && !sebUnlocked ? (
              <div className="card panel stack">
                <div style={{ fontWeight: 600 }}>Unlock SEB Exam</div>
                <div className="subtle">
                  Enter the SEB password provided by your instructor to unlock this exam.
                </div>
                {sebUnlockError && <ErrorBanner message={sebUnlockError} />}
                <div className="stack" style={{ maxWidth: 360 }}>
                  <input
                    className="input"
                    type="password"
                    placeholder="SEB password"
                    value={sebUnlockPassword}
                    onChange={(e) => setSebUnlockPassword(e.target.value)}
                  />
                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={handleUnlockExam}
                    disabled={sebUnlocking || !sebUnlockPassword}
                  >
                    {sebUnlocking ? "Unlocking..." : "Unlock"}
                  </button>
                </div>
              </div>
            ) : questions.length === 0 ? (
              <EmptyState
                title="No questions yet"
                description="Questions will appear once the exam is ready."
                role={user?.role}
              />
            ) : (
              <div className="card panel stack">
                {questions.map((q, idx) => (
                  <div key={q.id} style={{ borderBottom: "1px solid var(--border)", paddingBottom: 12 }}>
                    <div style={{ fontWeight: 600, marginBottom: 8 }}>
                      {idx + 1}. {q.prompt || q.questionText}
                    </div>
                    <div className="stack">
                      {(() => {
                        const options =
                          Array.isArray(q.data?.options) && q.data.options.length
                            ? q.data.options
                            : [
                              { id: "A", text: q.optionA },
                              { id: "B", text: q.optionB },
                              { id: "C", text: q.optionC },
                              { id: "D", text: q.optionD },
                            ].filter((opt) => opt.text);
                        const orderingItems =
                          Array.isArray(q.data?.items) && q.data.items.length
                            ? q.data.items
                            : Array.isArray(q.orderingItems)
                              ? q.orderingItems
                              : [];
                        const matchingPairs = Array.isArray(q.data?.pairs) ? q.data.pairs : [];
                        const matchingRights = [...new Set(matchingPairs.map((pair) => pair.right))];

                        if (q.type === "ORDERING") {
                          return orderingItems.length ? (
                            <div className="stack">
                              {(Array.isArray(answers[q.id]) ? answers[q.id] : orderingItems).map(
                                (item, idx) => (
                                  <div key={`${q.id}-${idx}`} className="row">
                                    <span style={{ flex: 1 }}>{item}</span>
                                    <button
                                      className="btn btn-secondary"
                                      type="button"
                                      onClick={() => moveOrderingItem(q.id, idx, -1, orderingItems)}
                                      disabled={idx === 0}
                                    >
                                      Up
                                    </button>
                                    <button
                                      className="btn btn-secondary"
                                      type="button"
                                      onClick={() => moveOrderingItem(q.id, idx, 1, orderingItems)}
                                      disabled={
                                        idx ===
                                        (Array.isArray(answers[q.id]) ? answers[q.id] : orderingItems).length - 1
                                      }
                                    >
                                      Down
                                    </button>
                                  </div>
                                )
                              )}
                            </div>
                          ) : (
                            <EmptyState title="No ordering items" description="This question has no items." role={user?.role} />
                          );
                        }

                        if (q.type === "MULTI_SELECT") {
                          return options.map((opt) => (
                            <label key={opt.id} className="row">
                              <input
                                type="checkbox"
                                checked={Array.isArray(answers[q.id]) && answers[q.id].includes(opt.id)}
                                onChange={() => toggleMultiSelect(q.id, opt.id)}
                              />
                              <span>{opt.text}</span>
                            </label>
                          ));
                        }

                        if (q.type === "TRUE_FALSE") {
                          return ["TRUE", "FALSE"].map((opt) => (
                            <label key={opt} className="row">
                              <input
                                type="radio"
                                name={`q-${q.id}`}
                                value={opt}
                                checked={answers[q.id] === opt}
                                onChange={() => handleAnswer(q.id, opt)}
                              />
                              <span>{opt === "TRUE" ? "True" : "False"}</span>
                            </label>
                          ));
                        }

                        if (q.type === "FILL_BLANK") {
                          return (
                            <input
                              className="input"
                              type="text"
                              value={answers[q.id] ?? ""}
                              onChange={(e) => handleAnswer(q.id, e.target.value)}
                              placeholder="Type your answer"
                            />
                          );
                        }

                        if (q.type === "MATCHING") {
                          return matchingPairs.length ? (
                            <div className="stack">
                              {matchingPairs.map((pair, idx) => {
                                const existing = Array.isArray(answers[q.id])
                                  ? answers[q.id].find((p) => p.left === pair.left)
                                  : null;
                                return (
                                  <div key={`${q.id}-match-${idx}`} className="row">
                                    <span style={{ flex: 1 }}>{pair.left}</span>
                                    <select
                                      className="select"
                                      value={existing?.right ?? ""}
                                      onChange={(e) => updateMatchingAnswer(q.id, pair.left, e.target.value)}
                                    >
                                      <option value="">Select</option>
                                      {matchingRights.map((right) => (
                                        <option key={right} value={right}>
                                          {right}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <EmptyState title="No matching pairs" description="This question has no pairs." role={user?.role} />
                          );
                        }

                        if (q.type === "SHORT_ANSWER" || q.type === "LONG_ANSWER") {
                          return (
                            <textarea
                              className="input"
                              rows={q.type === "LONG_ANSWER" ? 5 : 3}
                              value={answers[q.id] ?? ""}
                              onChange={(e) => handleAnswer(q.id, e.target.value)}
                              placeholder="Type your response"
                            />
                          );
                        }

                        if (q.type === "FILE_UPLOAD") {
                          return (
                            <div className="stack">
                              <input
                                type="file"
                                onChange={(e) => handleFileUpload(q.id, e.target.files?.[0])}
                              />
                              {uploadingQuestionIds.includes(q.id) ? (
                                <div className="subtle">Uploading...</div>
                              ) : null}
                              {answers[q.id]?.url ? (
                                <a href={answers[q.id].url} target="_blank" rel="noreferrer">
                                  Uploaded file
                                </a>
                              ) : null}
                              {uploadErrors[q.id] ? <ErrorBanner message={uploadErrors[q.id]} /> : null}
                            </div>
                          );
                        }

                        if (q.type === "CALCULATION" || q.type === "NUMERIC") {
                          return (
                            <div className="stack">
                              {q.data?.formula ? <div className="subtle">{q.data.formula}</div> : null}
                              <input
                                className="input"
                                type="number"
                                value={answers[q.id] ?? ""}
                                onChange={(e) => handleAnswer(q.id, e.target.value)}
                              />
                            </div>
                          );
                        }

                        if (q.type === "HOTSPOT") {
                          return q.data?.imageUrl ? (
                            <div className="stack">
                              <img
                                src={q.data.imageUrl}
                                alt="Hotspot"
                                style={{ maxWidth: "100%", borderRadius: 8, cursor: "crosshair" }}
                                onClick={(event) => handleHotspotClick(q.id, event)}
                              />
                              {answers[q.id]?.x !== undefined ? (
                                <div className="subtle">
                                  Selected: ({answers[q.id].x}, {answers[q.id].y})
                                </div>
                              ) : null}
                            </div>
                          ) : (
                            <EmptyState title="No hotspot image" description="This question has no image." role={user?.role} />
                          );
                        }

                        if (q.type === "CODE_EXECUTION") {
                          return (
                            <div className="stack">
                              {q.data?.language ? (
                                <div className="subtle">Language: {q.data.language}</div>
                              ) : null}
                              <textarea
                                className="input"
                                rows={6}
                                value={answers[q.id] ?? ""}
                                onChange={(e) => handleAnswer(q.id, e.target.value)}
                                placeholder="Write your code here"
                              />
                              <div className="subtle">Code execution is graded manually.</div>
                            </div>
                          );
                        }

                        if (q.type === "DATE") {
                          return (
                            <input
                              className="input"
                              type="date"
                              value={answers[q.id] ?? ""}
                              onChange={(e) => handleAnswer(q.id, e.target.value)}
                            />
                          );
                        }

                        if (q.type === "SCALE") {
                          const min = Number.isFinite(q.data?.min) ? q.data.min : 1;
                          const max = Number.isFinite(q.data?.max) ? q.data.max : 5;
                          return (
                            <div className="stack">
                              <input
                                type="range"
                                min={min}
                                max={max}
                                value={answers[q.id] ?? min}
                                onChange={(e) => handleAnswer(q.id, Number(e.target.value))}
                              />
                              <div className="subtle">Selected: {answers[q.id] ?? min}</div>
                            </div>
                          );
                        }

                        return options.map((opt) => (
                          <label key={opt.id} className="row">
                            <input
                              type="radio"
                              name={`q-${q.id}`}
                              value={opt.id}
                              checked={answers[q.id] === opt.id}
                              onChange={() => handleAnswer(q.id, opt.id)}
                            />
                            <span>{opt.text}</span>
                          </label>
                        ));
                      })()}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="row" style={{ marginTop: 12 }}>
              <button
                className="btn btn-primary"
                type="button"
                onClick={submitExam}
                disabled={submitting || questions.length === 0 || submittedExamIds.includes(selectedExamId)}
              >
                {submitting ? "Submitting..." : "Submit Exam"}
              </button>
              {submitError && <ErrorBanner message={submitError} />}
            </div>
          </>
        ) : (
          <EmptyState title="Select an exam" description="Choose an exam to begin." role={user?.role} />
        )}
      </section>
      <CameraCheckModal
        open={showCameraCheck}
        stream={cameraStream}
        error={cameraError || proctoringStartError}
        onContinue={handleStartProctoring}
        onCancel={handleCancelCamera}
        loading={proctoringStarting}
      />
      <video ref={captureVideoRef} muted playsInline style={{ display: "none" }} />
    </div>
  );
}
