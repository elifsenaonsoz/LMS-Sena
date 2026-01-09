/**
 * OMR V2 - Confidence Scorer
 * Sayfa ve toplam güven hesaplama
 */

import { CONFIDENCE_THRESHOLDS } from '../types.js';

/**
 * Sayfa istatistiklerini hesapla
 * @param {import('../types.js').QuestionResult[]} questions
 * @returns {Object}
 */
export function calculatePageStats(questions) {
    const stats = {
        marked: 0,
        blank: 0,
        invalid: 0,
        ambiguous: 0
    };

    for (const q of questions) {
        switch (q.status) {
            case 'marked':
                stats.marked++;
                break;
            case 'blank':
                stats.blank++;
                break;
            case 'invalid':
                stats.invalid++;
                break;
            case 'ambiguous':
                stats.ambiguous++;
                break;
        }
    }

    return stats;
}

/**
 * Sayfa güvenini hesapla
 * @param {import('../types.js').QuestionResult[]} questions
 * @returns {number}
 */
export function calculatePageConfidence(questions) {
    if (questions.length === 0) return 0;

    const sum = questions.reduce((acc, q) => acc + q.confidence, 0);
    return sum / questions.length;
}

/**
 * Confidence seviyesini belirle
 * @param {number} confidence
 * @returns {'high'|'medium'|'low'|'ambiguous'}
 */
export function getConfidenceLevel(confidence) {
    if (confidence >= CONFIDENCE_THRESHOLDS.HIGH) return 'high';
    if (confidence >= CONFIDENCE_THRESHOLDS.MEDIUM) return 'medium';
    if (confidence >= CONFIDENCE_THRESHOLDS.LOW) return 'low';
    return 'ambiguous';
}

/**
 * Düşük güvenli soruları bul
 * @param {import('../types.js').QuestionResult[]} questions
 * @param {number} threshold
 * @returns {import('../types.js').QuestionResult[]}
 */
export function findLowConfidenceQuestions(questions, threshold = CONFIDENCE_THRESHOLDS.MEDIUM) {
    return questions.filter(q => q.confidence < threshold);
}

/**
 * Geçersiz soruları bul
 * @param {import('../types.js').QuestionResult[]} questions
 * @returns {import('../types.js').QuestionResult[]}
 */
export function findInvalidQuestions(questions) {
    return questions.filter(q => q.status === 'invalid');
}

/**
 * Toplam sonuç özeti oluştur
 * @param {import('../types.js').PageResult[]} pages
 * @returns {import('../types.js').OMRResult['summary']}
 */
export function calculateOverallSummary(pages) {
    const summary = {
        totalQuestions: 0,
        marked: 0,
        blank: 0,
        invalid: 0,
        ambiguous: 0,
        overallConfidence: 0
    };

    let totalConfidence = 0;

    for (const page of pages) {
        summary.totalQuestions += page.questions.length;
        summary.marked += page.stats.marked;
        summary.blank += page.stats.blank;
        summary.invalid += page.stats.invalid;
        summary.ambiguous += page.stats.ambiguous;
        totalConfidence += page.overallConfidence * page.questions.length;
    }

    if (summary.totalQuestions > 0) {
        summary.overallConfidence = totalConfidence / summary.totalQuestions;
    }

    return summary;
}

/**
 * Sonucu JSON export için hazırla
 * @param {import('../types.js').OMRResult} result
 * @returns {string}
 */
export function exportToJSON(result) {
    return JSON.stringify(result, null, 2);
}

/**
 * Sonucu indir
 * @param {import('../types.js').OMRResult} result
 * @param {string} filename
 */
export function downloadResult(result, filename = 'omr-result.json') {
    const json = exportToJSON(result);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    URL.revokeObjectURL(url);
}
