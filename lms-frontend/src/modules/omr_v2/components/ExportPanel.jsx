/**
 * OMR V2 - ExportPanel Component
 * JSON export ve sonuç özeti
 */

import { downloadResult, exportToJSON } from '../core/confidence-scorer.js';

/**
 * @param {Object} props
 * @param {import('../types.js').OMRResult|null} props.result
 * @param {boolean} props.disabled
 */
export default function ExportPanel({ result, disabled = false }) {
    if (!result) {
        return null;
    }

    const handleExport = () => {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        downloadResult(result, `omr-result-${timestamp}.json`);
    };

    const handleCopyJSON = () => {
        navigator.clipboard.writeText(exportToJSON(result));
    };

    const { summary, template, pages } = result;

    return (
        <div className="omr-export">
            <div className="omr-export-header">
                <h3>Sonuç Özeti</h3>
                <div className="omr-export-actions">
                    <button
                        type="button"
                        className="omr-btn omr-btn-secondary"
                        onClick={handleCopyJSON}
                        disabled={disabled}
                    >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                        Kopyala
                    </button>
                    <button
                        type="button"
                        className="omr-btn omr-btn-primary"
                        onClick={handleExport}
                        disabled={disabled}
                    >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7,10 12,15 17,10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                        </svg>
                        JSON İndir
                    </button>
                </div>
            </div>

            <div className="omr-export-info">
                <div className="omr-info-row">
                    <span>Versiyon:</span>
                    <code>{result.version}</code>
                </div>
                <div className="omr-info-row">
                    <span>İşlenme Tarihi:</span>
                    <code>{new Date(result.processedAt).toLocaleString('tr-TR')}</code>
                </div>
                <div className="omr-info-row">
                    <span>Template:</span>
                    <code>v{template.templateVersion} ({template.checksum})</code>
                </div>
                <div className="omr-info-row">
                    <span>Sayfa Sayısı:</span>
                    <code>{pages.length}</code>
                </div>
            </div>

            <div className="omr-export-summary">
                <div className="omr-summary-stat">
                    <span className="omr-summary-value">{summary.totalQuestions}</span>
                    <span className="omr-summary-label">Toplam Soru</span>
                </div>
                <div className="omr-summary-stat correct">
                    <span className="omr-summary-value">{summary.marked}</span>
                    <span className="omr-summary-label">İşaretli</span>
                </div>
                <div className="omr-summary-stat blank">
                    <span className="omr-summary-value">{summary.blank}</span>
                    <span className="omr-summary-label">Boş</span>
                </div>
                <div className="omr-summary-stat invalid">
                    <span className="omr-summary-value">{summary.invalid}</span>
                    <span className="omr-summary-label">Geçersiz</span>
                </div>
                <div className="omr-summary-stat confidence">
                    <span className="omr-summary-value">{Math.round(summary.overallConfidence * 100)}%</span>
                    <span className="omr-summary-label">Güven</span>
                </div>
            </div>
        </div>
    );
}
