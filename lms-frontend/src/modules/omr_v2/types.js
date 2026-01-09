/**
 * OMR V2 - Type Definitions & Constants
 * Tamamen bağımsız, yeni OMR sistemi için tipler
 */

// ==================== CONSTANTS ====================

export const OMR_VERSION = '2.0.0';

export const DEFAULT_TEMPLATE = {
    templateVersion: '1.0.0',
    checksum: null, // Runtime'da hesaplanacak
    questionCount: 20,
    optionCount: 5, // A-E
    columns: 2,
    questionsPerColumn: 10,
    bubbleWidth: 20,
    bubbleHeight: 12,
    bubbleGapX: 25,
    bubbleGapY: 18,
    marginTop: 100,
    marginLeft: 50,
    columnGap: 200,
};

export const PROCESSING_STEPS = [
    'loading',
    'grayscale',
    'blur',
    'edge_detection',
    'contour_detection',
    'corner_detection',
    'perspective_correction',
    'thresholding',
    'bubble_detection',
    'scoring',
    'complete',
];

export const CONFIDENCE_THRESHOLDS = {
    HIGH: 0.85,
    MEDIUM: 0.65,
    LOW: 0.4,
    AMBIGUOUS: 0.3,
};

export const FILL_RATIO_THRESHOLDS = {
    MARKED: 0.35,      // Bu değerin üstü = işaretli
    BLANK: 0.15,       // Bu değerin altı = boş
    NOISE_PENALTY: 0.1 // Gürültü için ceza faktörü
};

export const ADAPTIVE_THRESHOLD_PARAMS = {
    PRIMARY: { blockSize: 11, C: 2 },
    FALLBACK_1: { blockSize: 15, C: 3 },
    FALLBACK_2: { blockSize: 21, C: 4 },
    FALLBACK_3: { blockSize: 31, C: 5 },
};

// ==================== TYPES (JSDoc) ====================

/**
 * @typedef {Object} Template
 * @property {string} templateVersion
 * @property {string|null} checksum
 * @property {number} questionCount
 * @property {number} optionCount
 * @property {number} columns
 * @property {number} questionsPerColumn
 * @property {number} bubbleWidth
 * @property {number} bubbleHeight
 * @property {number} bubbleGapX
 * @property {number} bubbleGapY
 * @property {number} marginTop
 * @property {number} marginLeft
 * @property {number} columnGap
 */

/**
 * @typedef {Object} BubbleResult
 * @property {number} questionIndex - 1-based soru numarası
 * @property {number} optionIndex - 0-based şık index (0=A, 1=B, ...)
 * @property {number} fillRatio - Doluluk oranı (0-1)
 * @property {boolean} isMarked - İşaretli mi?
 * @property {{x: number, y: number, width: number, height: number}} roi - Bölge
 */

/**
 * @typedef {Object} QuestionResult
 * @property {number} questionIndex - 1-based soru numarası
 * @property {string|null} answer - Seçilen cevap (A, B, C, D, E) veya null
 * @property {string} status - 'marked' | 'blank' | 'invalid' | 'ambiguous'
 * @property {number} confidence - Güven skoru (0-1)
 * @property {Object} confidenceBreakdown
 * @property {number} confidenceBreakdown.fillRatio - Fill ratio katkısı
 * @property {number} confidenceBreakdown.noisePenalty - Gürültü cezası
 * @property {number} confidenceBreakdown.differenceScore - Fark skoru
 * @property {BubbleResult[]} bubbles - Tüm şıkların sonuçları
 * @property {string[]} markedOptions - İşaretli şıklar listesi
 */

/**
 * @typedef {Object} PageResult
 * @property {number} pageIndex - 0-based sayfa numarası
 * @property {QuestionResult[]} questions
 * @property {number} overallConfidence - Sayfa geneli güven
 * @property {Object} stats
 * @property {number} stats.marked
 * @property {number} stats.blank
 * @property {number} stats.invalid
 * @property {number} stats.ambiguous
 * @property {string|null} overlayImageBase64 - Debug overlay
 * @property {string|null} errorMessage
 */

/**
 * @typedef {Object} OMRResult
 * @property {string} version
 * @property {string} processedAt
 * @property {Template} template
 * @property {PageResult[]} pages
 * @property {Object} summary
 * @property {number} summary.totalQuestions
 * @property {number} summary.marked
 * @property {number} summary.blank
 * @property {number} summary.invalid
 * @property {number} summary.ambiguous
 * @property {number} summary.overallConfidence
 */

/**
 * @typedef {'loading'|'grayscale'|'blur'|'edge_detection'|'contour_detection'|'corner_detection'|'perspective_correction'|'thresholding'|'bubble_detection'|'scoring'|'complete'|'error'} ProcessingStep
 */

/**
 * @typedef {Object} ProcessingState
 * @property {ProcessingStep} currentStep
 * @property {number} progress - 0-100
 * @property {string|null} error
 * @property {boolean} debugMode
 */

// ==================== HELPER FUNCTIONS ====================

/**
 * Template checksum hesapla
 * @param {Template} template
 * @returns {string}
 */
export function calculateTemplateChecksum(template) {
    const str = JSON.stringify({
        v: template.templateVersion,
        q: template.questionCount,
        o: template.optionCount,
        c: template.columns,
    });
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return Math.abs(hash).toString(16).padStart(8, '0');
}

/**
 * Option index'i harfe çevir
 * @param {number} index - 0-based
 * @returns {string}
 */
export function indexToOption(index) {
    return String.fromCharCode(65 + index); // 0->A, 1->B, ...
}

/**
 * Harf'i option index'e çevir
 * @param {string} letter
 * @returns {number}
 */
export function optionToIndex(letter) {
    return letter.toUpperCase().charCodeAt(0) - 65;
}

/**
 * Boş OMRResult oluştur
 * @param {Template} template
 * @returns {OMRResult}
 */
export function createEmptyResult(template) {
    return {
        version: OMR_VERSION,
        processedAt: new Date().toISOString(),
        template: { ...template, checksum: calculateTemplateChecksum(template) },
        pages: [],
        summary: {
            totalQuestions: 0,
            marked: 0,
            blank: 0,
            invalid: 0,
            ambiguous: 0,
            overallConfidence: 0,
        },
    };
}
