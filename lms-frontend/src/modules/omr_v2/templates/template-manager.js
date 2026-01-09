/**
 * OMR V2 - Template Manager
 * Template yapılandırma, versiyonlama ve grid hesaplama
 */

import { DEFAULT_TEMPLATE, calculateTemplateChecksum } from '../types.js';

/**
 * Template oluştur
 * @param {Partial<typeof DEFAULT_TEMPLATE>} overrides
 * @returns {typeof DEFAULT_TEMPLATE}
 */
export function createTemplate(overrides = {}) {
    const template = { ...DEFAULT_TEMPLATE, ...overrides };
    template.checksum = calculateTemplateChecksum(template);
    return template;
}

/**
 * Template'i validate et
 * @param {typeof DEFAULT_TEMPLATE} template
 * @returns {{valid: boolean, errors: string[]}}
 */
export function validateTemplate(template) {
    const errors = [];

    if (!template.templateVersion) {
        errors.push('templateVersion zorunlu');
    }

    if (template.questionCount < 1 || template.questionCount > 200) {
        errors.push('questionCount 1-200 arası olmalı');
    }

    if (template.optionCount < 2 || template.optionCount > 10) {
        errors.push('optionCount 2-10 arası olmalı');
    }

    if (template.columns < 1 || template.columns > 5) {
        errors.push('columns 1-5 arası olmalı');
    }

    const minQuestionsPerColumn = Math.ceil(template.questionCount / template.columns);
    if (template.questionsPerColumn < minQuestionsPerColumn) {
        errors.push(`questionsPerColumn en az ${minQuestionsPerColumn} olmalı`);
    }

    return {
        valid: errors.length === 0,
        errors
    };
}

/**
 * Soru için bubble ROI'lerini hesapla
 * @param {typeof DEFAULT_TEMPLATE} template
 * @param {number} questionIndex - 1-based
 * @returns {Array<{x: number, y: number, width: number, height: number, optionIndex: number}>}
 */
export function calculateBubbleROIs(template, questionIndex) {
    const {
        columns,
        questionsPerColumn,
        bubbleWidth,
        bubbleHeight,
        bubbleGapX,
        bubbleGapY,
        marginTop,
        marginLeft,
        columnGap,
        optionCount
    } = template;

    // Hangi kolon ve satır?
    const colIndex = Math.floor((questionIndex - 1) / questionsPerColumn);
    const rowIndex = (questionIndex - 1) % questionsPerColumn;

    const rois = [];

    for (let opt = 0; opt < optionCount; opt++) {
        const x = marginLeft + (colIndex * columnGap) + (opt * bubbleGapX);
        const y = marginTop + (rowIndex * bubbleGapY);

        rois.push({
            x,
            y,
            width: bubbleWidth,
            height: bubbleHeight,
            optionIndex: opt
        });
    }

    return rois;
}

/**
 * Tüm sorular için ROI'leri hesapla
 * @param {typeof DEFAULT_TEMPLATE} template
 * @returns {Map<number, Array>}
 */
export function calculateAllROIs(template) {
    const allROIs = new Map();

    for (let q = 1; q <= template.questionCount; q++) {
        allROIs.set(q, calculateBubbleROIs(template, q));
    }

    return allROIs;
}

/**
 * Template'i görüntü boyutuna ölçekle
 * @param {typeof DEFAULT_TEMPLATE} template
 * @param {number} imageWidth
 * @param {number} imageHeight
 * @param {number} referenceWidth - Template'in tasarlandığı genişlik
 * @param {number} referenceHeight - Template'in tasarlandığı yükseklik
 * @returns {typeof DEFAULT_TEMPLATE}
 */
export function scaleTemplate(template, imageWidth, imageHeight, referenceWidth = 800, referenceHeight = 1100) {
    const scaleX = imageWidth / referenceWidth;
    const scaleY = imageHeight / referenceHeight;

    return {
        ...template,
        bubbleWidth: Math.round(template.bubbleWidth * scaleX),
        bubbleHeight: Math.round(template.bubbleHeight * scaleY),
        bubbleGapX: Math.round(template.bubbleGapX * scaleX),
        bubbleGapY: Math.round(template.bubbleGapY * scaleY),
        marginTop: Math.round(template.marginTop * scaleY),
        marginLeft: Math.round(template.marginLeft * scaleX),
        columnGap: Math.round(template.columnGap * scaleX),
    };
}

/**
 * Preset template'ler
 */
export const TEMPLATE_PRESETS = {
    // 20 soru, 5 şık, 2 kolon
    STANDARD_20_5: createTemplate({
        templateVersion: '1.0.0',
        questionCount: 20,
        optionCount: 5,
        columns: 2,
        questionsPerColumn: 10,
    }),

    // 40 soru, 5 şık, 2 kolon
    STANDARD_40_5: createTemplate({
        templateVersion: '1.0.0',
        questionCount: 40,
        optionCount: 5,
        columns: 2,
        questionsPerColumn: 20,
    }),

    // 100 soru, 5 şık, 4 kolon
    STANDARD_100_5: createTemplate({
        templateVersion: '1.0.0',
        questionCount: 100,
        optionCount: 5,
        columns: 4,
        questionsPerColumn: 25,
    }),

    // 20 soru, 4 şık (A-D), 2 kolon
    STANDARD_20_4: createTemplate({
        templateVersion: '1.0.0',
        questionCount: 20,
        optionCount: 4,
        columns: 2,
        questionsPerColumn: 10,
    }),
};
