import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext.jsx";
import { getApiErrorMessage } from "../lib/apiError.js";
import { useToast } from "../components/Toast.jsx";
import WebcamMonitor from '../components/WebcamMonitor';
import "./ExamTakingPage.css";

/**
 * ExamTakingPage - Distraction-free, calm exam interface
 * 
 * Exam States:
 * - NOT_STARTED: Initial state, shows exam info
 * - CAMERA_CHECK: Pre-exam camera verification
 * - IN_PROGRESS: Active exam taking
 * - WARNING: Camera/network issue (exam continues)
 * - SUBMITTED: Post-submission read-only
 * - LOCKED: Exam unavailable
 */

// Exam state constants
const EXAM_STATES = {
    NOT_STARTED: "NOT_STARTED",
    CAMERA_CHECK: "CAMERA_CHECK",
    IN_PROGRESS: "IN_PROGRESS",
    WARNING: "WARNING",
    SUBMITTED: "SUBMITTED",
    LOCKED: "LOCKED",
};

export default function ExamTakingPage() {
    const { examId, attemptId } = useParams();
    const navigate = useNavigate();
    const { t } = useTranslation();
    const toast = useToast();
    const { user } = useAuth();

    // Exam State
    const [examState, setExamState] = useState(EXAM_STATES.NOT_STARTED);

    // Exam & Questions State
    const [exam, setExam] = useState(null);
    const [questions, setQuestions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Navigation State
    const [currentIndex, setCurrentIndex] = useState(0);
    const [showQuestionDrawer, setShowQuestionDrawer] = useState(false);

    // Answers State
    const [answers, setAnswers] = useState({});
    const [submitting, setSubmitting] = useState(false);
    const [showSubmitModal, setShowSubmitModal] = useState(false);
    const [submittedAt, setSubmittedAt] = useState(null);

    // Timer State
    const [remainingSeconds, setRemainingSeconds] = useState(null);
    const timerRef = useRef(null);

    // Camera Check State
    const [cameraStream, setCameraStream] = useState(null);
    const [cameraDevices, setCameraDevices] = useState([]);
    const [selectedDeviceId, setSelectedDeviceId] = useState("");
    const [cameraStatus, setCameraStatus] = useState("inactive"); // inactive, connecting, active, error
    const [cameraCheckError, setCameraCheckError] = useState(null);
    const videoRef = useRef(null);

    // Proctoring State (during exam)
    const [cameraActive, setCameraActive] = useState(false);
    const [cameraWarning, setCameraWarning] = useState(null);
    const [networkWarning, setNetworkWarning] = useState(null);
    const [integrityScore, setIntegrityScore] = useState(100);

    // Current question
    const currentQuestion = questions[currentIndex] || null;

    // Answered count
    const answeredCount = useMemo(() => {
        return Object.keys(answers).filter((qId) => {
            const ans = answers[qId];
            return ans !== undefined && ans !== null && ans !== "";
        }).length;
    }, [answers]);

    // Unanswered count
    const unansweredCount = questions.length - answeredCount;

    // Camera check functions
    const startCameraCheck = useCallback(async (deviceId = null) => {
        try {
            setCameraStatus("connecting");
            setCameraCheckError(null);

            // Stop existing stream
            if (cameraStream) {
                cameraStream.getTracks().forEach(track => track.stop());
            }

            // Get available devices
            const devices = await navigator.mediaDevices.enumerateDevices();
            const videoDevices = devices.filter(d => d.kind === "videoinput");
            setCameraDevices(videoDevices);

            // Request camera access
            const constraints = {
                video: deviceId ? { deviceId: { exact: deviceId } } : true
            };
            const stream = await navigator.mediaDevices.getUserMedia(constraints);
            setCameraStream(stream);
            setSelectedDeviceId(stream.getVideoTracks()[0]?.getSettings()?.deviceId || "");

            // Connect to video element
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }

            setCameraStatus("active");
            setCameraActive(true);
        } catch (err) {
            setCameraStatus("error");
            setCameraCheckError(err.message || "Camera not detected");
        }
    }, [cameraStream]);

    const stopCamera = useCallback(() => {
        if (cameraStream) {
            cameraStream.getTracks().forEach(track => track.stop());
            setCameraStream(null);
        }
        setCameraStatus("inactive");
        setCameraActive(false);
    }, [cameraStream]);

    const handleCameraDeviceChange = (deviceId) => {
        setSelectedDeviceId(deviceId);
        startCameraCheck(deviceId);
    };

    // Begin exam handler
    const handleBeginExam = () => {
        if (exam?.camera_required) {
            setExamState(EXAM_STATES.CAMERA_CHECK);
            startCameraCheck();
        } else {
            setExamState(EXAM_STATES.IN_PROGRESS);
        }
    };

    // Continue from camera check
    const handleContinueToExam = () => {
        setExamState(EXAM_STATES.IN_PROGRESS);
    };

    // Cancel exam
    const handleCancelExam = () => {
        stopCamera();
        navigate("/student");
    };

    // Load exam and questions
    useEffect(() => {
        async function loadExam() {
            try {
                setLoading(true);
                setError(null);

                // Load exam details
                const examRes = await api.get(`/api/exams/${examId}`);
                setExam(examRes.data);

                // Set timer from exam duration
                if (examRes.data.duration) {
                    setRemainingSeconds(examRes.data.duration * 60);
                }

                // Load questions for this attempt
                const questionsRes = await api.get(`/api/attempts/${attemptId}/questions`);
                setQuestions(questionsRes.data || []);

                // Load existing answers
                const answersRes = await api.get(`/api/attempts/${attemptId}/answers`);
                if (answersRes.data && Array.isArray(answersRes.data)) {
                    const answersMap = {};
                    answersRes.data.forEach((a) => {
                        answersMap[a.question_id || a.questionId] = a.answer;
                    });
                    setAnswers(answersMap);
                }
            } catch (err) {
                setError(getApiErrorMessage(err));
            } finally {
                setLoading(false);
            }
        }

        if (examId && attemptId) {
            loadExam();
        }
    }, [examId, attemptId]);

    // Timer countdown
    useEffect(() => {
        if (remainingSeconds === null || remainingSeconds <= 0) return;

        timerRef.current = setInterval(() => {
            setRemainingSeconds((prev) => {
                if (prev <= 1) {
                    clearInterval(timerRef.current);
                    handleSubmit(); // Auto-submit when time runs out
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(timerRef.current);
    }, [remainingSeconds !== null]);

    // Format time display
    const formatTime = (seconds) => {
        if (seconds === null) return "--:--";
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, "0")}`;
    };

    // Timer warning state
    const timerWarning = remainingSeconds !== null && remainingSeconds <= 300; // 5 min
    const timerCritical = remainingSeconds !== null && remainingSeconds <= 60; // 1 min

    // Keyboard navigation
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (showSubmitModal) return;

            switch (e.key) {
                case "ArrowLeft":
                    goToPrevious();
                    break;
                case "ArrowRight":
                    goToNext();
                    break;
                case "1":
                case "2":
                case "3":
                case "4":
                    if (currentQuestion?.type === "MCQ") {
                        const options = ["A", "B", "C", "D"];
                        selectAnswer(options[parseInt(e.key) - 1]);
                    }
                    break;
                default:
                    break;
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [currentIndex, currentQuestion, showSubmitModal]);

    // Navigation handlers
    const goToPrevious = () => {
        if (currentIndex > 0) {
            setCurrentIndex(currentIndex - 1);
        }
    };

    const goToNext = () => {
        if (currentIndex < questions.length - 1) {
            setCurrentIndex(currentIndex + 1);
        }
    };

    const goToQuestion = (index) => {
        setCurrentIndex(index);
        setShowQuestionDrawer(false);
    };

    // Answer handler
    const selectAnswer = useCallback(async (answer) => {
        if (!currentQuestion) return;

        const questionId = currentQuestion.id;
        setAnswers((prev) => ({ ...prev, [questionId]: answer }));

        // Save answer to server
        try {
            await api.post(`/api/attempts/${attemptId}/answers`, {
                question_id: questionId,
                answer: answer,
            });
        } catch (err) {
            setNetworkWarning("Connection unstable. Your answers are saved locally.");
            setTimeout(() => setNetworkWarning(null), 5000);
        }
    }, [currentQuestion, attemptId]);

    // Submit handler
    const handleSubmit = async () => {
        try {
            setSubmitting(true);
            await api.post(`/api/attempts/${attemptId}/submit`);
            stopCamera();
            setSubmittedAt(new Date());
            setExamState(EXAM_STATES.SUBMITTED);
            toast.success("Exam submitted successfully");
        } catch (err) {
            toast.error(getApiErrorMessage(err));
        } finally {
            setSubmitting(false);
            setShowSubmitModal(false);
        }
    };

    // Render option for MCQ
    const renderOption = (option, label) => {
        const isSelected = answers[currentQuestion?.id] === label;
        return (
            <button
                key={label}
                type="button"
                className={`exam-option ${isSelected ? "selected" : ""}`}
                onClick={() => selectAnswer(label)}
                aria-pressed={isSelected}
            >
                <span className="exam-option__radio" aria-hidden="true">
                    {isSelected ? "●" : "○"}
                </span>
                <span className="exam-option__text">{option}</span>
            </button>
        );
    };

    // Loading state
    if (loading) {
        return (
            <div className="exam-taking exam-taking--loading">
                <div className="loader">
                    <span className="loader__spinner" />
                    Loading exam...
                </div>
            </div>
        );
    }

    // Error state
    if (error) {
        return (
            <div className="exam-taking exam-taking--error">
                <div className="exam-error">
                    <h2>Unable to load exam</h2>
                    <p>{error}</p>
                    <button className="btn btn-primary" onClick={() => navigate("/student")}>
                        Return to Dashboard
                    </button>
                </div>
            </div>
        );
    }

    // NOT_STARTED state
    if (examState === EXAM_STATES.NOT_STARTED) {
        return (
            <div className="exam-taking exam-taking--not-started">
                <div className="exam-start-card">
                    <span className="exam-start-card__icon">📝</span>
                    <h1>{exam?.title || "Exam"}</h1>
                    <div className="exam-start-card__details">
                        <div className="exam-start-card__row">
                            <span>Duration</span>
                            <strong>{exam?.duration || "—"} minutes</strong>
                        </div>
                        <div className="exam-start-card__row">
                            <span>Questions</span>
                            <strong>{questions.length}</strong>
                        </div>
                        <div className="exam-start-card__row">
                            <span>Camera</span>
                            <strong>{exam?.camera_required ? "Required" : "Not required"}</strong>
                        </div>
                    </div>
                    <p className="exam-start-card__helper">
                        Your exam will begin when you click the button below.
                    </p>
                    <button className="btn btn-primary btn-lg" onClick={handleBeginExam}>
                        Begin Exam
                    </button>
                </div>
            </div>
        );
    }

    // CAMERA_CHECK state
    if (examState === EXAM_STATES.CAMERA_CHECK) {
        return (
            <div className="exam-taking exam-taking--camera-check">
                <div className="camera-check">
                    <h2><span aria-hidden="true">📷</span> Camera Setup</h2>

                    <div className="camera-check__preview">
                        <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            muted
                            className="camera-check__video"
                            aria-label="Camera preview"
                        />
                        {cameraStatus === "connecting" && (
                            <div className="camera-check__overlay">Connecting...</div>
                        )}
                        {cameraStatus === "error" && (
                            <div className="camera-check__overlay camera-check__overlay--error">
                                Camera not detected
                            </div>
                        )}
                    </div>

                    {cameraDevices.length > 1 && (
                        <label className="camera-check__selector">
                            <span>Camera:</span>
                            <select
                                value={selectedDeviceId}
                                onChange={(e) => handleCameraDeviceChange(e.target.value)}
                            >
                                {cameraDevices.map((device) => (
                                    <option key={device.deviceId} value={device.deviceId}>
                                        {device.label || `Camera ${device.deviceId.slice(0, 8)}`}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}

                    <div className="camera-check__status" role="status" aria-live="polite">
                        <span className={`status-dot ${cameraStatus === "active" ? "active" : cameraStatus === "connecting" ? "connecting" : "error"}`} />
                        {cameraStatus === "active" && "Camera active"}
                        {cameraStatus === "connecting" && "Connecting..."}
                        {cameraStatus === "error" && (cameraCheckError || "Camera not detected")}
                    </div>

                    <p className="camera-check__helper">
                        Please ensure your face is visible in the preview.
                    </p>

                    <div className="camera-check__actions">
                        <button className="btn btn-secondary" onClick={handleCancelExam}>
                            Cancel
                        </button>
                        <button className="btn btn-secondary" onClick={() => startCameraCheck()}>
                            Retry
                        </button>
                        <button
                            className="btn btn-primary"
                            onClick={handleContinueToExam}
                            disabled={cameraStatus !== "active"}
                        >
                            Continue to Exam
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // SUBMITTED state
    if (examState === EXAM_STATES.SUBMITTED) {
        return (
            <div className="exam-taking exam-taking--submitted">
                <div className="exam-submitted">
                    <span className="exam-submitted__icon">✓</span>
                    <h1>Exam Submitted</h1>
                    <p className="exam-submitted__message">
                        Thank you for completing your exam. Your responses have been recorded.
                    </p>
                    <div className="exam-submitted__details">
                        <div className="exam-submitted__row">
                            <span>Answered</span>
                            <strong>{answeredCount} of {questions.length} questions</strong>
                        </div>
                        <div className="exam-submitted__row">
                            <span>Submitted at</span>
                            <strong>{submittedAt?.toLocaleTimeString() || "—"}</strong>
                        </div>
                    </div>
                    <button className="btn btn-primary" onClick={() => navigate("/student")}>
                        Return to Dashboard
                    </button>
                </div>
            </div>
        );
    }

    // LOCKED state
    if (examState === EXAM_STATES.LOCKED) {
        return (
            <div className="exam-taking exam-taking--locked">
                <div className="exam-locked">
                    <span className="exam-locked__icon">🔒</span>
                    <h1>Exam Locked</h1>
                    <p>This exam is currently unavailable.</p>
                    <p className="exam-locked__helper">
                        Contact your instructor for support.
                    </p>
                    <button className="btn btn-primary" onClick={() => navigate("/student")}>
                        Return to Dashboard
                    </button>
                </div>
            </div>
        );
    }

    // IN_PROGRESS and WARNING states - Main exam interface
    return (
        <div className={`exam-taking ${examState === EXAM_STATES.WARNING ? "exam-taking--warning" : ""}`}>
            {/* Proctoring Monitor - Article 11.2 Integration */}
            {exam?.proctoring_required && (
                <WebcamMonitor
                    attemptId={attemptId}
                    onIntegrityUpdate={setIntegrityScore}
                />
            )}

            {/* Proctoring Warning Banner */}
            {cameraWarning && (
                <div className="exam-warning-banner" role="alert">
                    <span>⚠</span> {cameraWarning}
                </div>
            )}

            {/* Proctoring Integrity Warning */}
            {integrityScore < 70 && (
                <div className="exam-warning-banner exam-warning-banner--critical" role="alert">
                    <span>🛑</span> Low Integrity Score! Please focus on the exam.
                </div>
            )}

            {/* Network Warning Toast */}
            {networkWarning && (
                <div className="exam-toast" role="status" aria-live="polite">
                    {networkWarning}
                </div>
            )}

            {/* Sticky Header */}
            <header className="exam-header">
                <div className="exam-header__left">
                    <h1 className="exam-header__title">{exam?.title || "Exam"}</h1>
                </div>

                <div className="exam-header__center">
                    <div
                        className={`exam-timer ${timerWarning ? "warning" : ""} ${timerCritical ? "critical" : ""}`}
                        role="timer"
                        aria-live="polite"
                        aria-label={`${formatTime(remainingSeconds)} remaining`}
                    >
                        <span className="exam-timer__icon" aria-hidden="true">⏱</span>
                        <span className="exam-timer__time">{formatTime(remainingSeconds)}</span>
                    </div>

                    <div
                        className="exam-progress"
                        role="progressbar"
                        aria-valuenow={currentIndex + 1}
                        aria-valuemin={1}
                        aria-valuemax={questions.length}
                    >
                        <div className="exam-progress__bar">
                            {questions.map((_, i) => (
                                <div
                                    key={i}
                                    className={`exam-progress__segment ${i <= currentIndex ? "filled" : ""} ${answers[questions[i]?.id] ? "answered" : ""}`}
                                />
                            ))}
                        </div>
                        <span className="exam-progress__text">
                            {currentIndex + 1} / {questions.length}
                        </span>
                    </div>
                </div>

                <div className="exam-header__right">
                    <div
                        className={`exam-camera ${cameraActive ? "active" : "inactive"}`}
                        aria-label={cameraActive ? "Camera active" : "Camera inactive"}
                    >
                        <span aria-hidden="true">📷</span>
                        <span className="exam-camera__dot" />
                    </div>
                </div>
            </header>

            {/* Question Area */}
            <main className="exam-main">
                {currentQuestion ? (
                    <div className="exam-question" role="region" aria-labelledby="question-title">
                        <div className="exam-question__header">
                            <span id="question-title" className="exam-question__number">
                                Question {currentIndex + 1}
                            </span>
                            <span className="exam-question__points">
                                {currentQuestion.points || 1} {currentQuestion.points === 1 ? "point" : "points"}
                            </span>
                        </div>

                        <p className="exam-question__text">
                            {currentQuestion.question_text || currentQuestion.questionText || currentQuestion.prompt}
                        </p>

                        {/* MCQ Options */}
                        {currentQuestion.type === "MCQ" && (
                            <div className="exam-options" role="radiogroup" aria-label="Answer options">
                                {renderOption(currentQuestion.option_a || currentQuestion.optionA, "A")}
                                {renderOption(currentQuestion.option_b || currentQuestion.optionB, "B")}
                                {renderOption(currentQuestion.option_c || currentQuestion.optionC, "C")}
                                {renderOption(currentQuestion.option_d || currentQuestion.optionD, "D")}
                            </div>
                        )}

                        {/* True/False */}
                        {currentQuestion.type === "TRUE_FALSE" && (
                            <div className="exam-options" role="radiogroup" aria-label="Answer options">
                                {renderOption("True", "TRUE")}
                                {renderOption("False", "FALSE")}
                            </div>
                        )}

                        {/* Short/Long Answer */}
                        {(currentQuestion.type === "SHORT_ANSWER" || currentQuestion.type === "LONG_ANSWER") && (
                            <textarea
                                className="exam-textarea"
                                value={answers[currentQuestion.id] || ""}
                                onChange={(e) => selectAnswer(e.target.value)}
                                placeholder="Type your answer here..."
                                rows={currentQuestion.type === "LONG_ANSWER" ? 8 : 3}
                            />
                        )}
                    </div>
                ) : (
                    <div className="exam-empty">
                        <p>No questions available.</p>
                    </div>
                )}
            </main>

            {/* Navigation Footer */}
            <footer className="exam-footer">
                <button
                    type="button"
                    className="btn btn-ghost exam-footer__drawer-toggle"
                    onClick={() => setShowQuestionDrawer(!showQuestionDrawer)}
                    aria-expanded={showQuestionDrawer}
                    aria-controls="question-drawer"
                >
                    <span aria-hidden="true">☰</span>
                    <span className="sr-only">Questions</span>
                </button>

                <div className="exam-footer__nav">
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={goToPrevious}
                        disabled={currentIndex === 0}
                    >
                        ← Previous
                    </button>
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={goToNext}
                        disabled={currentIndex === questions.length - 1}
                    >
                        Next →
                    </button>
                </div>

                <button
                    type="button"
                    className="btn btn-primary exam-footer__submit"
                    onClick={() => setShowSubmitModal(true)}
                >
                    Submit Exam
                </button>
            </footer>

            {/* Question Drawer */}
            {showQuestionDrawer && (
                <div
                    id="question-drawer"
                    className="exam-drawer"
                    role="dialog"
                    aria-label="Question navigator"
                >
                    <div className="exam-drawer__header">
                        <h3>Questions</h3>
                        <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => setShowQuestionDrawer(false)}
                        >
                            ✕
                        </button>
                    </div>
                    <div className="exam-drawer__grid">
                        {questions.map((q, i) => (
                            <button
                                key={q.id}
                                type="button"
                                className={`exam-drawer__item ${i === currentIndex ? "current" : ""} ${answers[q.id] ? "answered" : ""}`}
                                onClick={() => goToQuestion(i)}
                            >
                                {i + 1}
                            </button>
                        ))}
                    </div>
                    <div className="exam-drawer__legend">
                        <span><span className="dot answered" /> Answered</span>
                        <span><span className="dot current" /> Current</span>
                        <span><span className="dot" /> Unanswered</span>
                    </div>
                </div>
            )}

            {/* Submit Confirmation Modal */}
            {showSubmitModal && (
                <div className="exam-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="submit-modal-title">
                    <div className="exam-modal">
                        <h2 id="submit-modal-title">Submit Your Exam</h2>
                        <p>You are about to submit your exam.</p>
                        <p className="exam-modal__progress">
                            You have answered <strong>{answeredCount}</strong> of <strong>{questions.length}</strong> questions.
                        </p>
                        <p className="exam-modal__warning">
                            Once submitted, you cannot change your answers.
                        </p>
                        <div className="exam-modal__actions">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => setShowSubmitModal(false)}
                                disabled={submitting}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={handleSubmit}
                                disabled={submitting}
                            >
                                {submitting ? "Submitting..." : "Submit Exam"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
