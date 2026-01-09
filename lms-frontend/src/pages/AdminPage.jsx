import { useEffect, useMemo, useState } from "react";
import api from "../lib/api";
import ErrorBanner from "../components/ErrorBanner.jsx";
import AppShell from "../components/AppShell.jsx";
import EmptyState from "../components/EmptyState.jsx";

const tabs = ["Courses", "Users", "Enrollments"];
const supportsCreateUser = true; // Enabled for Admin

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState("Courses");
  return (
    <AppShell title="Admin Console">
      <div className="card panel">
        <div className="tabs">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              className={`tab ${activeTab === tab ? "active" : ""}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
        {activeTab === "Courses" && <CoursesTab />}
        {activeTab === "Users" && <UsersTab />}
        {activeTab === "Enrollments" && <EnrollmentsTab />}
      </div>
    </AppShell>
  );
}

function CoursesTab() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({ title: "", description: "", instructorId: "" });
  const [instructors, setInstructors] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const fetchCourses = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get("/courses");
      setCourses(res.data || []);
    } catch (err) {
      setError(err?.response?.data || err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchInstructors = async () => {
    try {
      const res = await api.get("/users");
      const list = res.data || [];
      const filtered = list.filter(
        (u) => typeof u.role === "string" && u.role.toUpperCase() === "INSTRUCTOR"
      );
      setInstructors(filtered);
    } catch (err) {
      // show in error banner alongside courses error
      setError((prev) => prev || err?.response?.data || err.message);
    }
  };

  useEffect(() => {
    fetchCourses();
    fetchInstructors();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.post("/courses", form);
      setForm({ title: "", description: "", instructorId: "" });
      await fetchCourses();
    } catch (err) {
      setError(err?.response?.data || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="form-grid">
      <div>
        <h2 className="section-title">Courses</h2>
        {error && <ErrorBanner message={error} />}
        {loading ? (
          <div className="subtle">Loading...</div>
        ) : (
          <div className="table-wrap">
            <table className="table sticky">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Title</th>
                  <th>Description</th>
                  <th>Instructor</th>
                  <th>Enrollments</th>
                  <th>Exams</th>
                </tr>
              </thead>
              <tbody>
                {courses.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: 12 }}>
                      <EmptyState title="No courses yet" description="Create a course to get started." />
                    </td>
                  </tr>
                ) : (
                  courses.map((c) => (
                    <tr key={c.id}>
                      <td>{c.id}</td>
                      <td>{c.title}</td>
                      <td>{c.description}</td>
                      <td>{c.instructor?.name || c.instructorId || "—"}</td>
                      <td>{c.enrollmentsCount ?? "—"}</td>
                      <td>{c.examsCount ?? "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card panel" style={{ marginTop: 12 }}>
        <h3 className="section-title" style={{ marginBottom: 12 }}>
          Create Course
        </h3>
        <form className="form-grid" onSubmit={handleCreate}>
          <label className="form-row">
            <span>Title</span>
            <input
              className="input"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              required
            />
          </label>
          <label className="form-row">
            <span>Description</span>
            <textarea
              className="textarea"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              required
            />
          </label>
          <label className="form-row">
            <span>Instructor</span>
            <select
              className="select"
              value={form.instructorId}
              onChange={(e) => setForm((f) => ({ ...f, instructorId: e.target.value }))}
              required
            >
              <option value="">Select instructor</option>
              {instructors.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.email})
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-primary" type="submit" disabled={submitting}>
            {submitting ? "Creating..." : "Create Course"}
          </button>
        </form>
      </div>
    </div>
  );
}

function UsersTab() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showCreate, setShowCreate] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get("/users");
      setUsers(res.data || []);
    } catch (err) {
      setError(err?.response?.data || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const roleLabel = (role) => {
    if (typeof role !== "string") return role || "—";
    return role.toUpperCase();
  };

  return (
    <div className="form-grid">
      <div>
        <h2 className="section-title">Users</h2>
        {error && <ErrorBanner message={error} />}
        {loading ? (
          <div className="subtle">Loading...</div>
        ) : (
          <div className="table-wrap">
            <table className="table sticky">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: 12 }}>
                      <EmptyState title="No users yet" description="Users will appear after registration." />
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id}>
                      <td>{u.id}</td>
                      <td>{u.name}</td>
                      <td>{u.email}</td>
                      <td>{roleLabel(u.role)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {supportsCreateUser ? (
        <div className="card panel" style={{ marginTop: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 className="section-title" style={{ marginBottom: 0 }}>
              Create User
            </h3>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowCreate((v) => !v)}
            >
              {showCreate ? "Hide form" : "Show form"}
            </button>
          </div>
          {showCreate && <UsersCreateForm onCreated={fetchUsers} />}
        </div>
      ) : (
        <EmptyState
          title="Create user disabled"
          description="POST /users is unavailable. Showing list only."
        />
      )}
    </div>
  );
}

function UsersCreateForm({ onCreated }) {
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "STUDENT",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.post("/users", form);
      setForm({ name: "", email: "", password: "", role: "STUDENT" });
      onCreated?.();
    } catch (err) {
      setError(err?.response?.data || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card panel" style={{ marginTop: 12 }}>
      <h3 className="section-title" style={{ marginBottom: 12 }}>
        Create User
      </h3>
      {error && <ErrorBanner message={error} />}
      <form className="form-grid" onSubmit={handleSubmit}>
        <label className="form-row">
          <span>Name</span>
          <input
            className="input"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
        </label>
        <label className="form-row">
          <span>Email</span>
          <input
            className="input"
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            required
          />
        </label>
        <label className="form-row">
          <span>Password</span>
          <input
            className="input"
            type="password"
            value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            required
          />
        </label>
        <label className="form-row">
          <span>Role</span>
          <select
            className="select"
            value={form.role}
            onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
          >
            <option value="ADMIN">ADMIN</option>
            <option value="INSTRUCTOR">INSTRUCTOR</option>
            <option value="STUDENT">STUDENT</option>
          </select>
        </label>
        <button className="btn btn-primary" type="submit" disabled={submitting}>
          {submitting ? "Creating..." : "Create User"}
        </button>
      </form>
    </div>
  );
}

function EnrollmentsTab() {
  const [enrollments, setEnrollments] = useState([]);
  const [users, setUsers] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [form, setForm] = useState({ userId: "", courseId: "" });
  const [submitting, setSubmitting] = useState(false);

  // Fetch data
  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [enRes, usersRes, coursesRes] = await Promise.all([
        api.get('/enrollments'),
        api.get('/users'),
        api.get('/courses')
      ]);
      setEnrollments(enRes.data || []);
      setUsers(usersRes.data || []);
      setCourses(coursesRes.data || []);
    } catch (err) {
      setError(err?.response?.data || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleEnroll = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      // Admin enrollment API: expects { userId, courseId }
      await api.post('/enrollments', {
        userId: Number(form.userId),
        courseId: Number(form.courseId)
      });
      setForm({ userId: "", courseId: "" });
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.error || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="form-grid">
      <div>
        <h2 className="section-title">Current Enrollments</h2>
        {error && <ErrorBanner message={error} />}
        {loading ? <div className="subtle">Loading...</div> : (
          <div className="table-wrap">
            <table className="table sticky">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>User</th>
                  <th>Course</th>
                  <th>Group</th>
                </tr>
              </thead>
              <tbody>
                {enrollments.length === 0 ? (
                  <tr><td colSpan={4}><EmptyState title="No enrollments" /></td></tr>
                ) : (
                  enrollments.map(e => (
                    <tr key={e.id}>
                      <td>{e.id}</td>
                      <td>{e.user?.name} ({e.user?.email})</td>
                      <td>{e.course?.title}</td>
                      <td>{e.groupName || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card panel" style={{ marginTop: 12 }}>
        <h3 className="section-title" style={{ marginBottom: 12 }}>Enroll User</h3>
        <form className="form-grid" onSubmit={handleEnroll}>
          <label className="form-row">
            <span>User</span>
            <select
              className="select"
              value={form.userId}
              onChange={e => setForm(f => ({ ...f, userId: e.target.value }))}
              required
            >
              <option value="">Select User</option>
              {users.map(u => (
                <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
              ))}
            </select>
          </label>
          <label className="form-row">
            <span>Course</span>
            <select
              className="select"
              value={form.courseId}
              onChange={e => setForm(f => ({ ...f, courseId: e.target.value }))}
              required
            >
              <option value="">Select Course</option>
              {courses.map(c => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
          </label>
          <button className="btn btn-primary" type="submit" disabled={submitting}>
            {submitting ? 'Enrolling...' : 'Enroll User'}
          </button>
        </form>
      </div>
    </div>
  );
}
