/**
 * OMR V2 - ProcessingView Component
 * İşlem adımları ve ilerleme gösterimi
 */

import { PROCESSING_STEPS } from '../types.js';

const STEP_LABELS = {
    loading: 'Görüntü yükleniyor...',
    grayscale: 'Gri tonlamaya dönüştürülüyor...',
    blur: 'Gürültü azaltılıyor...',
    edge_detection: 'Kenarlar tespit ediliyor...',
    contour_detection: 'Konturlar bulunuyor...',
    corner_detection: 'Köşeler tespit ediliyor...',
    perspective_correction: 'Perspektif düzeltiliyor...',
    thresholding: 'Eşikleme uygulanıyor...',
    bubble_detection: 'Bubble\'lar algılanıyor...',
    scoring: 'Sonuçlar hesaplanıyor...',
    complete: 'Tamamlandı!',
    error: 'Hata oluştu'
};

/**
 * @param {Object} props
 * @param {string} props.currentStep
 * @param {number} props.progress
 * @param {string|null} props.error
 * @param {boolean} props.debugMode
 * @param {string|null} props.thresholdMethod
 */
export default function ProcessingView({
    currentStep,
    progress,
    error,
    debugMode = false,
    thresholdMethod = null
}) {
    const stepIndex = PROCESSING_STEPS.indexOf(currentStep);
    const isComplete = currentStep === 'complete';
    const isError = currentStep === 'error' || error;

    return (
        <div className={`omr-processing ${isComplete ? 'complete' : ''} ${isError ? 'error' : ''}`}>
            <div className="omr-processing-header">
                <h3>İşlem Durumu</h3>
                {debugMode && <span className="omr-debug-badge">DEBUG</span>}
            </div>

            <div className="omr-progress-bar">
                <div
                    className="omr-progress-fill"
                    style={{ width: `${progress}%` }}
                />
            </div>

            <div className="omr-steps">
                {PROCESSING_STEPS.filter(s => s !== 'error').map((step, index) => {
                    const isActive = step === currentStep;
                    const isDone = stepIndex > index || isComplete;

                    return (
                        <div
                            key={step}
                            className={`omr-step ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}`}
                        >
                            <div className="omr-step-indicator">
                                {isDone ? (
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <polyline points="20,6 9,17 4,12" />
                                    </svg>
                                ) : (
                                    <span>{index + 1}</span>
                                )}
                            </div>
                            <span className="omr-step-label">{STEP_LABELS[step]}</span>
                        </div>
                    );
                })}
            </div>

            {thresholdMethod && debugMode && (
                <div className="omr-threshold-info">
                    <span>Threshold Method: </span>
                    <code>{thresholdMethod}</code>
                </div>
            )}

            {error && (
                <div className="omr-error-box">
                    <strong>Hata:</strong> {error}
                </div>
            )}

            {isComplete && !error && (
                <div className="omr-success-box">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                        <polyline points="22,4 12,14.01 9,11.01" />
                    </svg>
                    <span>İşlem başarıyla tamamlandı!</span>
                </div>
            )}
        </div>
    );
}
