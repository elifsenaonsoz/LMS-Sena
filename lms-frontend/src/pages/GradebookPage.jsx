import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import AppShell from "../components/AppShell.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import EmptyState from "../components/EmptyState.jsx";
import api from "../lib/api";
import downloadCsv from "../lib/downloadCsv";
import { getApiErrorMessage } from "../lib/apiError.js";
import { useAuth } from "../context/AuthContext.jsx";
import { normalizeRole } from "../lib/roles.js";
import "./GradebookPage.css";

export default function GradebookPage() {
  return (
    <AppShell title="Gradebook">
      <GradebookView />
    </AppShell>
  );
}

function GradebookView() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const normalizedRole = normalizeRole(user?.role);
  const [courses, setCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState(null);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [gradebook, setGradebook] = useState(null);
  const [gradebookLoading, setGradebookLoading] = useState(false);
  const [gradebookError, setGradebookError] = useState(null);
  const [gradebookNotice, setGradebookNotice] = useState(null);
  const [exportingExcel, setExportingExcel] = useState(false);

  useEffect(() => {
    const loadCourses = async () => {
      setCoursesLoading(true);
      setCoursesError(null);
      try {
        const res = await api.get("/courses");
        const list = Array.isArray(res.data) ? res.data : [];
        const filtered =
          normalizedRole === "INSTRUCTOR"
            ? list.filter(
              (course) =>
                course?.instructorId === user?.id ||
                course?.instructor?.id === user?.id
            )
            : list;
        setCourses(filtered);
        const saved = localStorage.getItem("gradebookCourseId");
        const match = filtered.find((course) => String(course.id) === String(saved));
        if (match) setSelectedCourseId(String(match.id));
        else if (filtered.length) setSelectedCourseId(String(filtered[0].id));
        else setSelectedCourseId("");
      } catch (err) {
        setCoursesError(await getApiErrorMessage(err, "Failed to load courses."));
      } finally {
        setCoursesLoading(false);
      }
    };
    loadCourses();
  }, [normalizedRole, user?.id]);

  useEffect(() => {
    const loadGradebook = async () => {
      if (!selectedCourseId) return;
      setGradebookLoading(true);
      setGradebookError(null);
      setGradebookNotice(null);
      try {
        const ordered = [
          selectedCourseId,
          ...courses
            .map((course) => String(course.id))
            .filter((id) => id !== String(selectedCourseId)),
        ];
        let loaded = false;
        for (const courseId of ordered) {
          try {
            const res = await api.get(`/courses/${courseId}/gradebook`);
            setGradebook(res.data || null);
            if (String(courseId) !== String(selectedCourseId)) {
              setSelectedCourseId(String(courseId));
            }
            loaded = true;
            break;
          } catch (err) {
            const status = err?.response?.status;
            if (status === 403) {
              setGradebookNotice(
                t("gradebook.accessDeniedNotice")
              );
              continue;
            }
            setGradebookError(await getApiErrorMessage(err, "Failed to load gradebook."));
            break;
          }
        }
        if (!loaded) {
          setGradebook(null);
          if (!gradebookError) {
            setGradebookNotice(t("gradebook.noAccessible"));
          }
        }
      } catch (err) {
        setGradebookError(await getApiErrorMessage(err, "Failed to load gradebook."));
      } finally {
        setGradebookLoading(false);
      }
    };
    loadGradebook();
  }, [selectedCourseId, courses, t]);

  const table = useMemo(() => {
    if (!gradebook) return { columns: [], rows: [] };
    const columns = gradebook.items || [];
    const entries = gradebook.entries || [];
    const rows = (gradebook.students || []).map((student) => {
      const row = {
        id: student.id,
        name: student.name || student.email,
        email: student.email,
      };
      columns.forEach((item) => {
        const entry = entries.find(
          (e) => e.gradeItemId === item.id && e.userId === student.id
        );
        row[item.id] = entry ? entry.pointsEarned : "—";
      });
      return row;
    });
    return { columns, rows };
  }, [gradebook]);

  const handleExport = () => {
    if (!gradebook) return;
    const lines = [];
    const header = ["Student", ...table.columns.map((c) => c.name)].join(",");
    lines.push(header);
    table.rows.forEach((row) => {
      const line = [row.name, ...table.columns.map((c) => row[c.id] ?? "—")].join(",");
      lines.push(line);
    });
    downloadCsv(`gradebook_course_${selectedCourseId}.csv`, lines.join("\n"));
  };

  const handleExportExcel = async () => {
    if (!selectedCourseId) return;
    setExportingExcel(true);
    try {
      const res = await api.get(`/courses/${selectedCourseId}/gradebook/export`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = `gradebook_${selectedCourseId}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setGradebookError(await getApiErrorMessage(err, 'Failed to export Excel.'));
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="card panel row" style={{ gap: 16, flexWrap: "wrap" }}>
        <div className="stack" style={{ minWidth: 240 }}>
          <label className="subtle small">Course</label>
          {coursesLoading ? (
            <div className="subtle">Loading courses...</div>
          ) : courses.length === 0 ? (
            <EmptyState
              title={t("assessment.noCoursesTitle")}
              description={t("assessment.noCoursesDesc")}
            />
          ) : (
            <select
              className="select"
              value={selectedCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value);
                localStorage.setItem("gradebookCourseId", e.target.value);
              }}
            >
              {(courses || []).map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          )}
          {coursesError && <ErrorBanner message={coursesError} />}
        </div>
        <button
          className="btn btn-secondary"
          type="button"
          onClick={handleExport}
          disabled={!gradebook || courses.length === 0}
        >
          {t("gradebook.exportCsv")}
        </button>
        <button
          className="btn btn-primary"
          type="button"
          onClick={handleExportExcel}
          disabled={!selectedCourseId || exportingExcel}
        >
          {exportingExcel ? "Exporting..." : "Export Excel"}
        </button>
      </div>

      {gradebookError && <ErrorBanner message={gradebookError} />}
      {gradebookNotice && <div className="notice warn">{gradebookNotice}</div>}
      {gradebookLoading ? (
        <div className="subtle">{t("gradebook.loading")}</div>
      ) : !gradebook || table.rows.length === 0 ? (
        <EmptyState
          title={t("gradebook.emptyTitle")}
          description={t("gradebook.emptyDescription")}
        />
      ) : (
        <div className="table-wrap">
          <table className="table sticky">
            <thead>
              <tr>
                <th>Student</th>
                {table.columns.map((col) => (
                  <th key={col.id}>{col.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  {table.columns.map((col) => (
                    <td key={`${row.id}-${col.id}`}>{row[col.id]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
