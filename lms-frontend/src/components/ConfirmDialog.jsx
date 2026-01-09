import { useEffect, useMemo, useRef } from "react";
import { lockBodyScroll, unlockBodyScroll } from "../lib/overlay.js";

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  danger = false,
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null);
  const confirmRef = useRef(null);
  const cancelRef = useRef(null);
  const previousFocusRef = useRef(null);
  const labelId = useMemo(() => `dialog-title-${Math.random().toString(36).slice(2)}`, []);
  const descId = useMemo(() => `dialog-desc-${Math.random().toString(36).slice(2)}`, []);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement;
    lockBodyScroll();

    const focusTarget = danger ? cancelRef.current : confirmRef.current;
    setTimeout(() => focusTarget?.focus(), 0);

    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel?.();
      }
      if (event.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex=\"-1\"])'
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      unlockBodyScroll();
      if (previousFocusRef.current && previousFocusRef.current.focus) {
        previousFocusRef.current.focus();
      }
    };
  }, [open, onCancel, danger]);

  if (!open) return null;

  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div
        className="dialog panel stack"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        aria-describedby={descId}
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h2" id={labelId}>{title}</div>
        <div className="subtle" id={descId}>{message}</div>
        <div className="dialog-actions">
          <button className="btn btn-ghost" type="button" onClick={onCancel} ref={cancelRef}>
            {cancelText}
          </button>
          <button
            className={danger ? "btn btn-danger" : "btn"}
            type="button"
            onClick={onConfirm}
            ref={confirmRef}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
