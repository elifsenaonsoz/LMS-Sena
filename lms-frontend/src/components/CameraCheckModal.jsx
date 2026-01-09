import { useEffect, useRef } from "react";

export default function CameraCheckModal({
  open,
  stream,
  error,
  onContinue,
  onCancel,
  loading,
}) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const video = videoRef.current;
    if (video && stream) {
      video.srcObject = stream;
      video.play().catch(() => {});
    }
  }, [open, stream]);

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 50,
      }}
    >
      <div
        style={{
          width: "min(560px, 92vw)",
          background: "var(--panel)",
          borderRadius: 16,
          padding: 20,
          boxShadow: "0 18px 60px rgba(0,0,0,.25)",
        }}
      >
        <div className="h3" style={{ marginBottom: 8 }}>
          Camera Check
        </div>
        <div className="subtle small" style={{ marginBottom: 12 }}>
          We will capture periodic snapshots during the exam.
        </div>
        <div
          style={{
            background: "var(--card)",
            borderRadius: 12,
            padding: 8,
            border: "1px solid var(--border)",
          }}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ width: "100%", borderRadius: 8, background: "#000" }}
          />
        </div>
        {error ? (
          <div className="pill danger" style={{ marginTop: 12 }}>
            {error}
          </div>
        ) : null}
        <div className="row" style={{ marginTop: 16, gap: 8 }}>
          <button className="btn btn-ghost" type="button" onClick={onCancel}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            type="button"
            onClick={onContinue}
            disabled={!stream || loading}
          >
            {loading ? "Starting..." : "Continue"}
          </button>
        </div>
      </div>
    </div>
  );
}
