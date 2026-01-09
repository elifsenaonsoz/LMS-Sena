import { useState } from "react";
import "./IntegrityTimeline.css";

/**
 * IntegrityTimeline - Post-exam transparency and accountability
 * 
 * Displays chronological exam events with severity indicators.
 * Allows instructors to mark attempts and add internal notes.
 */

// Event severity levels
const SEVERITY = {
    INFO: "info",
    WARNING: "warning",
    CRITICAL: "critical",
};

// Event type definitions with display text
const EVENT_TYPES = {
    exam_started: { text: "Exam started", textTr: "Sınav başladı", severity: SEVERITY.INFO },
    camera_connected: { text: "Camera connected", textTr: "Kamera bağlandı", severity: SEVERITY.INFO },
    camera_disconnected: { text: "Camera disconnected", textTr: "Kamera bağlantısı kesildi", severity: SEVERITY.WARNING },
    camera_reconnected: { text: "Camera reconnected", textTr: "Kamera yeniden bağlandı", severity: SEVERITY.INFO },
    network_unstable: { text: "Network unstable", textTr: "Ağ bağlantısı kararsız", severity: SEVERITY.WARNING },
    network_restored: { text: "Network restored", textTr: "Ağ bağlantısı düzeldi", severity: SEVERITY.INFO },
    tab_focus_lost: { text: "Tab focus lost", textTr: "Sekme odağı kayboldu", severity: SEVERITY.WARNING },
    tab_focus_restored: { text: "Tab focus restored", textTr: "Sekme odağı geri geldi", severity: SEVERITY.INFO },
    exam_submitted: { text: "Exam submitted", textTr: "Sınav gönderildi", severity: SEVERITY.INFO },
    exam_auto_submitted: { text: "Exam auto-submitted (time expired)", textTr: "Sınav otomatik gönderildi (süre doldu)", severity: SEVERITY.INFO },
    session_expired: { text: "Session expired", textTr: "Oturum süresi doldu", severity: SEVERITY.CRITICAL },
    multiple_devices: { text: "Activity from another device", textTr: "Başka bir cihazdan etkinlik", severity: SEVERITY.CRITICAL },
};

// Review status options
const REVIEW_STATUS = {
    NOT_REVIEWED: "not_reviewed",
    CLEAN: "clean",
    NEEDS_REVIEW: "needs_review",
};

export default function IntegrityTimeline({
    events = [],
    snapshots = [],
    attemptId,
    initialStatus = REVIEW_STATUS.NOT_REVIEWED,
    initialNote = "",
    onStatusChange,
    onNoteChange,
    language = "en",
}) {
    const [reviewStatus, setReviewStatus] = useState(initialStatus);
    const [showNoteModal, setShowNoteModal] = useState(false);
    const [noteText, setNoteText] = useState(initialNote);
    const [showSnapshotModal, setShowSnapshotModal] = useState(false);
    const [selectedSnapshotIndex, setSelectedSnapshotIndex] = useState(0);

    // Count events by severity
    const warningCount = events.filter(
        (e) => EVENT_TYPES[e.type]?.severity === SEVERITY.WARNING
    ).length;
    const criticalCount = events.filter(
        (e) => EVENT_TYPES[e.type]?.severity === SEVERITY.CRITICAL
    ).length;

    // Format timestamp
    const formatTime = (timestamp) => {
        if (!timestamp) return "—";
        const date = new Date(timestamp);
        return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    };

    // Format duration
    const formatDuration = (seconds) => {
        if (!seconds) return null;
        if (seconds < 60) return `${seconds} sec`;
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}m ${secs}s`;
    };

    // Get event display text
    const getEventText = (event) => {
        const eventDef = EVENT_TYPES[event.type];
        if (!eventDef) return event.type;
        return language === "tr" ? eventDef.textTr : eventDef.text;
    };

    // Get event severity
    const getEventSeverity = (event) => {
        return EVENT_TYPES[event.type]?.severity || SEVERITY.INFO;
    };

    // Handle status change
    const handleStatusChange = (status) => {
        if (status === "add_note") {
            setShowNoteModal(true);
            return;
        }
        setReviewStatus(status);
        onStatusChange?.(status);
    };

    // Handle note save
    const handleSaveNote = () => {
        onNoteChange?.(noteText);
        setShowNoteModal(false);
    };

    // Snapshot navigation
    const openSnapshot = (index) => {
        setSelectedSnapshotIndex(index);
        setShowSnapshotModal(true);
    };

    const navigateSnapshot = (direction) => {
        const newIndex = selectedSnapshotIndex + direction;
        if (newIndex >= 0 && newIndex < snapshots.length) {
            setSelectedSnapshotIndex(newIndex);
        }
    };

    return (
        <div className="integrity-timeline">
            {/* Header */}
            <div className="integrity-timeline__header">
                <h3>Integrity Timeline</h3>
                <div className="integrity-timeline__actions">
                    <select
                        className="integrity-timeline__status-select"
                        value={reviewStatus}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        aria-label="Review status"
                    >
                        <option value={REVIEW_STATUS.NOT_REVIEWED}>— Select status —</option>
                        <option value={REVIEW_STATUS.CLEAN}>✓ Mark as Clean</option>
                        <option value={REVIEW_STATUS.NEEDS_REVIEW}>⚠ Needs Review</option>
                        <option value="add_note">✎ Add Note</option>
                    </select>
                    {reviewStatus === REVIEW_STATUS.CLEAN && (
                        <span className="integrity-badge integrity-badge--clean">✓ Clean</span>
                    )}
                    {reviewStatus === REVIEW_STATUS.NEEDS_REVIEW && (
                        <span className="integrity-badge integrity-badge--warning">⚠ Needs Review</span>
                    )}
                </div>
            </div>

            {/* Timeline Events */}
            <div className="integrity-timeline__events" role="list">
                {events.length === 0 ? (
                    <div className="integrity-timeline__empty">No events recorded.</div>
                ) : (
                    events.map((event, index) => {
                        const severity = getEventSeverity(event);
                        return (
                            <div
                                key={event.id || index}
                                className={`integrity-event integrity-event--${severity}`}
                                role="listitem"
                            >
                                <span
                                    className="integrity-event__indicator"
                                    aria-label={severity}
                                />
                                <time className="integrity-event__time" dateTime={event.timestamp}>
                                    {formatTime(event.timestamp)}
                                </time>
                                <span className="integrity-event__text">
                                    {getEventText(event)}
                                    {event.duration && (
                                        <span className="integrity-event__duration">
                                            ({formatDuration(event.duration)})
                                        </span>
                                    )}
                                </span>
                                <span className={`integrity-event__severity integrity-event__severity--${severity}`}>
                                    {severity.toUpperCase()}
                                </span>
                            </div>
                        );
                    })
                )}
            </div>

            {/* Summary */}
            <div className="integrity-timeline__summary">
                <span>Summary: </span>
                <span className={warningCount > 0 ? "text-warning" : ""}>
                    {warningCount} {warningCount === 1 ? "warning" : "warnings"}
                </span>
                <span>, </span>
                <span className={criticalCount > 0 ? "text-critical" : ""}>
                    {criticalCount} critical {criticalCount === 1 ? "event" : "events"}
                </span>
            </div>

            {/* Snapshots (if available) */}
            {snapshots.length > 0 && (
                <div className="integrity-snapshots">
                    <h4>Snapshots ({snapshots.length})</h4>
                    <div className="integrity-snapshots__strip">
                        {snapshots.map((snapshot, index) => (
                            <button
                                key={snapshot.id || index}
                                type="button"
                                className="integrity-snapshots__thumbnail"
                                onClick={() => openSnapshot(index)}
                                aria-label={`View snapshot at ${formatTime(snapshot.timestamp)}`}
                            >
                                <img src={snapshot.thumbnailUrl || snapshot.url} alt="" />
                                <span className="integrity-snapshots__timestamp">
                                    {formatTime(snapshot.timestamp)}
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Internal Note Display */}
            {noteText && (
                <div className="integrity-note">
                    <strong>Internal Note:</strong>
                    <p>{noteText}</p>
                    <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setShowNoteModal(true)}
                    >
                        Edit
                    </button>
                </div>
            )}

            {/* Note Modal */}
            {showNoteModal && (
                <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="note-modal-title">
                    <div className="modal">
                        <h2 id="note-modal-title">Add Internal Note</h2>
                        <p className="modal__subtitle">Note (not visible to student):</p>
                        <textarea
                            className="textarea"
                            value={noteText}
                            onChange={(e) => setNoteText(e.target.value)}
                            rows={4}
                            placeholder="Enter your note here..."
                        />
                        <div className="modal__actions">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => setShowNoteModal(false)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={handleSaveNote}
                            >
                                Save Note
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Snapshot Modal */}
            {showSnapshotModal && snapshots.length > 0 && (
                <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="snapshot-modal-title">
                    <div className="modal modal--large">
                        <div className="modal__header">
                            <h2 id="snapshot-modal-title">
                                Snapshot - {formatTime(snapshots[selectedSnapshotIndex]?.timestamp)}
                            </h2>
                            <div className="modal__nav">
                                <button
                                    type="button"
                                    className="btn btn-ghost"
                                    onClick={() => navigateSnapshot(-1)}
                                    disabled={selectedSnapshotIndex === 0}
                                    aria-label="Previous snapshot"
                                >
                                    ←
                                </button>
                                <span>{selectedSnapshotIndex + 1} / {snapshots.length}</span>
                                <button
                                    type="button"
                                    className="btn btn-ghost"
                                    onClick={() => navigateSnapshot(1)}
                                    disabled={selectedSnapshotIndex === snapshots.length - 1}
                                    aria-label="Next snapshot"
                                >
                                    →
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-ghost"
                                    onClick={() => setShowSnapshotModal(false)}
                                    aria-label="Close"
                                >
                                    ✕
                                </button>
                            </div>
                        </div>
                        <div className="modal__body">
                            <img
                                src={snapshots[selectedSnapshotIndex]?.url}
                                alt={`Snapshot at ${formatTime(snapshots[selectedSnapshotIndex]?.timestamp)}`}
                                className="snapshot-image"
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
