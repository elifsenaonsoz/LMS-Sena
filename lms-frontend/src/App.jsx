import { Component } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import AdminPage from "./pages/AdminPage.jsx";
import InstructorPage from "./pages/InstructorPage.jsx";
import InstructorExamResults from "./pages/InstructorExamResults.jsx";
import AttemptDetail from "./pages/AttemptDetail.jsx";
import StudentPage from "./pages/StudentPage.jsx";
import ExamTakingPage from "./pages/ExamTakingPage.jsx";
import DebugPage from "./pages/DebugPage.jsx";
import CourseContentBuilderPage from "./pages/CourseContentBuilderPage.jsx";
import CourseViewerPage from "./pages/CourseViewerPage.jsx";
import GradebookPage from "./pages/GradebookPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import QuestionBankPage from "./pages/QuestionBankPage.jsx";
import AssignmentsPage from "./pages/AssignmentsPage.jsx";
import ResultsPage from "./pages/ResultsPage.jsx";
import ReportsPage from "./pages/ReportsPage.jsx";
import OMRV2 from "./modules/omr_v2/index.jsx";
import UsersPage from "./pages/UsersPage.jsx";
import FeatureDashboard from "./pages/FeatureDashboard.jsx";
import ProctoringReportPage from "./pages/ProctoringReportPage.jsx";
import { canAccess, normalizeRole } from "./lib/roles.js";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error("UI error:", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <FallbackPanel
          message="Render error"
          details={this.state.error?.message || String(this.state.error)}
        />
      );
    }
    return this.props.children;
  }
}

function FallbackPanel({ message, details }) {
  return (
    <div
      style={{
        fontFamily: "system-ui, -apple-system, sans-serif",
        minHeight: "100vh",
        background: "#f9fafb",
        color: "#111827",
        display: "grid",
        placeItems: "center",
        padding: 24,
      }}
    >
      <div
        style={{
          border: "1px solid #fecdd3",
          background: "#fff1f2",
          borderRadius: 12,
          padding: 16,
          maxWidth: 720,
          width: "100%",
        }}
      >
        <h1 style={{ margin: "0 0 8px" }}>Frontend OK (with errors)</h1>
        <p style={{ margin: "0 0 12px", color: "#b91c1c" }}>{message}</p>
        <pre
          style={{
            margin: 0,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            fontSize: 14,
            color: "#7f1d1d",
          }}
        >
          {details}
        </pre>
      </div>
    </div>
  );
}

function HomeRedirect() {
  const { token, user } = useAuth();
  if (!token) return <Navigate to="/login" replace />;
  const normalized = normalizeRole(user?.role);
  if (canAccess(normalized, "admin")) return <Navigate to="/dashboard" replace />;
  if (canAccess(normalized, "instructor")) return <Navigate to="/dashboard" replace />;
  if (canAccess(normalized, "student")) return <Navigate to="/dashboard" replace />;
  return <Navigate to="/debug" replace />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR", "STUDENT"]}>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/debug"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <DebugPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <AdminPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/system-status"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <FeatureDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/users"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <UsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor"
          element={
            <ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}>
              <InstructorPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/question-bank"
          element={
            <ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}>
              <QuestionBankPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assignments"
          element={
            <ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}>
              <AssignmentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/results"
          element={
            <ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}>
              <ResultsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/omr-v2"
          element={
            <ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}>
              <OMRV2 />
            </ProtectedRoute>
          }
        />
        <Route
          path="/gradebook"
          element={
            <ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}>
              <GradebookPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/exams/:examId/results"
          element={
            <ProtectedRoute allowedRoles={["INSTRUCTOR"]}>
              <InstructorExamResults />
            </ProtectedRoute>
          }
        />
        <Route
          path="/attempts/:attemptId"
          element={
            <ProtectedRoute allowedRoles={["INSTRUCTOR"]}>
              <AttemptDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/attempts/:attemptId/proctoring"
          element={
            <ProtectedRoute allowedRoles={["INSTRUCTOR"]}>
              <ProctoringReportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/student"
          element={
            <ProtectedRoute allowedRoles={["STUDENT", "GUEST"]}>
              <StudentPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/exam/:examId/attempt/:attemptId"
          element={
            <ProtectedRoute allowedRoles={["STUDENT"]}>
              <ExamTakingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/courses/:courseId/builder"
          element={
            <ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}>
              <CourseContentBuilderPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/courses/:courseId"
          element={
            <ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR", "STUDENT"]}>
              <CourseViewerPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ErrorBoundary>
  );
}
