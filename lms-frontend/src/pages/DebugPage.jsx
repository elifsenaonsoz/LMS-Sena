import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../lib/api";
import AppShell from "../components/AppShell.jsx";

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || "";

export default function DebugPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const locationText = useMemo(() => {
    if (typeof window === "undefined") return "";
    return window.location.href;
  }, []);

  const runCall = async (path, requiresAuth = false) => {
    setLoading(true);
    setResult(null);
    try {
      const response = await api.get(path);
      setResult({
        ok: true,
        endpoint: path,
        requiresAuth,
        status: response.status,
        data: response.data,
        apiBaseUrl,
      });
    } catch (error) {
      setResult({
        ok: false,
        endpoint: path,
        requiresAuth,
        message: error?.message,
        code: error?.code,
        status: error?.response?.status,
        responseData: error?.response?.data,
        apiBaseUrl,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell title="Debug Panel" subtitle="Quick checks and navigation shortcuts.">
      <div className="panel stack-lg" style={{ padding: 16 }}>
          <h1 style={{ margin: "0 0 12px" }}>Frontend OK</h1>
          <p className="subtle" style={{ margin: "0 0 12px" }}>
            Quick debug panel (always visible).
          </p>
          <div style={{ display: "grid", gap: 8 }}>
            <InfoRow label="Current URL" value={locationText} />
            <InfoRow label="API base URL" value={apiBaseUrl || "missing"} />
            {!apiBaseUrl && (
              <div className="notice error">VITE_API_BASE_URL missing</div>
            )}
          </div>
          <div style={{ marginTop: 16, display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => runCall("/health", false)}
              disabled={loading}
              className="btn"
            >
              {loading ? "Loading..." : "Call GET /health"}
            </button>
            <button
              type="button"
              onClick={() => runCall("/courses", true)}
              disabled={loading}
              className="btn"
            >
              {loading ? "Loading..." : "Call GET /courses"}
            </button>
            <span className="subtle" style={{ margin: "auto 0" }}>
              Shows response or error below.
            </span>
          </div>
          <div className="divider" />
          <div className="stack">
            <div className="h2">Quick Links</div>
            <div className="row" style={{ flexWrap: "wrap" }}>
              <button className="btn btn-secondary" type="button" onClick={() => navigate("/instructor")}>
                Open Question Bank
              </button>
              <button className="btn btn-secondary" type="button" onClick={() => navigate("/instructor")}>
                Open Reports
              </button>
              <button className="btn btn-secondary" type="button" onClick={() => navigate("/instructor")}>
                Open Exam Results
              </button>
            </div>
          </div>
          {result && (
            <pre
              style={{
                marginTop: 12,
                padding: 12,
                background: "rgba(15, 23, 42, 0.6)",
                color: result.ok ? "var(--ok)" : "var(--danger)",
                borderRadius: 10,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontSize: 14,
                border: "1px solid var(--border)",
              }}
            >
              {JSON.stringify(result, null, 2)}
            </pre>
          )}
      </div>
    </AppShell>
  );
}

function InfoRow({ label, value }) {
  return (
    <div className="row-between">
      <span className="subtle small">{label}</span>
      <span style={{ fontWeight: 600, textAlign: "right" }}>{value}</span>
    </div>
  );
}
