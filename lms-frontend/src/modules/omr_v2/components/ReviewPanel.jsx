/**
 * OMR V2 - ReviewPanel Component
 * Sonuç inceleme, güven gösterimi, belirsiz cevaplar
 */

import { CONFIDENCE_THRESHOLDS, indexToOption } from '../types.js';
import { getConfidenceLevel } from '../core/confidence-scorer.js';

/**
 * @param {Object} props
 * @param {import('../types.js').PageResult} props.pageResult
 * @param {string|null} props.overlayImage
 * @param {boolean} props.showDebugOverlay
 */
export default function ReviewPanel({ pageResult, overlayImage, showDebugOverlay = false }) {
    if (!pageResult) {
        return (
            <div className="omr-review-empty">
                <p>Henüz sonuç yok. Görüntü yükleyip işleyin.</p>
            </div>
        );
    }

    const { questions, stats, overallConfidence } = pageResult;
    const confidenceLevel = getConfidenceLevel(overallConfidence);

    return (
        <div className="omr-review">
            {/* Summary Stats */}
            <div className="omr-review-summary">
                {stats.scorePct !== undefined ? (
                    <>
                        <div className="omr-stat-card correct" style={{ borderColor: '#22c55e', color: '#22c55e' }}>
                            <span className="omr-stat-value">{stats.correct}</span>
                            <span className="omr-stat-label">Doğru</span>
                        </div>
                        <div className="omr-stat-card wrong" style={{ borderColor: '#ef4444', color: '#ef4444' }}>
                            <span className="omr-stat-value">{stats.wrong}</span>
                            <span className="omr-stat-label">Yanlış</span>
                        </div>
                        <div className="omr-stat-card score" style={{ borderColor: '#3b82f6', color: '#3b82f6' }}>
                            <span className="omr-stat-value">%{stats.scorePct}</span>
                            <span className="omr-stat-label">Puan</span>
                        </div>
                    </>
                ) : (
                    <>
                        <div className="omr-stat-card marked">
                            <span className="omr-stat-value">{stats.marked}</span>
                            <span className="omr-stat-label">İşaretli</span>
                        </div>
                        <div className="omr-stat-card blank">
                            <span className="omr-stat-value">{stats.blank}</span>
                            <span className="omr-stat-label">Boş</span>
                        </div>
                    </>
                )}

                <div className="omr-stat-card invalid">
                    <span className="omr-stat-value">{stats.invalid || stats.ambiguous || 0}</span>
                    <span className="omr-stat-label">Geçersiz</span>
                </div>
                <div className={`omr-stat-card confidence ${confidenceLevel}`}>
                    <span className="omr-stat-value">{Math.round(overallConfidence * 100)}%</span>
                    <span className="omr-stat-label">Güven</span>
                </div>
            </div>

            {/* Overlay Image */}
            {showDebugOverlay && overlayImage && (
                <div className="omr-overlay-container">
                    <h4>Debug Overlay</h4>
                    <img src={overlayImage} alt="Debug overlay" className="omr-overlay-image" />
                </div>
            )}

            {/* Question Grid */}
            <div className="omr-question-grid">
                {questions.map((q) => (
                    <QuestionCard key={q.questionIndex} question={q} />
                ))}
            </div>

            {/* Invalid Questions Warning */}
            {stats.invalid > 0 && (
                <div className="omr-warning-box">
                    <strong>Uyarı:</strong> {stats.invalid} soruda çoklu işaretleme tespit edildi.
                    Bu sorular geçersiz sayıldı.
                </div>
            )}

            {/* Low Confidence Questions */}
            {questions.filter(q => q.confidence < CONFIDENCE_THRESHOLDS.MEDIUM).length > 0 && (
                <div className="omr-info-box">
                    <strong>Bilgi:</strong> Bazı sorularda düşük güven skoru tespit edildi.
                    Manuel doğrulama önerilir.
                </div>
            )}
        </div>
    );
}

/**
 * Tek soru kartı
 */
function QuestionCard({ question }) {
    const { questionIndex, answer, correct, status, confidence, confidenceBreakdown = {}, markedOptions } = question;
    const confidenceLevel = getConfidenceLevel(confidence);

    const normStatus = status ? status.toLowerCase() : 'blank';

    const statusLabels = {
        marked: 'İşaretli',
        blank: 'Boş',
        invalid: 'Geçersiz',
        ambiguous: 'Belirsiz',
        correct: 'Doğru',
        wrong: 'Yanlış',
        no_key: 'Cevap Anahtarı Yok'
    };

    return (
        <div className={`omr-question-card status-${normStatus} confidence-${confidenceLevel}`}>
            <div className="omr-question-header">
                <span className="omr-question-number">S{questionIndex}</span>
                <span className={`omr-question-status status-${normStatus}`}>
                    {statusLabels[normStatus] || normStatus}
                </span>
            </div>

            <div className="omr-question-answer">
                {status === 'invalid' ? (
                    <span className="omr-multi-mark">
                        {markedOptions.join(', ')}
                    </span>
                ) : (
                    <span className="omr-answer">{answer || '—'}</span>
                )}
            </div>
            {correct && (normStatus === 'correct' || normStatus === 'wrong' || normStatus === 'no_key') && (
                <div className="omr-question-answer" style={{ opacity: 0.8, fontSize: 12 }}>
                    <span>Cevap: {correct}</span>
                </div>
            )}

            <div className="omr-question-confidence">
                <div className="omr-confidence-bar">
                    <div
                        className={`omr-confidence-fill ${confidenceLevel}`}
                        style={{ width: `${confidence * 100}%` }}
                    />
                </div>
                <span className="omr-confidence-value">{Math.round(confidence * 100)}%</span>
            </div>

            {/* Confidence Breakdown (hover ile göster) */}
            <div className="omr-confidence-breakdown">
                <div className="omr-breakdown-item">
                    <span>Fill:</span>
                    <span>{Math.round((confidenceBreakdown.fillRatio || 0) * 100)}%</span>
                </div>
                <div className="omr-breakdown-item">
                    <span>Fark:</span>
                    <span>{Math.round((confidenceBreakdown.differenceScore || 0) * 100)}%</span>
                </div>
                <div className="omr-breakdown-item">
                    <span>Gürültü:</span>
                    <span>-{Math.round((confidenceBreakdown.noisePenalty || 0) * 100)}%</span>
                </div>
            </div>
        </div>
    );
}
