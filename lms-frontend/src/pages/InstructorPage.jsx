import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ErrorBanner from "../components/ErrorBanner.jsx";
import ImportExportModal from "../components/ImportExportModal.jsx";
import EmptyState from "../components/EmptyState.jsx";
import CollapsibleSection from "../components/CollapsibleSection.jsx";
import ContextHeader from "../components/ContextHeader.jsx";
import { useToast } from "../components/Toast.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import api from "../lib/api";
import downloadJson from "../lib/downloadJson";
import AppShell from "../components/AppShell.jsx";
import { isReadOnlyRole, normalizeRole } from "../lib/roles.js";
import useConfirm from "../hooks/useConfirm.jsx";
import { getApiErrorMessage } from "../lib/apiError.js";
import "./InstructorPage.css";

export default function InstructorPage() {
  const { t } = useTranslation();
  return (
    <AppShell title={t("instructor.dashboardTitle", "Eğitmen Paneli")}>
      <InstructorDashboard />
    </AppShell>
  );
}

function InstructorDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const normalizedRole = normalizeRole(user?.role);
  const isReadOnly = isReadOnlyRole(normalizedRole);
  const { confirm, ConfirmUI } = useConfirm();
  const toast = useToast();

  // Form visibility state (collapsed by default for cleaner UX)
  const [showCreateExamForm, setShowCreateExamForm] = useState(false);
  const [showCreateQuestionForm, setShowCreateQuestionForm] = useState(false);
  const [showCreateAssignmentForm, setShowCreateAssignmentForm] = useState(false);
  const [showExamPreview, setShowExamPreview] = useState(false);

  const [courses, setCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState(null);

  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const selectedCourse = useMemo(
    () => courses.find((c) => String(c.id) === String(selectedCourseId)) || null,
    [courses, selectedCourseId]
  );

  const [exams, setExams] = useState([]);
  const [examsLoading, setExamsLoading] = useState(false);
  const [examsError, setExamsError] = useState(null);
  const [deletingExamId, setDeletingExamId] = useState(null);
  const [examSearch, setExamSearch] = useState("");

  const [selectedExamId, setSelectedExamId] = useState(null);
  const selectedExam = useMemo(
    () => exams.find((e) => String(e.id) === String(selectedExamId)) || null,
    [exams, selectedExamId]
  );

  const [questions, setQuestions] = useState([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionsError, setQuestionsError] = useState(null);
  const [info, setInfo] = useState(null);
  const [questionCategories, setQuestionCategories] = useState([]);
  const [questionTags, setQuestionTags] = useState([]);
  const [blueprintSections, setBlueprintSections] = useState([]);
  const [blueprintLoading, setBlueprintLoading] = useState(false);
  const [blueprintError, setBlueprintError] = useState(null);
  const [savingBlueprint, setSavingBlueprint] = useState(false);
  const [lastLoadedAt, setLastLoadedAt] = useState(null);
  const [lastFailure, setLastFailure] = useState(null);

  const [assignments, setAssignments] = useState([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [assignmentsError, setAssignmentsError] = useState(null);
  const [creatingAssignment, setCreatingAssignment] = useState(false);
  const [assignmentForm, setAssignmentForm] = useState({
    title: "",
    description: "",
    dueAt: "",
  });
  const [selectedAssignmentId, setSelectedAssignmentId] = useState(null);
  const [assignmentSubmissions, setAssignmentSubmissions] = useState([]);
  const [assignmentSubmissionsLoading, setAssignmentSubmissionsLoading] = useState(false);
  const [assignmentSubmissionsError, setAssignmentSubmissionsError] = useState(null);

  const [creatingExam, setCreatingExam] = useState(false);
  const [creatingQuestion, setCreatingQuestion] = useState(false);
  const [sebResetPassword, setSebResetPassword] = useState("");
  const [sebResetting, setSebResetting] = useState(false);
  const [examForm, setExamForm] = useState({
    title: "",
    duration: 60,
    sebRequired: false,
    sebPassword: "",
  });
  const [questionForm, setQuestionForm] = useState({
    questionText: "",
    questionType: "MCQ",
    points: 1,
    optionA: "",
    optionB: "",
    optionC: "",
    optionD: "",
    correctOption: "A",
    multiCorrect: [],
    tfCorrect: "TRUE",
    blankAnswer: "",
    orderingItemsText: "",
    matchingPairsText: "",
    calculationFormula: "",
    calculationAnswer: "",
    calculationTolerance: "0",
    hotspotImageUrl: "",
    hotspotAreasText: "",
    codeLanguage: "javascript",
    fileAccept: "",
    fileMaxSizeMb: "5",
    scaleMin: "1",
    scaleMax: "5",
    rubricCriteriaText: "",
    categoryIds: [],
    tagIds: [],
  });
  const [importExportOpen, setImportExportOpen] = useState(false);

  // Pool preview and assemble state
  const [poolPreview, setPoolPreview] = useState(null);
  const [poolPreviewLoading, setPoolPreviewLoading] = useState(false);
  const [assembleResult, setAssembleResult] = useState(null);
  const [assembleLoading, setAssembleLoading] = useState(false);
  const [assembleSeed, setAssembleSeed] = useState("");

  // Exam attempts/results state
  const [examAttempts, setExamAttempts] = useState([]);
  const [attemptsLoading, setAttemptsLoading] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Normalize backend snake_case question payloads into stable UI shape (tolerate legacy camelCase)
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
    blankAnswer: q.blank_answer ?? q.blankAnswer ?? "",
    orderingItems: q.ordering_items ?? q.orderingItems ?? [],
    categoryIds: q.categoryIds ?? [],
    tagIds: q.tagIds ?? [],
    rubricId: q.rubricId ?? null,
  });

  const validateQuestionForm = (form) => {
    const qText = form.questionText.trim();
    const type = form.questionType;
    const points = Number(form.points);
    const a = form.optionA.trim();
    const b = form.optionB.trim();
    const c = form.optionC.trim();
    const d = form.optionD.trim();
    const correct = form.correctOption.trim().toUpperCase();
    const tfCorrect = form.tfCorrect === "TRUE";
    const blankAnswer = form.blankAnswer.trim();
    const multiCorrect = Array.isArray(form.multiCorrect) ? form.multiCorrect : [];
    const orderingItems = form.orderingItemsText
      .split(/\r?\n|,/)
      .map((item) => item.trim())
      .filter(Boolean);
    const matchingPairs = form.matchingPairsText
      .split(/\r?\n/)
      .map((line) => line.split("=>").map((part) => part.trim()))
      .filter((parts) => parts.length === 2 && parts[0] && parts[1])
      .map(([left, right]) => ({ left, right }));
    const hotspotAreas = form.hotspotAreasText
      .split(/\r?\n/)
      .map((line) => line.split(",").map((part) => part.trim()))
      .filter((parts) => parts.length === 4)
      .map(([x, y, width, height]) => ({
        x: Number(x),
        y: Number(y),
        width: Number(width),
        height: Number(height),
      }))
      .filter((area) => Object.values(area).every((val) => Number.isFinite(val)));

    if (!qText) return { ok: false, error: "Question text is required." };
    if (!Number.isFinite(points) || points <= 0) {
      return { ok: false, error: "Points must be a positive number." };
    }

    if (type === "ORDERING") {
      if (orderingItems.length < 2) {
        return { ok: false, error: "Ordering items must have at least 2 entries." };
      }
      return {
        ok: true,
        data: {
          question_text: qText,
          question_type: "ORDERING",
          points,
          data: { items: orderingItems },
          ordering_items: orderingItems,
        },
      };
    }
    if (type === "FILL_BLANK") {
      if (!blankAnswer) return { ok: false, error: "Blank answer is required." };
      return {
        ok: true,
        data: {
          question_text: qText,
          question_type: "FILL_BLANK",
          points,
          data: { blanks: [blankAnswer] },
          blank_answer: blankAnswer,
        },
      };
    }
    if (type === "TRUE_FALSE") {
      return {
        ok: true,
        data: {
          question_text: qText,
          question_type: "TRUE_FALSE",
          points,
          data: { correct: tfCorrect },
          tf_correct: tfCorrect,
        },
      };
    }
    if (type === "MATCHING") {
      if (matchingPairs.length < 1) return { ok: false, error: "At least one matching pair is required." };
      return {
        ok: true,
        data: {
          question_text: qText,
          question_type: "MATCHING",
          points,
          data: { pairs: matchingPairs },
        },
      };
    }
    if (type === "MULTI_SELECT") {
      if (!a || !b) return { ok: false, error: "At least two options are required." };
      if (multiCorrect.length === 0) return { ok: false, error: "Select at least one correct option." };
      return {
        ok: true,
        data: {
          question_text: qText,
          question_type: "MULTI_SELECT",
          points,
          data: {
            options: [
              { id: "A", text: a },
              { id: "B", text: b },
              c ? { id: "C", text: c } : null,
              d ? { id: "D", text: d } : null,
            ].filter(Boolean),
            correct: multiCorrect,
          },
        },
      };
    }
    if (type === "SHORT_ANSWER" || type === "LONG_ANSWER") {
      return {
        ok: true,
        data: {
          question_text: qText,
          question_type: type,
          points,
          data: {},
        },
      };
    }
    if (type === "FILE_UPLOAD") {
      return {
        ok: true,
        data: {
          question_text: qText,
          question_type: "FILE_UPLOAD",
          points,
          data: {
            accept: form.fileAccept
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean),
            maxSizeMb: Number(form.fileMaxSizeMb) || 5,
          },
        },
      };
    }
    if (type === "CALCULATION" || type === "NUMERIC") {
      const answer = Number(form.calculationAnswer);
      if (!Number.isFinite(answer)) return { ok: false, error: "Calculation answer must be numeric." };
      return {
        ok: true,
        data: {
          question_text: qText,
          question_type: type,
          points,
          data: {
            formula: form.calculationFormula.trim(),
            answer,
            tolerance: Number(form.calculationTolerance) || 0,
          },
        },
      };
    }
    if (type === "HOTSPOT") {
      if (!form.hotspotImageUrl.trim()) return { ok: false, error: "Hotspot image URL is required." };
      if (hotspotAreas.length < 1) return { ok: false, error: "Add at least one hotspot area." };
      return {
        ok: true,
        data: {
          question_text: qText,
          question_type: "HOTSPOT",
          points,
          data: {
            imageUrl: form.hotspotImageUrl.trim(),
            areas: hotspotAreas,
          },
        },
      };
    }
    if (type === "CODE_EXECUTION") {
      return {
        ok: true,
        data: {
          question_text: qText,
          question_type: "CODE_EXECUTION",
          points,
          data: { language: form.codeLanguage.trim() || "plaintext" },
        },
      };
    }
    if (type === "DATE") {
      return {
        ok: true,
        data: {
          question_text: qText,
          question_type: "DATE",
          points,
          data: {},
        },
      };
    }
    if (type === "SCALE") {
      const min = Number(form.scaleMin);
      const max = Number(form.scaleMax);
      if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) {
        return { ok: false, error: "Scale range is invalid." };
      }
      return {
        ok: true,
        data: {
          question_text: qText,
          question_type: "SCALE",
          points,
          data: { min, max },
        },
      };
    }

    if (!a || !b || !c || !d) return { ok: false, error: "All options (A-D) are required." };
    if (!correct) return { ok: false, error: "Correct answer is required." };
    if (!["A", "B", "C", "D"].includes(correct)) {
      return { ok: false, error: "Correct answer must be one of A, B, C, or D." };
    }
    return {
      ok: true,
      data: {
        question_text: qText,
        question_type: "MCQ",
        points,
        option_a: a,
        option_b: b,
        option_c: c,
        option_d: d,
        correct_answer: correct,
        data: {
          options: [
            { id: "A", text: a },
            { id: "B", text: b },
            { id: "C", text: c },
            { id: "D", text: d },
          ],
          correct,
        },
      },
    };
  };

  const toExportQuestion = (q) => {
    const type = typeof q.type === "string" ? q.type.toUpperCase() : "MCQ";
    const base = {
      question_text: q.questionText,
      question_type: type,
      points: q.points ?? 1,
      data: q.data ?? {},
      categoryIds: q.categoryIds ?? [],
      tagIds: q.tagIds ?? [],
    };
    if (type === "ORDERING") {
      return {
        ...base,
        ordering_items: Array.isArray(q.orderingItems) ? q.orderingItems : [],
      };
    }
    if (type === "FILL_BLANK") {
      return {
        ...base,
        blank_answer: q.blankAnswer ?? "",
      };
    }
    if (type === "TRUE_FALSE") {
      return {
        ...base,
        tf_correct: Boolean(q.tfCorrect),
      };
    }
    if (type !== "MCQ") {
      return base;
    }
    return {
      ...base,
      option_a: q.optionA ?? "",
      option_b: q.optionB ?? "",
      option_c: q.optionC ?? "",
      option_d: q.optionD ?? "",
      correct_answer: q.correctOption ?? "",
    };
  };


  const loadCourses = async () => {
    setCoursesLoading(true);
    setCoursesError(null);
    try {
      const res = await api.get("/courses");
      const allCourses = res.data || [];

      // Admin sees all courses; Instructor sees only their courses
      let mine;
      if (normalizedRole === "ADMIN") {
        mine = allCourses;
      } else {
        mine = allCourses.filter((c) => {
          const instId = c.instructor?.id ?? c.instructorId;
          return user?.id && String(instId) === String(user.id);
        });
      }

      setCourses(mine);
      if (mine.length && !selectedCourseId) {
        setSelectedCourseId(mine[0].id);
      }
      setLastLoadedAt(new Date());
      setLastFailure(null);
    } catch (err) {
      setCoursesError(await getApiErrorMessage(err, "Failed to load courses."));
      setLastFailure({ path: "/courses", status: err?.response?.status });
    } finally {
      setCoursesLoading(false);
    }
  };

  const loadQuestionMeta = async () => {
    try {
      const [catsRes, tagsRes] = await Promise.all([
        api.get("/question-meta/categories"),
        api.get("/question-meta/tags"),
      ]);
      setQuestionCategories(catsRes.data || []);
      setQuestionTags(tagsRes.data || []);
      setLastLoadedAt(new Date());
    } catch (err) {
      // Optional metadata; ignore errors.
    }
  };

  const loadExams = async (courseId) => {
    if (!courseId) return;
    setExamsLoading(true);
    setExamsError(null);
    try {
      let res;
      try {
        res = await api.get(`/exams?courseId=${courseId}`);
      } catch {
        res = await api.get("/exams");
      }
      const list = res.data || [];
      const filtered = list.filter((e) => {
        const courseFromObj = e.course?.id ?? e.courseId;
        return String(courseFromObj) === String(courseId);
      });
      const normalized = filtered.map((e) => ({
        id: e.id,
        title: e.title || e.name,
        duration: e.duration,
        seb_required: e.seb_required ?? e.sebRequired ?? false,
        courseId: e.course?.id ?? e.courseId,
        courseTitle: e.course?.title,
        raw: e,
      }));
      setExams(normalized);
      if (normalized.length && !selectedExamId) {
        setSelectedExamId(normalized[0].id);
      }
      setLastLoadedAt(new Date());
      setLastFailure(null);
    } catch (err) {
      setExamsError(await getApiErrorMessage(err, "Failed to load exams."));
      setLastFailure({ path: "/exams", status: err?.response?.status });
    } finally {
      setExamsLoading(false);
    }
  };

  const loadQuestions = async (examId) => {
    if (!examId) return;
    setQuestionsLoading(true);
    setQuestionsError(null);
    try {
      let res;
      try {
        res = await api.get(`/questions?examId=${examId}`);
      } catch {
        res = await api.get("/questions");
      }
      const list = res.data || [];
      const normalized = list.map((q) => normalizeQuestion(q));
      const filtered = normalized.filter((q) => String(q.examId) === String(examId));
      setQuestions(filtered);
      setLastLoadedAt(new Date());
      setLastFailure(null);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 403) setQuestionsError("You are not allowed to view these questions.");
      else setQuestionsError(await getApiErrorMessage(err, "Failed to load questions."));
      setLastFailure({ path: "/questions", status });
    } finally {
      setQuestionsLoading(false);
    }
  };

  const loadBlueprint = async (examId) => {
    if (!examId) return;
    setBlueprintLoading(true);
    setBlueprintError(null);
    try {
      const res = await api.get(`/exams/${examId}/blueprint`);
      const sections = res.data?.sections || [];
      const normalized = sections.map((section) => ({
        id: section.id,
        mode: section.mode ?? "FIXED",
        count: section.count ?? 0,
        categoryId: section.categoryId ?? "",
        tagId: section.tagId ?? "",
        difficulty: section.difficulty ?? "",
        questionIdsText: Array.isArray(section.questions)
          ? section.questions.map((q) => q.questionId).join(", ")
          : "",
      }));
      setBlueprintSections(normalized);
      setLastLoadedAt(new Date());
      setLastFailure(null);
    } catch (err) {
      setBlueprintError(await getApiErrorMessage(err, "Failed to fetch blueprint."));
      setLastFailure({ path: `/exams/${examId}/blueprint`, status: err?.response?.status });
    } finally {
      setBlueprintLoading(false);
    }
  };

  const saveBlueprint = async () => {
    if (!selectedExamId) return;
    setSavingBlueprint(true);
    setBlueprintError(null);
    try {
      const sectionsPayload = blueprintSections.map((section) => ({
        mode: section.mode,
        count: Number(section.count) || 0,
        categoryId: section.categoryId || null,
        tagId: section.tagId || null,
        difficulty: section.difficulty ? Number(section.difficulty) : null,
        questionIds:
          section.mode === "FIXED"
            ? section.questionIdsText
              .split(",")
              .map((id) => id.trim())
              .filter(Boolean)
            : [],
      }));
      await api.put(`/exams/${selectedExamId}/blueprint`, { sections: sectionsPayload });
      await loadBlueprint(selectedExamId);
      setLastLoadedAt(new Date());
      setLastFailure(null);
    } catch (err) {
      setBlueprintError(await getApiErrorMessage(err, "Failed to save blueprint."));
      setLastFailure({ path: `/exams/${selectedExamId}/blueprint`, status: err?.response?.status });
    } finally {
      setSavingBlueprint(false);
    }
  };

  const loadPoolPreview = async (examId) => {
    if (!examId) return;
    setPoolPreviewLoading(true);
    try {
      const res = await api.get(`/exams/${examId}/pool-preview`);
      setPoolPreview(res.data);
    } catch (err) {
      console.error("Pool preview failed:", err);
      setPoolPreview(null);
    } finally {
      setPoolPreviewLoading(false);
    }
  };

  const assembleExam = async () => {
    if (!selectedExamId) return;
    setAssembleLoading(true);
    setAssembleResult(null);
    try {
      const seed = assembleSeed.trim() ? `?seed=${assembleSeed.trim()}` : "";
      const res = await api.post(`/exams/${selectedExamId}/assemble${seed}`);
      setAssembleResult(res.data);
      toast.success(`Assembled ${res.data.totalQuestions || 0} questions`);
    } catch (err) {
      toast.error(await getApiErrorMessage(err, "Assembly failed"));
    } finally {
      setAssembleLoading(false);
    }
  };

  const loadExamAttempts = async (examId) => {
    if (!examId) return;
    setAttemptsLoading(true);
    try {
      const res = await api.get(`/exams/${examId}/attempts`);
      setExamAttempts(res.data || []);
    } catch (err) {
      setExamAttempts([]);
    } finally {
      setAttemptsLoading(false);
    }
  };

  const exportAttemptsCsv = async () => {
    if (!selectedExamId) return;
    setExportingCsv(true);
    try {
      const res = await api.get(`/exams/${selectedExamId}/attempts/export.csv`, {
        responseType: "blob",
      });
      const blob = new Blob([res.data], { type: "text/csv" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `exam_${selectedExamId}_attempts.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("CSV exported");
    } catch (err) {
      toast.error(await getApiErrorMessage(err, "Export failed"));
    } finally {
      setExportingCsv(false);
    }
  };

  const loadAssignments = async (courseId) => {
    if (!courseId) return;
    setAssignmentsLoading(true);
    setAssignmentsError(null);
    try {
      const res = await api.get(`/assignments?courseId=${courseId}`);
      setAssignments(res.data || []);
      setSelectedAssignmentId(null);
      setAssignmentSubmissions([]);
    } catch (err) {
      setAssignmentsError(await getApiErrorMessage(err, "Failed to load assignments."));
    } finally {
      setAssignmentsLoading(false);
    }
  };


  const loadAssignmentSubmissions = async (assignmentId) => {
    if (!assignmentId) return;
    setAssignmentSubmissionsLoading(true);
    setAssignmentSubmissionsError(null);
    try {
      const res = await api.get(`/assignments/${assignmentId}/submissions`);
      setAssignmentSubmissions(res.data || []);
    } catch (err) {
      setAssignmentSubmissionsError(
        await getApiErrorMessage(err, "Failed to load submissions.")
      );
    } finally {
      setAssignmentSubmissionsLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
    loadQuestionMeta();
  }, []);

  useEffect(() => {
    if (selectedCourseId) {
      loadExams(selectedCourseId);
      loadAssignments(selectedCourseId);
    } else {
      setExams([]);
      setSelectedExamId(null);
      setAssignments([]);
      setSelectedAssignmentId(null);
      setAssignmentSubmissions([]);
    }
  }, [selectedCourseId]);

  useEffect(() => {
    if (selectedExamId) {
      loadQuestions(selectedExamId);
      loadBlueprint(selectedExamId);
      loadPoolPreview(selectedExamId);
      loadExamAttempts(selectedExamId);
      setAssembleResult(null);
    } else {
      setQuestions([]);
      setBlueprintSections([]);
      setPoolPreview(null);
      setExamAttempts([]);
      setAssembleResult(null);
    }
  }, [selectedExamId]);

  const submitExam = async (e) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    const courseIdInt = Number(selectedCourse?.id ?? selectedCourseId);
    const durationInt = parseInt(examForm.duration, 10);
    if (!Number.isInteger(durationInt) || durationInt <= 0) {
      setExamsError("Duration must be a positive integer");
      return;
    }
    setCreatingExam(true);
    setExamsError(null);
    try {
      await api.post("/exams", {
        courseId: courseIdInt,
        title: examForm.title,
        duration: durationInt,
        seb_required: !!examForm.sebRequired,
        seb_password: examForm.sebRequired ? examForm.sebPassword : null,
      });
      setExamForm({ title: "", duration: 60, sebRequired: false, sebPassword: "" });
      await loadExams(selectedCourseId);
      // select the newest exam if returned in list (sorted asc, append last)
      setSelectedExamId(null); // force default selection in loadExams or next render
    } catch (err) {
      setExamsError(await getApiErrorMessage(err, "Failed to create exam."));
    } finally {
      setCreatingExam(false);
    }
  };

  const downloadSebConfig = async (examId) => {
    if (!examId) return;
    setExamsError(null);
    try {
      const res = await api.get(`/exams/${examId}/seb/config`, {
        responseType: "blob",
      });
      const blob = new Blob([res.data], { type: "application/octet-stream" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `exam_${examId}.seb`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setExamsError(await getApiErrorMessage(err, "Failed to download SEB config."));
    }
  };

  const submitQuestion = async (e) => {
    e.preventDefault();
    if (!selectedExamId) return;
    setQuestionsError(null);
    const validation = validateQuestionForm(questionForm);
    if (!validation.ok) {
      setQuestionsError(validation.error);
      return;
    }
    setCreatingQuestion(true);
    try {
      let rubric = null;
      if (questionForm.rubricCriteriaText.trim()) {
        try {
          const parsed = JSON.parse(questionForm.rubricCriteriaText);
          if (Array.isArray(parsed)) {
            const maxPoints = parsed.reduce(
              (sum, item) => sum + (Number(item.points) || 0),
              0
            );
            rubric = { criteria: parsed, maxPoints };
          }
        } catch {
          rubric = null;
        }
      }
      await api.post("/questions", {
        examId: selectedExamId,
        categoryIds: questionForm.categoryIds,
        tagIds: questionForm.tagIds,
        rubric,
        ...validation.data,
      });
      setQuestionForm({
        questionText: "",
        questionType: "MCQ",
        points: 1,
        optionA: "",
        optionB: "",
        optionC: "",
        optionD: "",
        correctOption: "A",
        multiCorrect: [],
        tfCorrect: "TRUE",
        blankAnswer: "",
        orderingItemsText: "",
        matchingPairsText: "",
        calculationFormula: "",
        calculationAnswer: "",
        calculationTolerance: "0",
        hotspotImageUrl: "",
        hotspotAreasText: "",
        codeLanguage: "javascript",
        fileAccept: "",
        fileMaxSizeMb: "5",
        scaleMin: "1",
        scaleMax: "5",
        rubricCriteriaText: "",
        categoryIds: [],
        tagIds: [],
      });
      setQuestionsError(null);
      await loadQuestions(selectedExamId);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 400) setQuestionsError("Validation failed while creating the question.");
      else if (status === 403) setQuestionsError("You are not allowed to create questions.");
      else if (status === 409) setQuestionsError("Exam is locked and cannot accept new questions.");
      else if (status === 500) setQuestionsError("Server error. Please try again.");
      else setQuestionsError(await getApiErrorMessage(err, "Failed to create question."));
      console.error("Create question error:", err);
    } finally {
      setCreatingQuestion(false);
    }
  };

  const deleteQuestion = async (id) => {
    if (!id) return;
    const ok = await confirm({
      title: "Delete Question",
      message: "This will permanently remove the question.",
      confirmText: "Delete",
      danger: true,
    });
    if (!ok) return;
    setQuestionsError(null);
    try {
      await api.delete(`/questions/${id}`);
      setQuestionsError(null);
      await loadQuestions(selectedExamId);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 403) setQuestionsError("You are not allowed to delete this question.");
      else if (status === 404) setQuestionsError("Question not found or already deleted.");
      else if (status === 500) setQuestionsError("Server error while deleting question.");
      else {
        setQuestionsError(await getApiErrorMessage(err, "Failed to delete question."));
      }
    }
  };

  const handleExportQuestions = async () => {
    if (!selectedExamId) {
      throw new Error("Select an exam first.");
    }
    const payload = questions.map((q) => toExportQuestion(q));
    downloadJson(`exam_${selectedExamId}_questions.json`, payload);
    return `Exported ${payload.length} questions.`;
  };

  const handleImportQuestions = async (payloads) => {
    if (!selectedExamId) {
      throw new Error("Select an exam first.");
    }
    let imported = 0;
    const failures = [];
    for (let i = 0; i < payloads.length; i += 1) {
      const payload = payloads[i];
      try {
        await api.post("/questions", {
          examId: selectedExamId,
          ...payload,
        });
        imported += 1;
      } catch (err) {
        const msg = await getApiErrorMessage(err, "Request failed");
        failures.push({
          index: i,
          title: payload.question_text,
          reason: msg,
        });
      }
    }
    await loadQuestions(selectedExamId);
    return { imported, failed: failures.length, failures };
  };

  const deleteExam = async (examId) => {
    if (!examId || deletingExamId) return;
    const ok = await confirm({
      title: "Delete Exam",
      message: "This will permanently remove the exam.",
      confirmText: "Delete",
      danger: true,
    });
    if (!ok) return;
    setDeletingExamId(examId);
    setExamsError(null);
    try {
      await api.delete(`/exams/${examId}`);
      if (String(selectedExamId) === String(examId)) {
        setSelectedExamId(null);
        setQuestions([]);
      }
      await loadExams(selectedCourseId);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 409) {
        setExamsError("This exam has submissions and cannot be deleted.");
      } else if (status === 403) {
        setExamsError("You are not allowed to delete this exam.");
      } else {
        setExamsError(await getApiErrorMessage(err, "Failed to delete exam."));
      }
    } finally {
      setDeletingExamId(null);
    }
  };

  const submitAssignment = async (e) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    const courseIdInt = Number(selectedCourseId);
    if (!Number.isInteger(courseIdInt) || courseIdInt <= 0) return;
    const dueAt = assignmentForm.dueAt ? new Date(assignmentForm.dueAt).toISOString() : null;
    setCreatingAssignment(true);
    setAssignmentsError(null);
    try {
      await api.post("/assignments", {
        courseId: courseIdInt,
        title: assignmentForm.title,
        description: assignmentForm.description,
        dueAt,
      });
      setAssignmentForm({ title: "", description: "", dueAt: "" });
      await loadAssignments(selectedCourseId);
    } catch (err) {
      setAssignmentsError(await getApiErrorMessage(err, "Failed to create assignment."));
    } finally {
      setCreatingAssignment(false);
    }
  };

  const downloadAssignmentSubmission = async (submissionId, fileName) => {
    if (!submissionId) return;
    setAssignmentSubmissionsError(null);
    try {
      const res = await api.get(`/assignment-submissions/${submissionId}/download`, {
        responseType: "blob",
      });
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName || `submission_${submissionId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setAssignmentSubmissionsError(
        await getApiErrorMessage(err, "Failed to download submission.")
      );
    }
  };

  const updateSebPassword = async () => {
    if (!selectedExamId || !sebResetPassword.trim()) return;
    setExamsError(null);
    setSebResetting(true);
    try {
      await api.patch(`/exams/${selectedExamId}/seb-password`, {
        seb_password: sebResetPassword,
      });
      setSebResetPassword("");
      alert("SEB password updated.");
    } catch (err) {
      setExamsError(await getApiErrorMessage(err, "Failed to update SEB password."));
    } finally {
      setSebResetting(false);
    }
  };

  const pingHealth = async () => {
    setCoursesError(null);
    setInfo(null);
    try {
      const res = await api.get("/health");
      if (res.data?.ok) {
        setInfo("Backend: OK");
        setLastFailure(null);
      } else {
        setCoursesError(res.data || "Health check failed");
      }
    } catch (err) {
      setCoursesError(await getApiErrorMessage(err, "Health check failed."));
    }
  };

  return (
    <div className="instructor-dashboard stack-lg">
      {/* Sticky Context Header - Always shows current selection */}
      <ContextHeader
        courses={courses}
        selectedCourseId={selectedCourseId}
        onCourseChange={(id) => {
          setSelectedCourseId(id);
          setSelectedExamId(null);
        }}
        exams={exams}
        selectedExamId={selectedExamId}
        onExamChange={(id) => setSelectedExamId(id)}
        examStatus={selectedExam?.status || "draft"}
        sebRequired={selectedExam?.seb_required}
      />

      {/* Global notices */}
      {info && <div className="notice success">{info}</div>}
      {coursesError && <ErrorBanner message={coursesError} />}

      {/* SECTION 1: Course & Exam Selection */}
      <CollapsibleSection
        id="course-selection"
        title="Course & Exam Selection"
        subtitle={selectedCourse ? `${selectedCourse.title} → ${selectedExam?.title || "No exam selected"}` : "Select a course to begin"}
        defaultExpanded={!selectedCourseId}
      >
        <div className="two-column">
          {/* Courses Column */}
          <div className="stack">
            <h3 className="section-title">My Courses</h3>
            {coursesLoading ? (
              <div className="loader"><span className="loader__spinner" /> Loading courses...</div>
            ) : courses.length === 0 ? (
              <EmptyState
                title="No courses assigned"
                description="Contact your administrator to get assigned to courses."
                role={normalizedRole}
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Students</th>
                      <th>Exams</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {courses.map((c) => (
                      <tr
                        key={c.id}
                        className={`clickable ${String(c.id) === String(selectedCourseId) ? "selected" : ""}`}
                        onClick={() => {
                          setSelectedCourseId(c.id);
                          setSelectedExamId(null);
                        }}
                      >
                        <td><strong>{c.title}</strong></td>
                        <td>{c.enrollmentsCount ?? "—"}</td>
                        <td>{c.examsCount ?? "—"}</td>
                        <td>
                          <button
                            className="btn btn-ghost"
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/courses/${c.id}/builder`);
                            }}
                          >
                            {t("content.manageContent")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Exams Column */}
          <div className="stack">
            <div className="row-between">
              <h3 className="section-title">Exams</h3>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn btn-ghost btn-sm" onClick={() => navigate("/omrnew")}>OMRNEW</button>
              </div>
            </div>
            {!selectedCourseId ? (
              <EmptyState
                title="Select a course"
                description="Choose a course to view its exams."
                role={normalizedRole}
              />
            ) : examsLoading ? (
              <div className="loader"><span className="loader__spinner" /> Loading exams...</div>
            ) : exams.length === 0 ? (
              <EmptyState
                title="No exams yet"
                description="Create your first exam to get started."
                role={normalizedRole}
              />
            ) : (
              <div className="stack-sm">
                {/* Search Input */}
                <input
                  className="input input-sm"
                  placeholder="Search exams..."
                  value={examSearch}
                  onChange={(e) => setExamSearch(e.target.value)}
                  style={{ maxWidth: 250 }}
                />
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Title</th>
                        <th>Duration</th>
                        <th>SEB</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {exams
                        .filter((e) => !examSearch || e.title?.toLowerCase().includes(examSearch.toLowerCase()))
                        .map((e) => (
                          <tr
                            key={e.id}
                            className={`clickable ${String(e.id) === String(selectedExamId) ? "selected" : ""}`}
                            onClick={() => setSelectedExamId(e.id)}
                          >
                            <td><strong>{e.title}</strong></td>
                            <td>{e.duration ?? "—"} min</td>
                            <td>{e.seb_required ? <span className="pill neutral">Required</span> : "—"}</td>
                            <td>
                              <div className="row" style={{ gap: 4 }}>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  type="button"
                                  onClick={(e_evt) => {
                                    e_evt.stopPropagation();
                                    navigate(`/instructor/exams/${e.id}/gradebook`);
                                  }}
                                  title="Gradebook"
                                >
                                  📊
                                </button>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  type="button"
                                  onClick={(e_evt) => {
                                    e_evt.stopPropagation();
                                    deleteExam(e.id);
                                  }}
                                  title="Delete"
                                  disabled={deletingExamId === e.id}
                                >
                                  🗑
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {examsError && <ErrorBanner message={examsError} />}
          </div>
        </div>
      </CollapsibleSection>

      {/* SECTION 2: Exam Setup (Step 1) */}
      <CollapsibleSection
        id="exam-setup"
        title="Exam Setup"
        subtitle={selectedExam ? `Editing: ${selectedExam.title}` : "Create or select an exam"}
        step={1}
        defaultExpanded={!!selectedExamId}
      >
        {!selectedCourseId ? (
          <EmptyState
            title="Select a course first"
            description="Choose a course from the section above to manage exams."
            role={normalizedRole}
          />
        ) : (
          <div className="stack">
            {/* Create Exam Form - Collapsible */}
            {!isReadOnly && (
              <div className="stack-sm">
                <button
                  type="button"
                  className={`btn ${showCreateExamForm ? "btn-ghost" : "btn-primary"}`}
                  onClick={() => setShowCreateExamForm((v) => !v)}
                >
                  {showCreateExamForm ? "Cancel" : "+ Create New Exam"}
                </button>

                {showCreateExamForm && (
                  <div className="card panel" style={{ marginTop: 12 }}>
                    <form className="form-compact" onSubmit={(e) => {
                      submitExam(e).then(() => {
                        setShowCreateExamForm(false);
                        toast.success("Exam created successfully");
                      });
                    }}>
                      <label className="form-row">
                        <span>Title</span>
                        <input
                          className="input"
                          value={examForm.title}
                          onChange={(e) => setExamForm((f) => ({ ...f, title: e.target.value }))}
                          placeholder="e.g., Midterm Exam"
                          required
                        />
                      </label>
                      <label className="form-row">
                        <span>Duration (minutes)</span>
                        <input
                          className="input"
                          type="number"
                          min={1}
                          value={examForm.duration}
                          onChange={(e) => setExamForm((f) => ({ ...f, duration: e.target.value }))}
                          required
                        />
                      </label>
                      <label className="form-row" style={{ alignItems: "center" }}>
                        <span>SEB Required</span>
                        <input
                          type="checkbox"
                          checked={examForm.sebRequired}
                          onChange={(e) => setExamForm((f) => ({
                            ...f,
                            sebRequired: e.target.checked,
                            sebPassword: e.target.checked ? f.sebPassword : "",
                          }))}
                        />
                      </label>
                      {examForm.sebRequired && (
                        <label className="form-row">
                          <span>SEB Password</span>
                          <input
                            className="input"
                            type="password"
                            value={examForm.sebPassword}
                            onChange={(e) => setExamForm((f) => ({ ...f, sebPassword: e.target.value }))}
                            required
                          />
                        </label>
                      )}
                      <div className="form-actions">
                        <button className="btn btn-primary" type="submit" disabled={creatingExam}>
                          {creatingExam ? "Creating..." : "Create Exam"}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            )}

            {/* Selected Exam Configuration */}
            {selectedExam && (
              <div className="two-column">
                {/* Exam Details */}
                <div className="card">
                  <h4 className="section-title">Exam Details</h4>
                  <div className="stack-sm">
                    <div className="row-between">
                      <span className="subtle">Title</span>
                      <strong>{selectedExam.title}</strong>
                    </div>
                    <div className="row-between">
                      <span className="subtle">Duration</span>
                      <span>{selectedExam.duration ?? "—"} minutes</span>
                    </div>
                    <div className="row-between">
                      <span className="subtle">Course</span>
                      <span>{selectedCourse?.title}</span>
                    </div>
                  </div>
                  <div className="form-actions" style={{ marginTop: 16 }}>
                    {selectedExam.seb_required && (
                      <button
                        className="btn btn-secondary"
                        type="button"
                        onClick={() => downloadSebConfig(selectedExam.id)}
                      >
                        Download .seb
                      </button>
                    )}
                    {!isReadOnly && (
                      <button
                        className="btn btn-ghost"
                        type="button"
                        disabled={deletingExamId === selectedExam.id}
                        onClick={() => deleteExam(selectedExam.id)}
                        style={{ color: "var(--danger)" }}
                      >
                        {deletingExamId === selectedExam.id ? "Deleting..." : "Delete Exam"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Security Summary */}
                <div className="card">
                  <h4 className="section-title">Security Summary</h4>
                  <div className="stack-sm">
                    <div className="row-between">
                      <span className="subtle">
                        <span aria-hidden="true" style={{ marginRight: 8 }}>🔒</span>
                        SEB Required
                      </span>
                      <span className={`status-indicator ${selectedExam.seb_required ? "active" : "inactive"}`} role="status">
                        <span className="status-dot" aria-hidden="true" />
                        {selectedExam.seb_required ? "On" : "Off"}
                      </span>
                    </div>
                    <div className="row-between">
                      <span className="subtle">
                        <span aria-hidden="true" style={{ marginRight: 8 }}>📷</span>
                        Camera Proctoring
                      </span>
                      <span className={`status-indicator ${selectedExam.camera_required ? "active" : "inactive"}`} role="status">
                        <span className="status-dot" aria-hidden="true" />
                        {selectedExam.camera_required ? "On" : "Off"}
                      </span>
                    </div>
                    <div className="row-between">
                      <span className="subtle">
                        <span aria-hidden="true" style={{ marginRight: 8 }}>🔁</span>
                        Max Attempts
                      </span>
                      <span>{selectedExam.max_attempts ?? 1}</span>
                    </div>
                  </div>

                  <div className="helper-text" style={{ marginTop: 16, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
                    Security settings define how students are monitored during the exam.
                  </div>

                  {selectedExam.seb_required && !isReadOnly && (
                    <div className="stack-sm" style={{ marginTop: 12 }}>
                      <label className="form-row">
                        <span className="subtle">Reset SEB Password</span>
                        <input
                          className="input"
                          type="password"
                          value={sebResetPassword}
                          onChange={(e) => setSebResetPassword(e.target.value)}
                          placeholder="New password"
                          minLength={4}
                        />
                      </label>
                      <button
                        className="btn btn-secondary"
                        type="button"
                        onClick={updateSebPassword}
                        disabled={!sebResetPassword.trim() || sebResetting}
                      >
                        {sebResetting ? "Updating..." : "Update Password"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {!selectedExam && !showCreateExamForm && (
              <EmptyState
                title="No exam selected"
                description="Select an exam from above or create a new one."
                role={normalizedRole}
              />
            )}
          </div>
        )}
      </CollapsibleSection>

      {/* SECTION DIVIDER: Secondary Workflow */}
      <div className="section-divider">Other Course Content</div>

      {/* ASSIGNMENTS - Secondary Workflow (not part of exam steps) */}
      <CollapsibleSection
        id="assignments"
        title="Assignments (Non-exam activities)"
        subtitle="Assignments are not affected by exam blueprints or proctoring"
        defaultExpanded={false}
      >
        {assignmentsError && <ErrorBanner message={assignmentsError} />}
        {!selectedCourseId ? (
          <EmptyState
            title="Select a course first"
            description="Choose a course to manage assignments."
            role={normalizedRole}
          />
        ) : (
          <div className="stack">
            {/* Assignment List */}
            {assignmentsLoading ? (
              <div className="loader"><span className="loader__spinner" /> Loading assignments...</div>
            ) : assignments.length === 0 ? (
              <EmptyState
                title="No assignments yet"
                description="Create an assignment to share with students."
                role={normalizedRole}
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Due Date</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((a) => (
                      <tr
                        key={a.id}
                        className={`clickable ${String(a.id) === String(selectedAssignmentId) ? "selected" : ""}`}
                        onClick={() => {
                          setSelectedAssignmentId(a.id);
                          loadAssignmentSubmissions(a.id);
                        }}
                      >
                        <td><strong>{a.title}</strong></td>
                        <td>{a.dueAt ? new Date(a.dueAt).toLocaleString() : "—"}</td>
                        <td>
                          <button
                            className="btn btn-ghost"
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedAssignmentId(a.id);
                              loadAssignmentSubmissions(a.id);
                            }}
                          >
                            View Submissions
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Create Assignment - Collapsible */}
            {!isReadOnly && (
              <div className="stack-sm">
                <button
                  type="button"
                  className={`btn ${showCreateAssignmentForm ? "btn-ghost" : "btn-secondary"}`}
                  onClick={() => setShowCreateAssignmentForm((v) => !v)}
                >
                  {showCreateAssignmentForm ? "Cancel" : "+ Create Assignment"}
                </button>

                {showCreateAssignmentForm && (
                  <div className="card panel">
                    <form className="form-compact" onSubmit={(e) => {
                      submitAssignment(e).then(() => {
                        setShowCreateAssignmentForm(false);
                        toast.success("Assignment created");
                      });
                    }}>
                      <label className="form-row">
                        <span>Title</span>
                        <input
                          className="input"
                          value={assignmentForm.title}
                          onChange={(e) => setAssignmentForm((f) => ({ ...f, title: e.target.value }))}
                          placeholder="e.g., Homework 1"
                          required
                        />
                      </label>
                      <label className="form-row">
                        <span>Description</span>
                        <textarea
                          className="textarea"
                          rows={2}
                          value={assignmentForm.description}
                          onChange={(e) => setAssignmentForm((f) => ({ ...f, description: e.target.value }))}
                        />
                      </label>
                      <label className="form-row">
                        <span>Due Date</span>
                        <input
                          className="input"
                          type="datetime-local"
                          value={assignmentForm.dueAt}
                          onChange={(e) => setAssignmentForm((f) => ({ ...f, dueAt: e.target.value }))}
                        />
                      </label>
                      <div className="form-actions">
                        <button className="btn btn-primary" type="submit" disabled={creatingAssignment}>
                          {creatingAssignment ? "Creating..." : "Create Assignment"}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            )}

            {/* Selected Assignment Submissions */}
            {selectedAssignmentId && (
              <div className="card">
                <h4 className="section-title">Submissions</h4>
                {assignmentSubmissionsError && <ErrorBanner message={assignmentSubmissionsError} />}
                {assignmentSubmissionsLoading ? (
                  <div className="loader"><span className="loader__spinner" /> Loading...</div>
                ) : assignmentSubmissions.length === 0 ? (
                  <EmptyState
                    title="No submissions yet"
                    description="Submissions will appear after students upload."
                    role={normalizedRole}
                  />
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Uploaded</th>
                          <th>File</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {assignmentSubmissions.map((s) => (
                          <tr key={s.submissionId}>
                            <td>{s.studentEmail || "—"}</td>
                            <td>{s.uploadedAt ? new Date(s.uploadedAt).toLocaleString() : "—"}</td>
                            <td>{s.fileName}</td>
                            <td>
                              <button
                                className="btn btn-ghost"
                                type="button"
                                onClick={() => downloadAssignmentSubmission(s.submissionId, s.fileName)}
                              >
                                Download
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </CollapsibleSection>

      {/* SECTION 2: Exam Blueprint (Step 2) */}
      <CollapsibleSection
        id="exam-blueprint"
        title="Exam Blueprint"
        subtitle="This blueprint defines how questions are selected during the exam"
        step={2}
        defaultExpanded={!!selectedExamId}
      >
        {!selectedExamId ? (
          <EmptyState
            title="Select an exam first"
            description="Choose an exam to configure its blueprint."
            role={normalizedRole}
          />
        ) : (
          <div className="stack">
            {blueprintError && <ErrorBanner message={blueprintError} />}

            <div className="two-column">
              {/* Left Column: Section Configuration */}
              <div className="stack">
                <div className="row-between">
                  <h4 className="section-title">Blueprint Sections</h4>
                  <button
                    className="btn btn-secondary"
                    type="button"
                    onClick={() =>
                      setBlueprintSections((prev) => [
                        ...prev,
                        {
                          mode: "FIXED",
                          count: 0,
                          categoryId: "",
                          tagId: "",
                          difficulty: "",
                          questionIdsText: "",
                        },
                      ])
                    }
                  >
                    + Add Section
                  </button>
                </div>

                {blueprintLoading ? (
                  <div className="loader"><span className="loader__spinner" /> Loading blueprint...</div>
                ) : blueprintSections.length === 0 ? (
                  <EmptyState
                    title="No sections defined"
                    description="Add sections to control how questions are selected for each student."
                    role={normalizedRole}
                  />
                ) : (
                  <div className="stack-sm">
                    {blueprintSections.map((section, idx) => (
                      <div key={`section-${idx}`} className="card" style={{ padding: "var(--space-4)" }}>
                        <div className="row-between" style={{ marginBottom: "var(--space-3)" }}>
                          <strong>Section {idx + 1}: {section.mode}</strong>
                          <button
                            className="btn btn-ghost"
                            type="button"
                            style={{ color: "var(--danger)" }}
                            onClick={() =>
                              setBlueprintSections((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            Remove
                          </button>
                        </div>
                        <div className="form-compact">
                          <label className="form-row">
                            <span>Mode</span>
                            <select
                              className="select"
                              value={section.mode}
                              onChange={(e) =>
                                setBlueprintSections((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, mode: e.target.value } : item
                                  )
                                )
                              }
                            >
                              <option value="FIXED">Fixed</option>
                              <option value="RANDOM">Random</option>
                            </select>
                          </label>
                          <label className="form-row">
                            <span>Count</span>
                            <input
                              className="input"
                              type="number"
                              value={section.count}
                              onChange={(e) =>
                                setBlueprintSections((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, count: e.target.value } : item
                                  )
                                )
                              }
                            />
                          </label>
                          <label className="form-row">
                            <span>Category</span>
                            <select
                              className="select"
                              value={section.categoryId}
                              onChange={(e) =>
                                setBlueprintSections((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, categoryId: e.target.value } : item
                                  )
                                )
                              }
                            >
                              <option value="">Any</option>
                              {questionCategories.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="form-row">
                            <span>Tag</span>
                            <select
                              className="select"
                              value={section.tagId}
                              onChange={(e) =>
                                setBlueprintSections((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, tagId: e.target.value } : item
                                  )
                                )
                              }
                            >
                              <option value="">Any</option>
                              {questionTags.map((tag) => (
                                <option key={tag.id} value={tag.id}>
                                  {tag.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          {section.mode === "FIXED" && (
                            <label className="form-row">
                              <span>Question IDs</span>
                              <input
                                className="input"
                                value={section.questionIdsText}
                                onChange={(e) =>
                                  setBlueprintSections((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, questionIdsText: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder="1, 2, 3"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column: Question Pool Preview */}
              <div className="card">
                <h4 className="section-title">Question Pool Preview</h4>
                {poolPreviewLoading ? (
                  <div className="loader"><span className="loader__spinner" /> Loading...</div>
                ) : poolPreview ? (
                  <div className="stack-sm">
                    <div className="row-between">
                      <span className="subtle">Total questions</span>
                      <strong>{poolPreview.totalQuestions || 0}</strong>
                    </div>
                    {poolPreview.sections?.length > 0 && (
                      <div>
                        <span className="subtle small">Section Availability:</span>
                        <ul style={{ margin: "var(--space-2) 0", paddingLeft: "var(--space-4)" }}>
                          {poolPreview.sections.map((s, i) => (
                            <li key={i} className={`small ${s.sufficient ? "" : "text-danger"}`}>
                              Section {i + 1} ({s.mode}): {s.available}/{s.count}
                              {s.sufficient ? " ✓" : " ⚠"}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {poolPreview.warnings?.length > 0 && (
                      <div className="notice warning small">
                        {poolPreview.warnings.map((w, i) => <div key={i}>{w}</div>)}
                      </div>
                    )}
                    <button
                      className="btn btn-ghost btn-sm"
                      type="button"
                      onClick={() => loadPoolPreview(selectedExamId)}
                    >
                      Refresh Preview
                    </button>
                  </div>
                ) : (
                  <div className="subtle small">
                    No pool preview available. Save blueprint first.
                  </div>
                )}

                {/* Assemble Preview */}
                <div style={{ marginTop: "var(--space-4)", borderTop: "1px solid var(--border-subtle)", paddingTop: "var(--space-4)" }}>
                  <h5 className="small" style={{ marginBottom: "var(--space-2)" }}>Assemble Preview</h5>
                  <div className="row" style={{ gap: "var(--space-2)", marginBottom: "var(--space-2)" }}>
                    <input
                      className="input input-sm"
                      placeholder="Seed (optional)"
                      value={assembleSeed}
                      onChange={(e) => setAssembleSeed(e.target.value)}
                      style={{ width: 100 }}
                    />
                    <button
                      className="btn btn-secondary btn-sm"
                      type="button"
                      onClick={assembleExam}
                      disabled={assembleLoading}
                    >
                      {assembleLoading ? "..." : "Assemble"}
                    </button>
                  </div>
                  {assembleResult && (
                    <div className="small">
                      <strong>{assembleResult.totalQuestions} questions selected</strong>
                      {assembleResult.seed && <span className="subtle"> (seed: {assembleResult.seed})</span>}
                      <ul style={{ paddingLeft: "var(--space-4)", marginTop: "var(--space-1)" }}>
                        {assembleResult.sections?.map((s, i) => (
                          <li key={i}>
                            Section {i + 1}: IDs [{s.questionIds?.join(", ") || "none"}]
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Save Blueprint Button */}
            <div className="form-actions">
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => {
                  saveBlueprint().then(() => {
                    toast.success("Blueprint saved");
                  });
                }}
                disabled={savingBlueprint}
              >
                {savingBlueprint ? "Saving..." : "Save Blueprint"}
              </button>
            </div>

            {/* Exam Preview Sub-Panel */}
            <div className="exam-preview">
              <button
                type="button"
                className="exam-preview__header"
                onClick={() => setShowExamPreview((v) => !v)}
                aria-expanded={showExamPreview}
                aria-controls="exam-preview-content"
              >
                <span className="exam-preview__title">
                  <span aria-hidden="true">{showExamPreview ? "▼" : "▶"}</span>
                  Exam Preview (Student View)
                </span>
              </button>

              {showExamPreview && (
                <div id="exam-preview-content" className="exam-preview__content">
                  <div className="helper-text" style={{ marginBottom: 16 }}>
                    This is a preview of what students will experience during the exam.
                  </div>

                  <div className="exam-preview__summary">
                    <div className="exam-preview__item">
                      <span className="subtle">Total Questions</span>
                      <strong>
                        {blueprintSections.reduce((sum, s) => sum + (parseInt(s.count, 10) || 0), 0)}
                      </strong>
                    </div>
                    <div className="exam-preview__item">
                      <span className="subtle">Time Limit</span>
                      <strong>{selectedExam?.duration ?? "—"} min</strong>
                    </div>
                    <div className="exam-preview__item">
                      <span className="subtle">SEB Required</span>
                      <span className={`status-indicator ${selectedExam?.seb_required ? "active" : "inactive"}`}>
                        <span className="status-dot" aria-hidden="true" />
                        {selectedExam?.seb_required ? "Yes" : "No"}
                      </span>
                    </div>
                    <div className="exam-preview__item">
                      <span className="subtle">Camera Proctoring</span>
                      <span className={`status-indicator ${selectedExam?.camera_required ? "active" : "inactive"}`}>
                        <span className="status-dot" aria-hidden="true" />
                        {selectedExam?.camera_required ? "Yes" : "No"}
                      </span>
                    </div>
                  </div>

                  {blueprintSections.length > 0 && (
                    <div className="exam-preview__sections">
                      <span className="subtle small">By Section:</span>
                      <ul>
                        {blueprintSections.map((section, idx) => (
                          <li key={`preview-${idx}`}>
                            Section {idx + 1} ({section.mode}): {section.count || 0} questions
                            {section.categoryId && questionCategories.find(c => String(c.id) === String(section.categoryId))?.name
                              ? ` from ${questionCategories.find(c => String(c.id) === String(section.categoryId))?.name}`
                              : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="form-actions" style={{ marginTop: 16 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        toast.success("Preview mode coming soon");
                      }}
                    >
                      Preview as Student
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </CollapsibleSection>

      {/* SECTION 3: Questions (Step 3) */}
      <CollapsibleSection
        id="questions"
        title="Questions"
        subtitle="Questions added here will be available to blueprints"
        step={3}
        defaultExpanded={!!selectedExamId}
        headerRight={
          !isReadOnly && selectedExamId ? (
            <button
              className="btn btn-ghost"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setImportExportOpen(true);
              }}
            >
              Import / Export
            </button>
          ) : null
        }
      >
        {questionsError && <ErrorBanner message={questionsError} />}
        {!selectedExamId ? (
          <EmptyState
            title="Select an exam first"
            description="Choose an exam to manage its questions."
            role={normalizedRole}
          />
        ) : (
          <div className="stack">
            {/* Question Summary */}
            {questions.length > 0 && (
              <div className="subtle small">
                {questions.length} questions • {questions.reduce((sum, q) => sum + (q.points || 0), 0)} total points
              </div>
            )}

            {/* Question List */}
            {questionsLoading ? (
              <div className="loader"><span className="loader__spinner" /> Loading questions...</div>
            ) : questions.length === 0 ? (
              <EmptyState
                title="No questions yet"
                description="Create questions or import them from a JSON file."
                role={normalizedRole}
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Question</th>
                      <th>Type</th>
                      <th>Points</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {questions.map((q, idx) => (
                      <tr key={q.id}>
                        <td>{idx + 1}</td>
                        <td style={{ maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {q.questionText ?? "—"}
                        </td>
                        <td><span className="pill neutral">{q.type}</span></td>
                        <td>{q.points ?? "—"}</td>
                        <td>
                          {!isReadOnly && (
                            <button
                              className="btn btn-ghost"
                              type="button"
                              style={{ color: "var(--danger)" }}
                              onClick={() => deleteQuestion(q.id)}
                            >
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Create Question - Collapsible Form */}
            {!isReadOnly && (
              <div className="stack-sm">
                <button
                  type="button"
                  className={`btn ${showCreateQuestionForm ? "btn-ghost" : "btn-secondary"}`}
                  onClick={() => setShowCreateQuestionForm((v) => !v)}
                >
                  {showCreateQuestionForm ? "Cancel" : "+ Add Question"}
                </button>

                {showCreateQuestionForm && (
                  <div className="card panel">
                    <form className="form-grid" onSubmit={(e) => {
                      submitQuestion(e).then(() => {
                        setShowCreateQuestionForm(false);
                        toast.success("Question added");
                      });
                    }}>
                      <label className="form-row">
                        <span>Question Type</span>
                        <select
                          className="select"
                          value={questionForm.questionType}
                          onChange={(e) =>
                            setQuestionForm((f) => ({
                              ...f,
                              questionType: e.target.value,
                            }))
                          }
                        >
                          <option value="MCQ">MCQ</option>
                          <option value="MULTI_SELECT">Multi-select</option>
                          <option value="TRUE_FALSE">True / False</option>
                          <option value="MATCHING">Matching</option>
                          <option value="FILL_BLANK">Fill in the Blank</option>
                          <option value="ORDERING">Ordering</option>
                          <option value="SHORT_ANSWER">Short Answer</option>
                          <option value="LONG_ANSWER">Long Answer</option>
                          <option value="FILE_UPLOAD">File Upload</option>
                          <option value="CALCULATION">Calculation</option>
                          <option value="NUMERIC">Numeric</option>
                        </select>
                      </label>
                      <label className="form-row">
                        <span>Points</span>
                        <input
                          className="input"
                          type="number"
                          min="1"
                          value={questionForm.points}
                          onChange={(e) =>
                            setQuestionForm((f) => ({ ...f, points: e.target.value }))
                          }
                        />
                      </label>
                      <label className="form-row">
                        <span>Question Text</span>
                        <textarea
                          className="textarea"
                          rows={3}
                          value={questionForm.questionText}
                          onChange={(e) =>
                            setQuestionForm((f) => ({ ...f, questionText: e.target.value }))
                          }
                          required
                        />
                      </label>

                      {/* MCQ Options */}
                      {questionForm.questionType === "MCQ" && (
                        <>
                          {["A", "B", "C", "D"].map((opt) => (
                            <label key={opt} className="form-row">
                              <span>Option {opt}</span>
                              <input
                                className="input"
                                value={questionForm[`option${opt}`]}
                                onChange={(e) =>
                                  setQuestionForm((f) => ({ ...f, [`option${opt}`]: e.target.value }))
                                }
                                required
                              />
                            </label>
                          ))}
                          <label className="form-row">
                            <span>Correct Option</span>
                            <select
                              className="select"
                              value={questionForm.correctOption}
                              onChange={(e) =>
                                setQuestionForm((f) => ({ ...f, correctOption: e.target.value }))
                              }
                            >
                              <option value="A">A</option>
                              <option value="B">B</option>
                              <option value="C">C</option>
                              <option value="D">D</option>
                            </select>
                          </label>
                        </>
                      )}

                      {/* True/False */}
                      {questionForm.questionType === "TRUE_FALSE" && (
                        <label className="form-row">
                          <span>Correct Answer</span>
                          <select
                            className="select"
                            value={questionForm.tfCorrect}
                            onChange={(e) =>
                              setQuestionForm((f) => ({ ...f, tfCorrect: e.target.value }))
                            }
                          >
                            <option value="TRUE">True</option>
                            <option value="FALSE">False</option>
                          </select>
                        </label>
                      )}

                      {/* Fill in the Blank */}
                      {questionForm.questionType === "FILL_BLANK" && (
                        <label className="form-row">
                          <span>Blank Answer</span>
                          <input
                            className="input"
                            value={questionForm.blankAnswer}
                            onChange={(e) =>
                              setQuestionForm((f) => ({ ...f, blankAnswer: e.target.value }))
                            }
                            placeholder="Correct answer for the blank"
                            required
                          />
                        </label>
                      )}

                      {/* Ordering */}
                      {questionForm.questionType === "ORDERING" && (
                        <label className="form-row">
                          <span>Items (one per line, in correct order)</span>
                          <textarea
                            className="textarea"
                            rows={4}
                            value={questionForm.orderingItemsText}
                            onChange={(e) =>
                              setQuestionForm((f) => ({ ...f, orderingItemsText: e.target.value }))
                            }
                            placeholder={"Item 1\nItem 2\nItem 3"}
                            required
                          />
                        </label>
                      )}

                      <div className="form-actions">
                        <button className="btn btn-primary" type="submit" disabled={creatingQuestion}>
                          {creatingQuestion ? "Creating..." : "Create Question"}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </CollapsibleSection>

      {/* SECTION 4: Results & Attempts */}
      <CollapsibleSection
        id="results"
        title="Results & Attempts"
        subtitle={selectedExam ? `${examAttempts.length} attempts` : "Select an exam to view attempts"}
        headerRight={
          selectedExamId && examAttempts.length > 0 ? (
            <button
              className="btn btn-ghost"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                exportAttemptsCsv();
              }}
              disabled={exportingCsv}
            >
              {exportingCsv ? "Exporting..." : "Export CSV"}
            </button>
          ) : null
        }
      >
        {!selectedExamId ? (
          <EmptyState
            title="Select an exam first"
            description="Choose an exam to view student attempts and results."
            role={normalizedRole}
          />
        ) : attemptsLoading ? (
          <div className="loader"><span className="loader__spinner" /> Loading attempts...</div>
        ) : examAttempts.length === 0 ? (
          <EmptyState
            title="No attempts yet"
            description="No students have taken this exam yet."
            role={normalizedRole}
          />
        ) : (
          <div className="stack">
            <div className="subtle small">
              {examAttempts.length} attempts • Avg score: {
                examAttempts.length > 0
                  ? (examAttempts.reduce((sum, a) => sum + (a.score || 0), 0) / examAttempts.length).toFixed(1)
                  : "—"
              }%
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: "8%" }}>ID</th>
                    <th style={{ width: "25%" }}>Student</th>
                    <th style={{ width: "15%" }}>Score</th>
                    <th style={{ width: "17%" }}>Status</th>
                    <th style={{ width: "20%" }}>Completed</th>
                    <th style={{ width: "15%" }} />
                  </tr>
                </thead>
                <tbody>
                  {examAttempts.map((a) => (
                    <tr key={a.id}>
                      <td>{a.id}</td>
                      <td className="cell-ellipsis">{a.user?.name || a.student?.name || `User ${a.studentId || a.userId}`}</td>
                      <td>
                        <strong>{a.score != null ? `${a.score}%` : "—"}</strong>
                      </td>
                      <td>
                        <span className={`pill ${a.status === "SUBMITTED" ? "success" : "neutral"}`}>
                          {a.status || "IN_PROGRESS"}
                        </span>
                      </td>
                      <td className="small subtle">
                        {a.submittedAt ? new Date(a.submittedAt).toLocaleString() : "—"}
                      </td>
                      <td>
                        <button
                          className="btn btn-ghost btn-sm"
                          type="button"
                          onClick={() => navigate(`/attempts/${a.id}`)}
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </CollapsibleSection>

      {!isReadOnly ? (
        <ImportExportModal
          open={importExportOpen}
          onClose={() => setImportExportOpen(false)}
          onExport={handleExportQuestions}
          onImport={handleImportQuestions}
        />
      ) : null}
      {ConfirmUI}
    </div>
  );
}
