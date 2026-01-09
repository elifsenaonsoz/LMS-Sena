import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import AppShell from "../components/AppShell.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import EmptyState from "../components/EmptyState.jsx";
import { useToast } from "../components/Toast.jsx";
import api from "../lib/api";
import { getApiErrorMessage } from "../lib/apiError.js";
import "./QuestionBankPage.css";

const QUESTION_TYPES = [
    { value: "", label: "All Types" },
    { value: "MCQ", label: "Multiple Choice" },
    { value: "MULTI_SELECT", label: "Multi Select" },
    { value: "TRUE_FALSE", label: "True/False" },
    { value: "FILL_BLANK", label: "Fill Blank" },
    { value: "ORDERING", label: "Ordering" },
    { value: "SHORT_ANSWER", label: "Short Answer" },
    { value: "LONG_ANSWER", label: "Long Answer" },
    { value: "ESSAY", label: "Essay" },
    { value: "MATCHING", label: "Matching" },
    { value: "NUMERIC", label: "Numeric" },
    { value: "CALCULATION", label: "Calculation" },
    { value: "CODE_EXECUTION", label: "Code" },
    { value: "FILE_UPLOAD", label: "File Upload" },
    { value: "LIKERT", label: "Likert Scale" },
    { value: "HOTSPOT", label: "Hotspot" },
    { value: "DATE", label: "Date" },
];

export default function QuestionBankPage() {
    const { t } = useTranslation();
    const { addToast } = useToast();

    // State
    const [questions, setQuestions] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [pageSize] = useState(20);

    // Filters
    const [searchQuery, setSearchQuery] = useState("");
    const [typeFilter, setTypeFilter] = useState("");
    const [tagFilter, setTagFilter] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("");

    // Metadata
    const [tags, setTags] = useState([]);
    const [categories, setCategories] = useState([]);
    const [courses, setCourses] = useState([]);
    const [selectedCourseId, setSelectedCourseId] = useState("");

    // Modal
    const [showModal, setShowModal] = useState(false);
    const [editingQuestion, setEditingQuestion] = useState(null);
    const [saving, setSaving] = useState(false);

    // Import/Export
    const [showImportModal, setShowImportModal] = useState(false);
    const [importData, setImportData] = useState("");
    const [importing, setImporting] = useState(false);
    const [exporting, setExporting] = useState(false);

    // Exams for "Add to Exam"
    const [exams, setExams] = useState([]);
    const [selectedExamId, setSelectedExamId] = useState("");
    const [selectedQuestions, setSelectedQuestions] = useState(new Set());

    // Load metadata
    useEffect(() => {
        const loadMeta = async () => {
            try {
                const [tagsRes, catsRes, coursesRes] = await Promise.all([
                    api.get("/question-meta/tags"),
                    api.get("/question-meta/categories"),
                    api.get("/courses"),
                ]);
                setTags(tagsRes.data || []);
                setCategories(catsRes.data || []);
                setCourses(coursesRes.data || []);
            } catch (err) {
                console.error("Failed to load metadata", err);
            }
        };
        loadMeta();
    }, []);

    // Load exams when course changes
    useEffect(() => {
        if (!selectedCourseId) {
            setExams([]);
            return;
        }
        const loadExams = async () => {
            try {
                const res = await api.get(`/exams?courseId=${selectedCourseId}`);
                setExams(res.data || []);
            } catch (err) {
                console.error("Failed to load exams", err);
            }
        };
        loadExams();
    }, [selectedCourseId]);

    // Load questions
    const loadQuestions = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            params.set("page", String(page));
            params.set("pageSize", String(pageSize));
            if (searchQuery) params.set("q", searchQuery);
            if (typeFilter) params.set("type", typeFilter);
            if (tagFilter) params.set("tag", tagFilter);
            if (categoryFilter) params.set("category", categoryFilter);
            if (selectedCourseId) params.set("courseId", selectedCourseId);

            const res = await api.get(`/question-bank?${params.toString()}`);
            setQuestions(res.data.items || []);
            setTotal(res.data.total || 0);
        } catch (err) {
            setError(await getApiErrorMessage(err, "Failed to load questions"));
        } finally {
            setLoading(false);
        }
    }, [page, pageSize, searchQuery, typeFilter, tagFilter, categoryFilter, selectedCourseId]);

    useEffect(() => {
        loadQuestions();
    }, [loadQuestions]);

    // Handlers
    const handleSearch = (e) => {
        e.preventDefault();
        setPage(1);
        loadQuestions();
    };

    const handleCreateNew = () => {
        setEditingQuestion({
            question_text: "",
            type: "MCQ",
            points: 1,
            options: ["", "", "", ""],
            correct: "",
            tags: [],
            categories: [],
        });
        setShowModal(true);
    };

    const handleEdit = (q) => {
        setEditingQuestion({
            id: q.id,
            examId: q.examId,
            question_text: q.question_text || q.prompt || "",
            type: q.type || "MCQ",
            points: q.points || 1,
            difficulty: q.difficulty,
            options: [q.option_a || "", q.option_b || "", q.option_c || "", q.option_d || ""],
            correct: q.correct_answer || q.correct || "",
            answer: q.data?.answer, // Numeric/Calc answer
            tolerance: q.data?.tolerance, // Numeric tolerance
            rubricId: q.rubricId,
            tags: q.tags?.map((t) => t.id) || [],
            categories: q.categories?.map((c) => c.id) || [],
            // Hotspot data
            areas: q.data?.areas || [],
        });
        setShowModal(true);
    };

    const handleSave = async () => {
        if (!editingQuestion) return;
        setSaving(true);
        try {
            const payload = {
                question_text: editingQuestion.question_text,
                type: editingQuestion.type,
                points: editingQuestion.points,
                difficulty: editingQuestion.difficulty,
                options: editingQuestion.options,
                correct: editingQuestion.correct,
                // Pass flexible data field for complex types
                data: {
                    answer: Number(editingQuestion.answer),
                    tolerance: Number(editingQuestion.tolerance),
                    areas: editingQuestion.areas,
                    matches: editingQuestion.matches, // For Matching
                    items: editingQuestion.options, // For Ordering reuse
                },
                tags: editingQuestion.tags,
                categories: editingQuestion.categories,
            };

            if (editingQuestion.id) {
                await api.put(`/question-bank/${editingQuestion.id}`, payload);
                addToast(t("common.saved") || "Saved");
            } else {
                if (!selectedExamId) {
                    addToast("Select an exam first");
                    setSaving(false);
                    return;
                }
                payload.examId = Number(selectedExamId);
                await api.post("/question-bank", payload);
                addToast(t("common.created") || "Created");
            }
            setShowModal(false);
            setEditingQuestion(null);
            loadQuestions();
        } catch (err) {
            addToast(await getApiErrorMessage(err, "Save failed"));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm("Delete this question?")) return;
        try {
            await api.delete(`/question-bank/${id}`);
            addToast("Deleted");
            loadQuestions();
        } catch (err) {
            addToast(await getApiErrorMessage(err, "Delete failed"));
        }
    };

    const handleExport = async () => {
        setExporting(true);
        try {
            const params = new URLSearchParams();
            if (selectedCourseId) params.set("courseId", selectedCourseId);
            if (selectedExamId) params.set("examId", selectedExamId);
            const res = await api.get(`/question-bank/export?${params.toString()}`);
            const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `questions_export_${Date.now()}.json`;
            a.click();
            URL.revokeObjectURL(url);
            addToast("Exported successfully");
        } catch (err) {
            addToast(await getApiErrorMessage(err, "Export failed"));
        } finally {
            setExporting(false);
        }
    };

    const handleImport = async () => {
        if (!selectedExamId) {
            addToast("Select an exam first");
            return;
        }
        setImporting(true);
        try {
            const parsed = JSON.parse(importData);
            const questionsArray = Array.isArray(parsed) ? parsed : parsed.questions || [];
            const res = await api.post("/question-bank/import", {
                examId: Number(selectedExamId),
                questions: questionsArray,
            });
            addToast(`Imported ${res.data.imported}/${res.data.total} questions`);
            setShowImportModal(false);
            setImportData("");
            loadQuestions();
        } catch (err) {
            addToast(await getApiErrorMessage(err, "Import failed"));
        } finally {
            setImporting(false);
        }
    };

    const handleAddToExam = async () => {
        if (!selectedExamId || selectedQuestions.size === 0) {
            addToast("Select questions and an exam");
            return;
        }
        try {
            const res = await api.post(`/exams/${selectedExamId}/questions/from-bank`, {
                questionIds: Array.from(selectedQuestions),
            });
            addToast(`Added ${res.data.added} questions (${res.data.skipped} skipped)`);
            setSelectedQuestions(new Set());
        } catch (err) {
            addToast(await getApiErrorMessage(err, "Add to exam failed"));
        }
    };

    const toggleQuestionSelection = (id) => {
        setSelectedQuestions((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const totalPages = Math.ceil(total / pageSize);

    return (
        <AppShell title={t("nav.questionBank")}>
            <div className="qb-page stack-lg">
                {/* Toolbar */}
                <div className="qb-toolbar card panel">
                    <form className="qb-search-row" onSubmit={handleSearch}>
                        <input
                            type="text"
                            className="input"
                            placeholder={t("questionBank.searchPlaceholder") || "Search questions..."}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        <select className="select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                            {QUESTION_TYPES.map((t) => (
                                <option key={t.value} value={t.value}>{t.label}</option>
                            ))}
                        </select>
                        <select className="select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                            <option value="">All Categories</option>
                            {categories.map((c) => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                        </select>
                        <select className="select" value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}>
                            <option value="">All Tags</option>
                            {tags.map((t) => (
                                <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                        </select>
                        <button type="submit" className="btn btn-primary">Search</button>
                    </form>

                    <div className="qb-actions-row">
                        <select
                            className="select"
                            value={selectedCourseId}
                            onChange={(e) => {
                                setSelectedCourseId(e.target.value);
                                setSelectedExamId("");
                            }}
                        >
                            <option value="">All Courses</option>
                            {courses.map((c) => (
                                <option key={c.id} value={c.id}>{c.title}</option>
                            ))}
                        </select>
                        <select
                            className="select"
                            value={selectedExamId}
                            onChange={(e) => setSelectedExamId(e.target.value)}
                            disabled={!selectedCourseId}
                        >
                            <option value="">Select Exam</option>
                            {exams.map((e) => (
                                <option key={e.id} value={e.id}>{e.title}</option>
                            ))}
                        </select>
                        <button className="btn btn-secondary" onClick={handleCreateNew}>+ New Question</button>
                        <button className="btn btn-secondary" onClick={() => setShowImportModal(true)}>Import JSON</button>
                        <button className="btn btn-secondary" onClick={handleExport} disabled={exporting}>
                            {exporting ? "Exporting..." : "Export JSON"}
                        </button>
                        {selectedQuestions.size > 0 && (
                            <button className="btn btn-primary" onClick={handleAddToExam}>
                                Add {selectedQuestions.size} to Exam
                            </button>
                        )}
                    </div>
                </div>

                {/* Error */}
                {error && <ErrorBanner message={error} />}

                {/* Questions List */}
                {loading ? (
                    <div className="subtle">Loading...</div>
                ) : questions.length === 0 ? (
                    <EmptyState
                        title={t("questionBank.emptyTitle") || "No questions found"}
                        description={t("questionBank.emptyDesc") || "Create or import questions to get started."}
                    />
                ) : (
                    <>
                        <div className="qb-list">
                            {questions.map((q) => (
                                <div key={q.id} className={`qb-item card ${selectedQuestions.has(q.id) ? "selected" : ""}`}>
                                    <div className="qb-item__check">
                                        <input
                                            type="checkbox"
                                            checked={selectedQuestions.has(q.id)}
                                            onChange={() => toggleQuestionSelection(q.id)}
                                        />
                                    </div>
                                    <div className="qb-item__content">
                                        <div className="qb-item__text">{q.question_text || q.prompt}</div>
                                        <div className="qb-item__meta">
                                            <span className="badge">{q.type}</span>
                                            <span className="subtle small">{q.points} pts</span>
                                            {q.examTitle && <span className="subtle small">Exam: {q.examTitle}</span>}
                                            {q.tags?.map((t) => (
                                                <span key={t.id} className="badge badge--outline">{t.name}</span>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="qb-item__actions">
                                        <button className="btn btn-ghost" onClick={() => handleEdit(q)}>Edit</button>
                                        <button className="btn btn-ghost text-danger" onClick={() => handleDelete(q.id)}>Delete</button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Pagination */}
                        <div className="qb-pagination">
                            <button
                                className="btn btn-ghost"
                                disabled={page <= 1}
                                onClick={() => setPage((p) => p - 1)}
                            >
                                ← Prev
                            </button>
                            <span className="subtle">
                                Page {page} of {totalPages} ({total} total)
                            </span>
                            <button
                                className="btn btn-ghost"
                                disabled={page >= totalPages}
                                onClick={() => setPage((p) => p + 1)}
                            >
                                Next →
                            </button>
                        </div>
                    </>
                )}

                {/* Edit Modal */}
                {showModal && editingQuestion && (
                    <div className="modal-overlay" onClick={() => setShowModal(false)}>
                        <div className="modal" onClick={(e) => e.stopPropagation()}>
                            <h2>{editingQuestion.id ? "Edit Question" : "New Question"}</h2>
                            <div className="stack">
                                <label className="stack-sm">
                                    <span className="small subtle">Question Text</span>
                                    <textarea
                                        className="textarea"
                                        rows={3}
                                        value={editingQuestion.question_text}
                                        onChange={(e) => setEditingQuestion({ ...editingQuestion, question_text: e.target.value })}
                                    />
                                </label>
                                <label className="stack-sm">
                                    <span className="small subtle">Type</span>
                                    <select
                                        className="select"
                                        value={editingQuestion.type}
                                        onChange={(e) => setEditingQuestion({ ...editingQuestion, type: e.target.value })}
                                    >
                                        {QUESTION_TYPES.filter((t) => t.value).map((t) => (
                                            <option key={t.value} value={t.value}>{t.label}</option>
                                        ))}
                                    </select>
                                </label>
                                {(editingQuestion.type === "MCQ" || editingQuestion.type === "MULTI_SELECT") && (
                                    <div className="stack-sm">
                                        <span className="small subtle">Options</span>
                                        {editingQuestion.options.map((opt, i) => (
                                            <input
                                                key={i}
                                                className="input"
                                                placeholder={`Option ${String.fromCharCode(65 + i)}`}
                                                value={opt}
                                                onChange={(e) => {
                                                    const newOpts = [...editingQuestion.options];
                                                    newOpts[i] = e.target.value;
                                                    setEditingQuestion({ ...editingQuestion, options: newOpts });
                                                }}
                                            />
                                        ))}
                                        <label className="stack-sm">
                                            <span className="small subtle">Correct Answer</span>
                                            <input
                                                className="input"
                                                placeholder="A, B, C, or D"
                                                value={editingQuestion.correct}
                                                onChange={(e) => setEditingQuestion({ ...editingQuestion, correct: e.target.value })}
                                            />
                                        </label>
                                    </div>
                                )}
                                {editingQuestion.type === "MATCHING" && (
                                    <div className="stack-sm">
                                        <div className="notice tip">
                                            Format: "Left Item = Right Item". One pair per line.
                                        </div>
                                        <label className="stack-sm">
                                            <span className="small subtle">Pairs</span>
                                            <textarea
                                                className="textarea"
                                                rows={5}
                                                placeholder={`Dog = Animal\nApple = Fruit\nCar = Vehicle`}
                                                value={Array.isArray(editingQuestion.matches) ? editingQuestion.matches.join("\n") : editingQuestion.correct || ""}
                                                onChange={(e) => setEditingQuestion({ ...editingQuestion, correct: e.target.value, matches: e.target.value.split("\n") })}
                                            />
                                        </label>
                                    </div>
                                )}
                                {editingQuestion.type === "ORDERING" && (
                                    <div className="stack-sm">
                                        <div className="notice tip">
                                            Enter items in the correct order (top to bottom).
                                        </div>
                                        <label className="stack-sm">
                                            <span className="small subtle">Correct Order</span>
                                            <textarea
                                                className="textarea"
                                                rows={5}
                                                placeholder={`First Step\nSecond Step\nThird Step`}
                                                value={Array.isArray(editingQuestion.options) ? editingQuestion.options.join("\n") : ""}
                                                onChange={(e) => setEditingQuestion({ ...editingQuestion, options: e.target.value.split("\n") })}
                                            />
                                        </label>
                                    </div>
                                )}
                                {(editingQuestion.type === "SHORT_ANSWER" || editingQuestion.type === "FILL_BLANK" || editingQuestion.type === "DATE") && (
                                    <div className="stack-sm">
                                        <label className="stack-sm">
                                            <span className="small subtle">Correct Answer</span>
                                            <input
                                                className="input"
                                                placeholder={editingQuestion.type === "DATE" ? "YYYY-MM-DD" : "Expected answer text"}
                                                value={editingQuestion.correct}
                                                onChange={(e) => setEditingQuestion({ ...editingQuestion, correct: e.target.value })}
                                            />
                                        </label>
                                    </div>
                                )}
                                {(editingQuestion.type === "NUMERIC" || editingQuestion.type === "CALCULATION") && (
                                    <div className="row" style={{ gap: 16 }}>
                                        <label className="stack-sm" style={{ flex: 1 }}>
                                            <span className="small subtle">Correct Value</span>
                                            <input
                                                type="number"
                                                className="input"
                                                value={editingQuestion.answer || ""}
                                                onChange={(e) => setEditingQuestion({ ...editingQuestion, answer: e.target.value })}
                                            />
                                        </label>
                                        <label className="stack-sm" style={{ flex: 1 }}>
                                            <span className="small subtle">Tolerance (+/-)</span>
                                            <input
                                                type="number"
                                                className="input"
                                                value={editingQuestion.tolerance || ""}
                                                onChange={(e) => setEditingQuestion({ ...editingQuestion, tolerance: e.target.value })}
                                            />
                                        </label>
                                    </div>
                                )}
                                {editingQuestion.type === "HOTSPOT" && (
                                    <div className="stack-sm">
                                        <div className="notice tip">
                                            Define rectangular area (x, y, width, height) in percentage (0-100).
                                        </div>
                                        <div className="row" style={{ gap: 8 }}>
                                            <input className="input" placeholder="X %" onChange={(e) => {
                                                const areas = [...(editingQuestion.areas || [])];
                                                if (!areas[0]) areas[0] = {};
                                                areas[0].x = e.target.value;
                                                setEditingQuestion({ ...editingQuestion, areas });
                                            }} />
                                            <input className="input" placeholder="Y %" onChange={(e) => {
                                                const areas = [...(editingQuestion.areas || [])];
                                                if (!areas[0]) areas[0] = {};
                                                areas[0].y = e.target.value;
                                                setEditingQuestion({ ...editingQuestion, areas });
                                            }} />
                                            <input className="input" placeholder="W %" onChange={(e) => {
                                                const areas = [...(editingQuestion.areas || [])];
                                                if (!areas[0]) areas[0] = {};
                                                areas[0].width = e.target.value;
                                                setEditingQuestion({ ...editingQuestion, areas });
                                            }} />
                                            <input className="input" placeholder="H %" onChange={(e) => {
                                                const areas = [...(editingQuestion.areas || [])];
                                                if (!areas[0]) areas[0] = {};
                                                areas[0].height = e.target.value;
                                                setEditingQuestion({ ...editingQuestion, areas });
                                            }} />
                                        </div>
                                    </div>
                                )}
                                <div className="row" style={{ gap: 16 }}>
                                    <label className="stack-sm" style={{ flex: 1 }}>
                                        <span className="small subtle">Points</span>
                                        <input
                                            type="number"
                                            className="input"
                                            value={editingQuestion.points}
                                            onChange={(e) => setEditingQuestion({ ...editingQuestion, points: Number(e.target.value) })}
                                        />
                                    </label>
                                    <label className="stack-sm" style={{ flex: 1 }}>
                                        <span className="small subtle">Difficulty (1-5)</span>
                                        <input
                                            type="number"
                                            className="input"
                                            min={1}
                                            max={5}
                                            value={editingQuestion.difficulty || ""}
                                            onChange={(e) => setEditingQuestion({ ...editingQuestion, difficulty: Number(e.target.value) || null })}
                                        />
                                    </label>
                                </div>
                            </div>
                            <div className="modal__actions">
                                <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                                <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                                    {saving ? "Saving..." : "Save"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Import Modal */}
                {showImportModal && (
                    <div className="modal-overlay" onClick={() => setShowImportModal(false)}>
                        <div className="modal" onClick={(e) => e.stopPropagation()}>
                            <h2>Import Questions (JSON)</h2>
                            <p className="subtle small">Paste JSON array of questions or an export file.</p>
                            <textarea
                                className="textarea"
                                rows={10}
                                placeholder='[{"question_text": "...", "type": "MCQ", ...}]'
                                value={importData}
                                onChange={(e) => setImportData(e.target.value)}
                            />
                            <div className="modal__actions">
                                <button className="btn btn-secondary" onClick={() => setShowImportModal(false)}>Cancel</button>
                                <button className="btn btn-primary" onClick={handleImport} disabled={importing || !importData}>
                                    {importing ? "Importing..." : "Import"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </AppShell>
    );
}
