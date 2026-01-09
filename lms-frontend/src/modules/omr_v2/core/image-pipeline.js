/**
 * OMR V2 - Image Processing Pipeline
 * Full OpenCV.js görüntü işleme pipeline
 */

import { getCV } from './opencv-loader.js';
import { ADAPTIVE_THRESHOLD_PARAMS } from '../types.js';

/**
 * Mat'i güvenli şekilde sil
 * @param {...any} mats
 */
export function deleteMats(...mats) {
    for (const mat of mats) {
        if (mat && typeof mat.delete === 'function') {
            try {
                mat.delete();
            } catch (e) {
                // Zaten silinmiş olabilir
            }
        }
    }
}

/**
 * Canvas'tan Mat oluştur
 * @param {HTMLCanvasElement} canvas
 * @returns {cv.Mat}
 */
export function canvasToMat(canvas) {
    const cv = getCV();
    if (!cv) throw new Error('OpenCV not ready');
    return cv.imread(canvas);
}

/**
 * Image element'ten Mat oluştur
 * @param {HTMLImageElement} img
 * @returns {cv.Mat}
 */
export function imageToMat(img) {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return canvasToMat(canvas);
}

/**
 * Mat'i Canvas'a çiz
 * @param {cv.Mat} mat
 * @param {HTMLCanvasElement} canvas
 */
export function matToCanvas(mat, canvas) {
    const cv = getCV();
    if (!cv) throw new Error('OpenCV not ready');
    cv.imshow(canvas, mat);
}

/**
 * Grayscale dönüşüm
 * @param {cv.Mat} src
 * @returns {cv.Mat}
 */
export function toGrayscale(src) {
    const cv = getCV();
    const gray = new cv.Mat();

    if (src.channels() === 4) {
        cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    } else if (src.channels() === 3) {
        cv.cvtColor(src, gray, cv.COLOR_RGB2GRAY);
    } else {
        src.copyTo(gray);
    }

    return gray;
}

/**
 * Gaussian blur uygula
 * @param {cv.Mat} src
 * @param {number} kernelSize
 * @returns {cv.Mat}
 */
export function applyGaussianBlur(src, kernelSize = 5) {
    const cv = getCV();
    const blurred = new cv.Mat();
    const ksize = new cv.Size(kernelSize, kernelSize);
    cv.GaussianBlur(src, blurred, ksize, 0);
    return blurred;
}

/**
 * Canny edge detection
 * @param {cv.Mat} src
 * @param {number} threshold1
 * @param {number} threshold2
 * @returns {cv.Mat}
 */
export function applyCanny(src, threshold1 = 50, threshold2 = 150) {
    const cv = getCV();
    const edges = new cv.Mat();
    cv.Canny(src, edges, threshold1, threshold2);
    return edges;
}

/**
 * Adaptive threshold with fallback mechanism
 * @param {cv.Mat} src - Grayscale input
 * @returns {{result: cv.Mat, method: string}}
 */
export function applyAdaptiveThreshold(src) {
    const cv = getCV();
    const thresholds = [
        ADAPTIVE_THRESHOLD_PARAMS.PRIMARY,
        ADAPTIVE_THRESHOLD_PARAMS.FALLBACK_1,
        ADAPTIVE_THRESHOLD_PARAMS.FALLBACK_2,
        ADAPTIVE_THRESHOLD_PARAMS.FALLBACK_3,
    ];

    let bestResult = null;
    let bestMethod = 'PRIMARY';
    let bestScore = 0;

    for (let i = 0; i < thresholds.length; i++) {
        const params = thresholds[i];
        const result = new cv.Mat();

        try {
            cv.adaptiveThreshold(
                src,
                result,
                255,
                cv.ADAPTIVE_THRESH_GAUSSIAN_C,
                cv.THRESH_BINARY_INV,
                params.blockSize,
                params.C
            );

            // Kalite skorunu hesapla (non-zero pixel oranı)
            const nonZero = cv.countNonZero(result);
            const total = result.rows * result.cols;
            const ratio = nonZero / total;

            // İdeal oran %5-%30 arası (bubble'lar)
            const score = ratio >= 0.05 && ratio <= 0.30 ? 1 - Math.abs(ratio - 0.15) : 0;

            if (score > bestScore) {
                if (bestResult) bestResult.delete();
                bestResult = result;
                bestScore = score;
                bestMethod = i === 0 ? 'PRIMARY' : `FALLBACK_${i}`;
            } else {
                result.delete();
            }
        } catch (e) {
            if (result && !result.isDeleted()) result.delete();
        }
    }

    if (!bestResult) {
        // Son çare: basit threshold
        bestResult = new cv.Mat();
        cv.threshold(src, bestResult, 127, 255, cv.THRESH_BINARY_INV);
        bestMethod = 'SIMPLE_FALLBACK';
    }

    return { result: bestResult, method: bestMethod };
}

/**
 * Morphological operations (noise removal)
 * @param {cv.Mat} src
 * @returns {cv.Mat}
 */
export function applyMorphology(src) {
    const cv = getCV();
    const result = new cv.Mat();
    const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));

    // Erosion + Dilation (opening) - küçük gürültüleri kaldır
    cv.morphologyEx(src, result, cv.MORPH_OPEN, kernel);

    // Dilation + Erosion (closing) - küçük boşlukları doldur
    const closed = new cv.Mat();
    cv.morphologyEx(result, closed, cv.MORPH_CLOSE, kernel);

    kernel.delete();
    result.delete();

    return closed;
}

/**
 * Contour bul
 * @param {cv.Mat} src - Binary image
 * @returns {{contours: cv.MatVector, hierarchy: cv.Mat}}
 */
export function findContours(src) {
    const cv = getCV();
    const contours = new cv.MatVector();
    const hierarchy = new cv.Mat();

    cv.findContours(
        src,
        contours,
        hierarchy,
        cv.RETR_EXTERNAL,
        cv.CHAIN_APPROX_SIMPLE
    );

    return { contours, hierarchy };
}

/**
 * En büyük dikdörtgen contour'u bul (kağıt kenarları)
 * @param {cv.MatVector} contours
 * @param {number} minArea - Minimum alan
 * @returns {{contour: cv.Mat, corners: Array<{x: number, y: number}>} | null}
 */
export function findLargestRectContour(contours, minArea = 10000) {
    const cv = getCV();
    let maxArea = minArea;
    let bestContour = null;
    let bestCorners = null;

    for (let i = 0; i < contours.size(); i++) {
        const contour = contours.get(i);
        const area = cv.contourArea(contour);

        if (area > maxArea) {
            const peri = cv.arcLength(contour, true);
            const approx = new cv.Mat();
            cv.approxPolyDP(contour, approx, 0.02 * peri, true);

            // 4 köşeli mi?
            if (approx.rows === 4) {
                maxArea = area;
                if (bestContour) bestContour.delete();
                bestContour = approx;

                // Köşeleri çıkar
                bestCorners = [];
                for (let j = 0; j < 4; j++) {
                    bestCorners.push({
                        x: approx.data32S[j * 2],
                        y: approx.data32S[j * 2 + 1]
                    });
                }
            } else {
                approx.delete();
            }
        }
    }

    return bestContour ? { contour: bestContour, corners: bestCorners } : null;
}

/**
 * Köşeleri sırala (sol-üst, sağ-üst, sağ-alt, sol-alt)
 * @param {Array<{x: number, y: number}>} corners
 * @returns {Array<{x: number, y: number}>}
 */
export function orderCorners(corners) {
    // Merkez hesapla
    const centerX = corners.reduce((s, c) => s + c.x, 0) / 4;
    const centerY = corners.reduce((s, c) => s + c.y, 0) / 4;

    // Köşeleri pozisyona göre sınıflandır
    const topLeft = corners.find(c => c.x < centerX && c.y < centerY);
    const topRight = corners.find(c => c.x >= centerX && c.y < centerY);
    const bottomRight = corners.find(c => c.x >= centerX && c.y >= centerY);
    const bottomLeft = corners.find(c => c.x < centerX && c.y >= centerY);

    // Fallback: sırayla dön
    if (!topLeft || !topRight || !bottomRight || !bottomLeft) {
        return corners;
    }

    return [topLeft, topRight, bottomRight, bottomLeft];
}

/**
 * Perspective transform uygula
 * @param {cv.Mat} src
 * @param {Array<{x: number, y: number}>} corners - 4 köşe
 * @param {number} width - Hedef genişlik
 * @param {number} height - Hedef yükseklik
 * @returns {cv.Mat}
 */
export function applyPerspectiveTransform(src, corners, width, height) {
    const cv = getCV();

    const ordered = orderCorners(corners);

    const srcPoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
        ordered[0].x, ordered[0].y,
        ordered[1].x, ordered[1].y,
        ordered[2].x, ordered[2].y,
        ordered[3].x, ordered[3].y
    ]);

    const dstPoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
        0, 0,
        width, 0,
        width, height,
        0, height
    ]);

    const M = cv.getPerspectiveTransform(srcPoints, dstPoints);
    const warped = new cv.Mat();
    const dsize = new cv.Size(width, height);

    cv.warpPerspective(src, warped, M, dsize);

    srcPoints.delete();
    dstPoints.delete();
    M.delete();

    return warped;
}

/**
 * Full processing pipeline
 * @param {HTMLImageElement|HTMLCanvasElement} input
 * @param {function} onProgress - Progress callback
 * @returns {Promise<{processed: cv.Mat, corners: Array|null, thresholdMethod: string}>}
 */
export async function processImage(input, onProgress = () => { }) {
    const cv = getCV();
    if (!cv) throw new Error('OpenCV not ready');

    const matsToClean = [];

    try {
        // 1. Input -> Mat
        onProgress('loading', 5);
        const src = input instanceof HTMLCanvasElement
            ? canvasToMat(input)
            : imageToMat(input);
        matsToClean.push(src);

        // 2. Grayscale
        onProgress('grayscale', 15);
        const gray = toGrayscale(src);
        matsToClean.push(gray);

        // 3. Blur
        onProgress('blur', 25);
        const blurred = applyGaussianBlur(gray, 5);
        matsToClean.push(blurred);

        // 4. Edge detection
        onProgress('edge_detection', 35);
        const edges = applyCanny(blurred);
        matsToClean.push(edges);

        // 5. Contour detection
        onProgress('contour_detection', 45);
        const { contours, hierarchy } = findContours(edges);
        matsToClean.push(hierarchy);

        // 6. Corner detection
        onProgress('corner_detection', 55);
        const rectResult = findLargestRectContour(contours, src.rows * src.cols * 0.1);

        let processedMat = gray;
        let detectedCorners = null;

        // 7. Perspective correction (eğer köşeler bulunduysa)
        if (rectResult) {
            onProgress('perspective_correction', 65);
            detectedCorners = rectResult.corners;

            // Hedef boyut: orijinal oranı koru
            const targetWidth = 800;
            const targetHeight = Math.round(targetWidth * (src.rows / src.cols));

            const warped = applyPerspectiveTransform(src, detectedCorners, targetWidth, targetHeight);
            matsToClean.push(warped);

            // Warped'ı grayscale yap
            const warpedGray = toGrayscale(warped);
            matsToClean.push(warpedGray);

            processedMat = warpedGray;

            rectResult.contour.delete();
        }

        // 8. Adaptive thresholding
        onProgress('thresholding', 80);
        const { result: thresholded, method: thresholdMethod } = applyAdaptiveThreshold(processedMat);

        // 9. Morphology
        const cleaned = applyMorphology(thresholded);
        thresholded.delete();

        // Contours'u temizle
        contours.delete();

        // Cleanup (processed hariç)
        for (const mat of matsToClean) {
            if (mat !== cleaned) {
                deleteMats(mat);
            }
        }

        onProgress('complete', 100);

        return {
            processed: cleaned,
            corners: detectedCorners,
            thresholdMethod
        };

    } catch (error) {
        // Hata durumunda tüm mat'leri temizle
        for (const mat of matsToClean) {
            deleteMats(mat);
        }
        throw error;
    }
}
