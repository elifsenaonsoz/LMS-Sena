/**
 * OMR V2 - OpenCV.js Loader
 * LAZY LOAD: OpenCV only loads when explicitly requested (user selects file)
 * 
 * IMPORTANT: This opencv.js uses a FACTORY FUNCTION pattern:
 * - Script exports `cv` as a function
 * - Must call `cv(Module)` to initialize and get the real cv object
 */

let cvReady = false;
let cvPromise = null;
let scriptElement = null;

/**
 * OpenCV.js'i lazy yükle
 * @param {number} timeoutMs - Timeout in milliseconds (default 15000)
 * @returns {Promise<typeof cv>}
 */
export async function loadOpenCV(timeoutMs = 15000) {
    // Already loaded and ready
    if (cvReady && window.cv && window.cv.Mat) {
        console.log('[OMR] OpenCV already loaded (cached)');
        return window.cv;
    }

    // Already loading - return existing promise (singleton)
    if (cvPromise) {
        console.log('[OMR] OpenCV load already in progress, waiting...');
        return cvPromise;
    }

    // Check if already in window as initialized object
    if (window.cv && window.cv.Mat) {
        cvReady = true;
        console.log('[OMR] OpenCV already available in window');
        return window.cv;
    }

    const loadStartTime = Date.now();
    console.log('[OMR] OpenCV load start');

    cvPromise = new Promise((resolve, reject) => {
        // Timeout handler
        const timeoutId = setTimeout(() => {
            cleanup();
            cvPromise = null;
            const elapsed = Date.now() - loadStartTime;
            console.error(`[OMR] OpenCV load timeout after ${elapsed}ms`);
            reject(new Error(`OpenCV.js yükleme zaman aşımı (${Math.round(timeoutMs / 1000)} saniye)`));
        }, timeoutMs);

        // Cleanup function
        const cleanup = () => {
            clearTimeout(timeoutId);
        };

        // Create script element
        scriptElement = document.createElement('script');
        scriptElement.src = '/opencv.js';
        scriptElement.async = true;

        scriptElement.onload = async () => {
            console.log('[OMR] OpenCV script loaded, initializing...');

            try {
                // Check if cv is a function (factory pattern)
                if (typeof window.cv === 'function') {
                    console.log('[OMR] OpenCV uses factory pattern, calling cv()...');

                    // Create module config
                    const moduleConfig = {
                        onRuntimeInitialized: () => {
                            console.log('[OMR] OpenCV WASM runtime initialized');
                        }
                    };

                    // Call factory to get real cv object
                    // The factory returns a promise in newer OpenCV builds
                    const cvInstance = await window.cv(moduleConfig);

                    // Replace window.cv with the initialized instance
                    window.cv = cvInstance;

                    // Verify it worked
                    if (window.cv && window.cv.Mat) {
                        cleanup();
                        cvReady = true;
                        const elapsed = Date.now() - loadStartTime;
                        console.log(`[OMR] OpenCV load end (${elapsed}ms)`);
                        resolve(window.cv);
                    } else {
                        throw new Error('OpenCV initialized but Mat not available');
                    }
                } else if (window.cv && window.cv.Mat) {
                    // Already an object with Mat (older builds)
                    cleanup();
                    cvReady = true;
                    const elapsed = Date.now() - loadStartTime;
                    console.log(`[OMR] OpenCV load end (${elapsed}ms) - direct object`);
                    resolve(window.cv);
                } else if (window.cv && typeof window.cv.then === 'function') {
                    // cv is a promise
                    console.log('[OMR] OpenCV returned a promise, awaiting...');
                    const cvInstance = await window.cv;
                    window.cv = cvInstance;

                    if (window.cv && window.cv.Mat) {
                        cleanup();
                        cvReady = true;
                        const elapsed = Date.now() - loadStartTime;
                        console.log(`[OMR] OpenCV load end (${elapsed}ms) - from promise`);
                        resolve(window.cv);
                    } else {
                        throw new Error('OpenCV promise resolved but Mat not available');
                    }
                } else {
                    // Wait for onRuntimeInitialized via polling as last resort
                    console.log('[OMR] OpenCV type:', typeof window.cv, '- polling for Mat...');
                    let attempts = 0;
                    const maxAttempts = 50; // 10 seconds at 200ms intervals

                    const pollInterval = setInterval(() => {
                        attempts++;
                        if (window.cv && window.cv.Mat) {
                            clearInterval(pollInterval);
                            cleanup();
                            cvReady = true;
                            const elapsed = Date.now() - loadStartTime;
                            console.log(`[OMR] OpenCV load end (${elapsed}ms) - via polling`);
                            resolve(window.cv);
                        } else if (attempts >= maxAttempts) {
                            clearInterval(pollInterval);
                            cleanup();
                            cvPromise = null;
                            reject(new Error('OpenCV Mat never became available'));
                        }
                    }, 200);
                }
            } catch (err) {
                cleanup();
                cvPromise = null;
                console.error('[OMR] OpenCV initialization error:', err);
                reject(new Error(`OpenCV başlatılamadı: ${err.message}`));
            }
        };

        scriptElement.onerror = (err) => {
            cleanup();
            cvPromise = null;
            const elapsed = Date.now() - loadStartTime;
            console.error(`[OMR] OpenCV load failed: script error after ${elapsed}ms`, err);
            reject(new Error('OpenCV.js dosyası yüklenemedi.'));
        };

        document.head.appendChild(scriptElement);
    });

    return cvPromise;
}

/**
 * OpenCV hazır mı?
 * @returns {boolean}
 */
export function isOpenCVReady() {
    return cvReady && window.cv && typeof window.cv.Mat === 'function';
}

/**
 * cv global nesnesini al
 * @returns {typeof cv | null}
 */
export function getCV() {
    return isOpenCVReady() ? window.cv : null;
}

/**
 * OpenCV loader'ı sıfırla (retry için)
 */
export function resetOpenCVLoader() {
    cvPromise = null;
    cvReady = false;

    // Remove script element if exists
    if (scriptElement && scriptElement.parentNode) {
        scriptElement.parentNode.removeChild(scriptElement);
        scriptElement = null;
    }

    // Clear window.cv
    if (window.cv) {
        try {
            delete window.cv;
        } catch (e) {
            window.cv = undefined;
        }
    }

    console.log('[OMR] OpenCV loader reset');
}
