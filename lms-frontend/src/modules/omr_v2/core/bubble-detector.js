/**
 * OMR V2 - Bubble Detector
 * Grid-based bubble algılama ve analiz
 */

import { getCV } from './opencv-loader.js';
import { deleteMats } from './image-pipeline.js';
import {
    FILL_RATIO_THRESHOLDS,
    indexToOption
} from '../types.js';
import { calculateAllROIs, scaleTemplate } from '../templates/template-manager.js';

/**
 * ROI içindeki fill ratio hesapla - ANNULUS SCORING
 * Bubble'ın iç doluluk alanını dış arka planla karşılaştırır.
 * Bu yöntem bubble dış çemberini baskılar.
 * 
 * @param {cv.Mat} grayMat - Grayscale görüntü (NOT binary!)
 * @param {{x: number, y: number, width: number, height: number}} roi
 * @param {boolean} useBinary - Geriye uyumluluk için binary mode (varsayılan: false)
 * @returns {number} 0-1 arası fill ratio (yüksek = daha dolu)
 */
export function calculateFillRatio(grayMat, roi, useBinary = false) {
    const cv = getCV();
    if (!cv) return 0;

    // ROI sınırlarını kontrol et
    const x = Math.max(0, Math.min(Math.floor(roi.x), grayMat.cols - 1));
    const y = Math.max(0, Math.min(Math.floor(roi.y), grayMat.rows - 1));
    const width = Math.min(Math.floor(roi.width), grayMat.cols - x);
    const height = Math.min(Math.floor(roi.height), grayMat.rows - y);

    if (width <= 4 || height <= 4) return 0;

    try {
        // Bubble merkezi ve yarıçapı
        const cx = width / 2;
        const cy = height / 2;
        const r = 0.42 * Math.min(width, height);

        if (r < 3) return 0;

        // İç doluluk halkası (fill annulus): 0.15r - 0.70r
        const fillInnerR = Math.max(1, Math.floor(r * 0.15));
        const fillOuterR = Math.max(fillInnerR + 2, Math.floor(r * 0.70));

        // Dış arka plan halkası (background annulus): 0.95r - 1.25r
        const bgInnerR = Math.max(fillOuterR + 1, Math.floor(r * 0.95));
        const bgOuterR = Math.min(Math.floor(r * 1.25), Math.floor(Math.min(cx, cy) - 1));

        if (bgOuterR <= bgInnerR || fillOuterR <= fillInnerR) return 0;

        // ROI'yi al
        const rect = new cv.Rect(x, y, width, height);
        const roiMat = grayMat.roi(rect);

        // Maskeler oluştur
        const fillMask = new cv.Mat.zeros(height, width, cv.CV_8UC1);
        const bgMask = new cv.Mat.zeros(height, width, cv.CV_8UC1);
        const fillInner = new cv.Mat.zeros(height, width, cv.CV_8UC1);
        const bgInner = new cv.Mat.zeros(height, width, cv.CV_8UC1);

        const center = new cv.Point(Math.floor(cx), Math.floor(cy));

        // Fill annulus: outer - inner
        cv.circle(fillMask, center, fillOuterR, new cv.Scalar(255), -1);
        cv.circle(fillInner, center, fillInnerR, new cv.Scalar(255), -1);
        cv.subtract(fillMask, fillInner, fillMask);

        // Background annulus: outer - inner
        cv.circle(bgMask, center, bgOuterR, new cv.Scalar(255), -1);
        cv.circle(bgInner, center, bgInnerR, new cv.Scalar(255), -1);
        cv.subtract(bgMask, bgInner, bgMask);

        // Ortalama değerleri hesapla
        const fillMean = cv.mean(roiMat, fillMask);
        const bgMean = cv.mean(roiMat, bgMask);

        // Temizlik
        roiMat.delete();
        fillMask.delete();
        bgMask.delete();
        fillInner.delete();
        bgInner.delete();

        // Grayscale'de düşük değer = koyu = dolu
        // Score = (bgMean - fillMean) / bgMean * amplifier
        const fillVal = fillMean[0];
        const bgVal = bgMean[0];

        if (bgVal < 50) return 0; // Çok koyu arka plan, güvenilmez

        // Relative darkness: dolu bubble daha koyu
        const diff = (bgVal - fillVal) / Math.max(bgVal, 1);
        const score = Math.max(0, Math.min(1, diff * 1.5)); // 1.5x amplifier

        return score;
    } catch (e) {
        console.error('[OMR] calculateFillRatio error:', e);
        return 0;
    }
}

/**
 * Tek bir sorunun bubble'larını analiz et
 * @param {cv.Mat} binaryMat
 * @param {Array<{x: number, y: number, width: number, height: number, optionIndex: number}>} bubbleROIs
 * @param {number} questionIndex
 * @returns {import('../types.js').QuestionResult}
 */
export function analyzeQuestion(binaryMat, bubbleROIs, questionIndex) {
    const bubbles = [];
    const markedOptions = [];
    let maxFillRatio = 0;
    let secondMaxFillRatio = 0;

    // Her bubble için fill ratio hesapla
    for (const roi of bubbleROIs) {
        const fillRatio = calculateFillRatio(binaryMat, roi);
        const isMarked = fillRatio >= FILL_RATIO_THRESHOLDS.MARKED;

        bubbles.push({
            questionIndex,
            optionIndex: roi.optionIndex,
            fillRatio,
            isMarked,
            roi: { x: roi.x, y: roi.y, width: roi.width, height: roi.height }
        });

        if (isMarked) {
            markedOptions.push(indexToOption(roi.optionIndex));
        }

        // En yüksek iki fill ratio'yu takip et
        if (fillRatio > maxFillRatio) {
            secondMaxFillRatio = maxFillRatio;
            maxFillRatio = fillRatio;
        } else if (fillRatio > secondMaxFillRatio) {
            secondMaxFillRatio = fillRatio;
        }
    }

    // Durum belirleme
    let status = 'blank';
    let answer = null;

    if (markedOptions.length === 0) {
        status = 'blank';
    } else if (markedOptions.length === 1) {
        status = 'marked';
        answer = markedOptions[0];
    } else {
        // Çoklu işaretleme = GEÇERSİZ
        status = 'invalid';
        answer = null;
    }

    // Confidence hesaplama
    const confidenceBreakdown = calculateConfidenceBreakdown(
        bubbles,
        maxFillRatio,
        secondMaxFillRatio,
        markedOptions.length
    );

    const confidence = calculateOverallConfidence(confidenceBreakdown);

    return {
        questionIndex,
        answer,
        status,
        confidence,
        confidenceBreakdown,
        bubbles,
        markedOptions
    };
}

/**
 * Confidence breakdown hesapla
 * @param {Array} bubbles
 * @param {number} maxFillRatio
 * @param {number} secondMaxFillRatio
 * @param {number} markedCount
 * @returns {Object}
 */
function calculateConfidenceBreakdown(bubbles, maxFillRatio, secondMaxFillRatio, markedCount) {
    // 1. Fill Ratio katkısı - en yüksek fill ratio ne kadar belirgin?
    const fillRatioScore = Math.min(1, maxFillRatio / 0.6); // 0.6+ = tam skor

    // 2. Fark skoru - en yüksek ile ikinci en yüksek arasındaki fark
    const difference = maxFillRatio - secondMaxFillRatio;
    const differenceScore = Math.min(1, difference / 0.25); // 0.25+ fark = tam skor

    // 3. Gürültü cezası - kaç tane "yarı dolu" bubble var?
    const noisyBubbles = bubbles.filter(b =>
        b.fillRatio >= FILL_RATIO_THRESHOLDS.BLANK &&
        b.fillRatio < FILL_RATIO_THRESHOLDS.MARKED
    ).length;
    const noisePenalty = noisyBubbles * FILL_RATIO_THRESHOLDS.NOISE_PENALTY;

    // 4. Çoklu işaret cezası
    const multiMarkPenalty = markedCount > 1 ? 0.5 : 0;

    return {
        fillRatio: fillRatioScore,
        differenceScore,
        noisePenalty: Math.min(0.3, noisePenalty), // Max 0.3 ceza
        multiMarkPenalty
    };
}

/**
 * Genel confidence skoru hesapla
 * @param {Object} breakdown
 * @returns {number}
 */
function calculateOverallConfidence(breakdown) {
    // Ağırlıklı ortalama
    const base = (breakdown.fillRatio * 0.4) + (breakdown.differenceScore * 0.4);
    const penalties = breakdown.noisePenalty + breakdown.multiMarkPenalty;

    return Math.max(0, Math.min(1, base - penalties));
}

/**
 * Tüm soruları analiz et - AUTO CALIBRATION
 * @param {cv.Mat} grayMat - Grayscale görüntü
 * @param {import('../types.js').Template} template
 * @returns {import('../types.js').QuestionResult[]}
 */
export function analyzeAllQuestions(grayMat, template) {
    // Template'i görüntü boyutuna ölçekle
    const scaledTemplate = scaleTemplate(
        template,
        grayMat.cols,
        grayMat.rows
    );

    const allROIs = calculateAllROIs(scaledTemplate);

    // Phase 1: Tüm bubble skorlarını topla
    const allScores = [];
    const rawBubbleData = new Map(); // questionIndex -> bubble array

    for (let q = 1; q <= template.questionCount; q++) {
        const rois = allROIs.get(q);
        if (!rois) continue;

        const bubbles = [];
        for (const roi of rois) {
            const fillRatio = calculateFillRatio(grayMat, roi);
            bubbles.push({
                questionIndex: q,
                optionIndex: roi.optionIndex,
                fillRatio,
                roi: { x: roi.x, y: roi.y, width: roi.width, height: roi.height }
            });
            allScores.push(fillRatio);
        }
        rawBubbleData.set(q, bubbles);
    }

    // Phase 2: Auto-calibrate thresholds
    const thresholds = computeAutoThresholds(allScores);
    console.log('[OMR] Auto thresholds:', thresholds);

    // Phase 3: Soruları analiz et
    const results = [];

    for (let q = 1; q <= template.questionCount; q++) {
        const bubbles = rawBubbleData.get(q);
        if (!bubbles) continue;

        const result = analyzeQuestionWithThresholds(bubbles, q, thresholds);
        results.push(result);
    }

    return results;
}

/**
 * Auto-calibrate thresholds from score distribution
 * @param {number[]} allScores
 * @returns {{markTh: number, blankTh: number, minDelta: number}}
 */
function computeAutoThresholds(allScores) {
    if (allScores.length === 0) {
        return { markTh: 0.06, blankTh: 0.03, minDelta: 0.04 };
    }

    // Sort scores
    const sorted = [...allScores].sort((a, b) => a - b);
    const n = sorted.length;

    // Find best scores per question (her soru için max)
    // Bu durumda tüm skorları kullanıyoruz

    // Median of all scores (baseline)
    const median = sorted[Math.floor(n / 2)];

    // 75th percentile (muhtemelen işaretli bubblelar)
    const p75 = sorted[Math.floor(n * 0.75)];

    // 25th percentile (muhtemelen boş bubblelar)
    const p25 = sorted[Math.floor(n * 0.25)];

    // Adaptive mark threshold: median + 0.02 but capped
    let markTh = Math.max(0.03, median + 0.02);
    markTh = Math.min(markTh, 0.20); // Cap at 0.20

    // Blank threshold: lower
    const blankTh = Math.max(markTh * 0.5, 0.02);

    // Min delta: difference between marked and second-best
    // Use percentile-based approach
    const deltaRange = p75 - p25;
    let minDelta = Math.max(0.02, deltaRange * 0.35);
    minDelta = Math.min(minDelta, 0.08); // Cap

    return { markTh, blankTh, minDelta };
}

/**
 * Analyze single question with given thresholds
 */
function analyzeQuestionWithThresholds(bubbles, questionIndex, thresholds) {
    const { markTh, blankTh, minDelta } = thresholds;

    // Sort by fillRatio descending
    const sortedBubbles = [...bubbles].sort((a, b) => b.fillRatio - a.fillRatio);

    const best = sortedBubbles[0]?.fillRatio || 0;
    const second = sortedBubbles[1]?.fillRatio || 0;
    const delta = best - second;

    // Mark bubbles
    for (const b of bubbles) {
        b.isMarked = b.fillRatio >= markTh && b.fillRatio >= best - minDelta * 0.6;
    }

    const markedOptions = bubbles
        .filter(b => b.isMarked)
        .map(b => indexToOption(b.optionIndex));

    // Status determination
    let status = 'blank';
    let answer = null;

    if (best < blankTh) {
        status = 'blank';
    } else if (best >= markTh && delta >= minDelta && markedOptions.length === 1) {
        status = 'marked';
        answer = markedOptions[0];
    } else if (markedOptions.length > 1) {
        status = 'invalid'; // Multi-mark
    } else if (best >= markTh && delta < minDelta) {
        status = 'ambiguous';
    } else if (best >= blankTh && best < markTh) {
        status = 'ambiguous';
    } else {
        status = 'blank';
    }

    // Confidence
    const confidenceBreakdown = {
        fillRatio: Math.min(1, best / 0.4),
        differenceScore: Math.min(1, delta / 0.15),
        noisePenalty: markedOptions.length > 1 ? 0.3 : 0,
        multiMarkPenalty: markedOptions.length > 1 ? 0.5 : 0
    };

    const confidence = Math.max(0, Math.min(1,
        (confidenceBreakdown.fillRatio * 0.4 + confidenceBreakdown.differenceScore * 0.4) -
        confidenceBreakdown.noisePenalty - confidenceBreakdown.multiMarkPenalty
    ));

    return {
        questionIndex,
        answer,
        status,
        confidence,
        confidenceBreakdown,
        bubbles,
        markedOptions
    };
}

/**
 * Debug overlay oluştur - köşeler ve bubble'ları görselleştir
 * @param {HTMLImageElement|HTMLCanvasElement} originalImage
 * @param {Array<{x: number, y: number}>|null} corners
 * @param {import('../types.js').QuestionResult[]} questionResults
 * @param {import('../types.js').Template} template
 * @returns {string} Base64 encoded image
 */
export function createDebugOverlay(originalImage, corners, questionResults, template) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    // Orijinal görüntüyü çiz
    if (originalImage instanceof HTMLCanvasElement) {
        canvas.width = originalImage.width;
        canvas.height = originalImage.height;
        ctx.drawImage(originalImage, 0, 0);
    } else {
        canvas.width = originalImage.naturalWidth || originalImage.width;
        canvas.height = originalImage.naturalHeight || originalImage.height;
        ctx.drawImage(originalImage, 0, 0);
    }

    // Köşeleri çiz
    if (corners && corners.length === 4) {
        ctx.strokeStyle = '#00ff00';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        for (let i = 1; i < 4; i++) {
            ctx.lineTo(corners[i].x, corners[i].y);
        }
        ctx.closePath();
        ctx.stroke();

        // Köşe noktaları
        ctx.fillStyle = '#ff0000';
        for (const corner of corners) {
            ctx.beginPath();
            ctx.arc(corner.x, corner.y, 8, 0, 2 * Math.PI);
            ctx.fill();
        }
    }

    // Bubble'ları çiz
    const scaledTemplate = scaleTemplate(template, canvas.width, canvas.height);

    for (const question of questionResults) {
        for (const bubble of question.bubbles) {
            const { roi, isMarked, fillRatio } = bubble;

            // Renk: yeşil = işaretli, sarı = belirsiz, gri = boş
            if (isMarked) {
                ctx.strokeStyle = '#22c55e';
                ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';
            } else if (fillRatio >= FILL_RATIO_THRESHOLDS.BLANK) {
                ctx.strokeStyle = '#f59e0b';
                ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
            } else {
                ctx.strokeStyle = '#6b7280';
                ctx.fillStyle = 'rgba(107, 114, 128, 0.1)';
            }

            ctx.lineWidth = 2;
            ctx.strokeRect(roi.x, roi.y, roi.width, roi.height);
            ctx.fillRect(roi.x, roi.y, roi.width, roi.height);

            // Fill ratio metni
            ctx.fillStyle = '#000';
            ctx.font = '10px Arial';
            ctx.fillText(
                `${Math.round(fillRatio * 100)}%`,
                roi.x + 2,
                roi.y + roi.height - 2
            );
        }
    }

    return canvas.toDataURL('image/png');
}
