import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import AppShell from "../components/AppShell.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import EmptyState from "../components/EmptyState.jsx";
import { useToast } from "../components/Toast.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import api from "../lib/api";

export default function AssignmentsPage() {
    const { t } = useTranslation();
    const { user } = useAuth();
    const { addToast } = useToast();
    const role = user?.role?.toUpperCase() || "STUDENT";

    const [assignments, setAssignments] = useState([]);
    const [courses, setCourses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [showCreate, setShowCreate] = useState(false);
    const [form, setForm] = useState({ title: "", description: "", courseId: "", dueDate: "" });
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        setError(null);
        try {
            const [assignRes, coursesRes] = await Promise.all([
                api.get("/assignments").catch(() => ({ data: [] })),
                api.get("/courses").catch(() => ({ data: [] })),
            ]);
            setAssignments(assignRes.data || []);
            setCourses(coursesRes.data || []);
        } catch (err) {
            setError(err?.response?.data?.error || err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        if (!form.courseId || !form.title) {
            addToast("Course and title required");
            return;
        }
        setSubmitting(true);
        try {
            await api.post("/assignments", {
                ...form,
                courseId: Number(form.courseId),
            });
            addToast("Assignment created");
            setShowCreate(false);
            setForm({ title: "", description: "", courseId: "", dueDate: "" });
            loadData();
        } catch (err) {
            addToast(err?.response?.data?.error || "Create failed");
        } finally {
            setSubmitting(false);
        }
    };

    const canCreate = role === "INSTRUCTOR" || role === "ADMIN";

    return (
        <AppShell title={t("nav.assignments")}>
            <div className="stack-lg">
                {/* Header */}
                <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
                    <h2 style={{ margin: 0 }}>{t("nav.assignments")}</h2>
                    {canCreate && (
                        <button className="btn btn-primary" onClick={() => setShowCreate(!showCreate)}>
                            {showCreate ? "Cancel" : "+ New Assignment"}
                        </button>
                    )}
                </div>

                {error && <ErrorBanner message={error} />}

                {/* Create Form */}
                {showCreate && canCreate && (
                    <div className="card panel">
                        <h3 style={{ marginBottom: 12 }}>Create Assignment</h3>
                        <form onSubmit={handleCreate} className="stack">
                            <label className="stack-sm">
                                <span className="small subtle">Course</span>
                                <select className="select" value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })} required>
                                    <option value="">Select course</option>
                                    {courses.map((c) => (
                                        <option key={c.id} value={c.id}>{c.title}</option>
                                    ))}
                                </select>
                            </label>
                            <label className="stack-sm">
                                <span className="small subtle">Title</span>
                                <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                            </label>
                            <label className="stack-sm">
                                <span className="small subtle">Description</span>
                                <textarea className="textarea" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                            </label>
                            <label className="stack-sm">
                                <span className="small subtle">Due Date</span>
                                <input className="input" type="datetime-local" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
                            </label>
                            <button className="btn btn-primary" type="submit" disabled={submitting}>
                                {submitting ? "Creating..." : "Create Assignment"}
                            </button>
                        </form>
                    </div>
                )}

                {/* List */}
                {loading ? (
                    <div className="subtle">Loading...</div>
                ) : assignments.length === 0 ? (
                    <EmptyState title="No assignments" description={canCreate ? "Create your first assignment." : "No assignments available yet."} />
                ) : (
                    <div className="table-wrap">
                        <table className="table sticky">
                            <thead>
                                <tr>
                                    <th style={{ width: "5%" }}>ID</th>
                                    <th style={{ width: "30%" }}>Title</th>
                                    <th style={{ width: "25%" }}>Course</th>
                                    <th style={{ width: "20%" }}>Due Date</th>
                                    <th style={{ width: "20%" }}>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {assignments.map((a) => (
                                    <tr key={a.id}>
                                        <td>{a.id}</td>
                                        <td className="cell-ellipsis">{a.title}</td>
                                        <td className="cell-ellipsis">{a.course?.title || a.courseId}</td>
                                        <td>{a.dueDate ? new Date(a.dueDate).toLocaleDateString() : "—"}</td>
                                        <td>
                                            <span className={`badge ${a.status === "OPEN" ? "badge--success" : ""}`}>
                                                {a.status || "OPEN"}
                                            </span>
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
