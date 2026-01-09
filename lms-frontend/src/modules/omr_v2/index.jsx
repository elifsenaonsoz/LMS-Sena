/**
 * OMR V2 - Ana Bileşen
 * Tüm OMR pipeline'ını koordine eder
 * 
 * v2.2: LAZY LOAD - OpenCV yalnızca dosya seçildiğinde yüklenir
 *       UI asla bloklanmaz, sidebar/navigation her zaman çalışır
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import AppShell from '../../components/AppShell.jsx';
import ImageInput from './components/ImageInput.jsx';
import ProcessingView from './components/ProcessingView.jsx';
import ReviewPanel from './components/ReviewPanel.jsx';
import ExportPanel from './components/ExportPanel.jsx';
// Removed local imports for opencv/pipeline
// import { loadOpenCV, isOpenCVReady, resetOpenCVLoader } from './core/opencv-loader.js';
// import { processImage, deleteMats } from './core/image-pipeline.js';
// import { analyzeAllQuestions, createDebugOverlay } from './core/bubble-detector.js';
// import { calculatePageStats, calculatePageConfidence, calculateOverallSummary } from './core/confidence-scorer.js';
import { createTemplate, TEMPLATE_PRESETS, validateTemplate } from './templates/template-manager.js';
import { OMR_VERSION, createEmptyResult } from './types.js';
import './styles/omr-v2.css';

// OpenCV status enum
const OPENCV_STATUS = {
    IDLE: 'idle',        // Not loaded, waiting for user action
    LOADING: 'loading',  // Currently loading
    READY: 'ready',      // Loaded and ready
    ERROR: 'error'       // Failed to load
};

export default function OMRV2() {
    const { t } = useTranslation();

    // Log initial render
    useEffect(() => {
        console.log('[OMR] UI rendered');
    }, []);

    // OpenCV State REMOVED
    // const [opencvStatus, setOpencvStatus] = useState(OPENCV_STATUS.IDLE);
    // const [opencvError, setOpencvError] = useState(null);

    // Input State
    const [images, setImages] = useState([]);
    const [template, setTemplate] = useState(TEMPLATE_PRESETS.STANDARD_20_5);

    // Processing State
    const [processing, setProcessing] = useState(false);
    const [currentStep, setCurrentStep] = useState('loading');
    const [progress, setProgress] = useState(0);
    const [error, setError] = useState(null);
    const [thresholdMethod, setThresholdMethod] = useState(null);
    const [result, setResult] = useState(null);
    const [debugMode, setDebugMode] = useState(false);
    const [currentPageIndex, setCurrentPageIndex] = useState(0);

    // Grading / Exam Selection State (Phase G)
    const [exams, setExams] = useState([]);
    const [selectedExamId, setSelectedExamId] = useState('');

    // Refs for idempotent processing
    const canvasRef = useRef(null);
    const processingRef = useRef(false);

    // NO AUTO-LOAD ON MOUNT - OpenCV loads only when files selected

    // Fetch Exams on mount
    useEffect(() => {
        const fetchExams = async () => {
            try {
                const token = localStorage.getItem('token');
                const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';
                const res = await fetch(`${API_BASE}/exams`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (res.ok) {
                    const data = await res.json();
                    setExams(data);
                }
            } catch (e) {
                console.error("[OMR] Failed to fetch exams", e);
            }
        };
        fetchExams();
    }, []);

    // Template değişikliği
    const handleTemplateChange = useCallback((preset) => {
        setTemplate(TEMPLATE_PRESETS[preset] || TEMPLATE_PRESETS.STANDARD_20_5);
        setResult(null);
    }, []);

    // Custom template
    const handleCustomTemplate = useCallback((config) => {
        const newTemplate = createTemplate(config);
        const validation = validateTemplate(newTemplate);
        if (validation.valid) {
            setTemplate(newTemplate);
            setResult(null);
        } else {
            setError(validation.errors.join(', '));
        }
    }, []);

    // Start processing with given files
    const startProcessing = useCallback(async (filesToProcess) => {
        if (filesToProcess.length === 0) return;

        if (processingRef.current) {
            console.log('[OMR] Processing already in progress, skipping');
            return;
        }

        processingRef.current = true;
        console.log('[OMR] Server processing started');

        setProcessing(true);
        setError(null);
        setResult(null);
        setCurrentStep('uploading');
        setProgress(0);

        const newResult = createEmptyResult(template);
        const pageResults = [];

        try {
            for (let pageIndex = 0; pageIndex < filesToProcess.length; pageIndex++) {
                const file = filesToProcess[pageIndex];

                // Progress update
                setCurrentStep('uploading');
                const baseProgress = (pageIndex / filesToProcess.length) * 100;
                setProgress(baseProgress + 5);

                // Prepare FormData
                const formData = new FormData();
                formData.append('file', file);
                formData.append('sheetType', template.sheetType || 'A-E');
                formData.append('numQuestions', template.questionCount);
                formData.append('numOptions', template.optionCount);

                setCurrentStep('processing');

                // Call Backend API
                // Assuming api.post handles the actual fetch and auth headers
                // We need to use axios or fetch directly if api.js doesn't support FormData well
                // But usually standard api wrappers do.
                // Let's use direct access via api utility if possible or fetch

                // Using fetch directly to ensure FormData correctness if api wrapper is unknown
                const token = localStorage.getItem('token');
                const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';

                let endpoint = `${API_BASE}/api/omrNEW/process`;
                if (selectedExamId) {
                    endpoint = `${API_BASE}/api/omrNEW/grade`;
                    formData.append('examId', selectedExamId);
                }

                const response = await fetch(endpoint, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`
                    },
                    body: formData
                });

                if (!response.ok) {
                    const errData = await response.json().catch(() => ({}));
                    // Handle specific error codes if needed
                    if (response.status === 403) {
                        throw new Error("Yetkisiz işlem: Bu sınav için yetkiniz yok.");
                    }
                    throw new Error(errData.error || errData.message || `Server Error: ${response.status}`);
                }

                const data = await response.json();

                // Process Result
                const questions = Array.isArray(data.perQuestion) ? data.perQuestion : [];
                const adaptedQuestions = questions.map((q) => {
                    const status = (q.status || 'BLANK').toString().toLowerCase();
                    const confidence = typeof q.confidence === 'number' ? q.confidence : 0;
                    const fillRatio = typeof q.fillRatio === 'number' ? q.fillRatio : confidence;
                    return {
                        questionIndex: q.index ?? q.questionIndex ?? 0,
                        answer: q.marked ?? q.answer ?? null,
                        correct: q.correct ?? null,
                        status,
                        confidence,
                        confidenceBreakdown: q.confidenceBreakdown || {
                            fillRatio,
                            noisePenalty: 0,
                            differenceScore: 0
                        },
                        markedOptions: Array.isArray(q.markedOptions) ? q.markedOptions : [],
                        bubbles: Array.isArray(q.bubbles) ? q.bubbles : []
                    };
                });
                // Map backend question format to frontend format if needed
                // Backend returns: { index, marked, status, confidence, ... }
                // Frontend might expect: { id, markedValue, correctValue, status ... }

                // Backend "perQuestion" is fairly rich. Let's see if it fits.
                // We might need to adapt it to "questions" array the frontend visualizer expects.

                // Store page result
                const pageResult = {
                    pageIndex,
                    questions: adaptedQuestions,
                    overallConfidence: typeof data.summary?.scorePct === 'number'
                        ? data.summary.scorePct / 100
                        : (adaptedQuestions.length
                            ? adaptedQuestions.reduce((acc, q) => acc + (q.confidence || 0), 0) / adaptedQuestions.length
                            : 0),
                    stats: data.summary,
                    overlayImageBase64: data.overlayImage, // Backend returns base64
                    errorMessage: null
                };

                pageResults.push(pageResult);

                setProgress(baseProgress + 90);
            }

            // Summarize
            // Backend calculates summary for single page, but if multiple pages, we might need to aggregate
            // For now, take the last page's summary or sum them up
            newResult.pages = pageResults;
            // newResult.summary = calculateOverallSummary(pageResults); // existing function
            // Simple mapping for now
            if (pageResults.length > 0) {
                newResult.summary = pageResults[0].stats;
            }

            setResult(newResult);
            setCurrentStep('complete');
            setProgress(100);
            console.log('[OMR] Processing finished. Result:', {
                summary: newResult.summary,
                pagesCount: newResult.pages.length,
                page0Stats: newResult.pages[0]?.stats,
                page0QuestionsCount: newResult.pages[0]?.questions?.length,
                page0FirstQ: newResult.pages[0]?.questions?.[0]
            });

        } catch (err) {
            console.error('[OMR] Processing error:', err);
            setError(err.message || 'İşlem sırasında hata oluştu');
            setCurrentStep('error');
        } finally {
            setProcessing(false);
            processingRef.current = false;
        }
    }, [template, debugMode, selectedExamId]);

    // Görüntü seçildi - AUTO START
    const handleImagesSelected = useCallback(async (files) => {
        console.log(`[OMR] Input selected: ${files.length}`);
        setImages(files);
        setResult(null);
        setError(null);

        // Auto-start processing immediately
        if (files.length > 0 && !processingRef.current) {
            startProcessing(files);
        }
    }, [startProcessing]);

    // Manual process trigger (button click)
    const handleProcess = useCallback(() => {
        if (images.length > 0) {
            startProcessing(images);
        }
    }, [images, startProcessing]);

    // Yardımcı: Dosyayı Image olarak yükle
    const loadImageFile = (file) => {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error(`Görüntü yüklenemedi: ${file.name}`));
            img.src = URL.createObjectURL(file);
        });
    };

    // retryLoadCV REMOVED - no longer needed with server-side processing

    const currentPageResult = result?.pages?.[currentPageIndex] || null;
    // const isOpencvReady = opencvStatus === OPENCV_STATUS.READY || isOpenCVReady();
    // const isOpencvLoading = opencvStatus === OPENCV_STATUS.LOADING;
    // const hasOpencvError = opencvStatus === OPENCV_STATUS.ERROR;

    // Render compact OpenCV status banner (REMOVED)
    const renderOpencvBanner = () => null;

    return (
        <AppShell
            title={t("omr.title", "Optik Okuyucu")}
            subtitle={`v${OMR_VERSION}`}
        >
            <div className="omr-v2-container">
                {/* Compact OpenCV Status Banner - non-blocking */}
                {renderOpencvBanner()}

                {/* Main Content - ALWAYS RENDERED, never blocked */}
                <div className="omr-v2-grid">
                    {/* Left Panel - Input & Config */}
                    <div className="panel">
                        <div className="stack">
                            <div className="card">
                                <h3 className="card-title">{t("omr.uploadScan", "Tarama Yükle")}</h3>
                                <ImageInput
                                    onImagesSelected={handleImagesSelected}
                                    disabled={processing}
                                    multiple={true}
                                />
                            </div>

                            <div className="card">
                                <h3 className="card-title">Template Ayarları</h3>
                                <div className="stack-sm">
                                    <div className="form-group">
                                        <label className="label">Hazır Şablon</label>
                                        <select
                                            className="select"
                                            value={Object.keys(TEMPLATE_PRESETS).find(k =>
                                                TEMPLATE_PRESETS[k].questionCount === template.questionCount &&
                                                TEMPLATE_PRESETS[k].optionCount === template.optionCount
                                            ) || 'STANDARD_20_5'}
                                            onChange={(e) => handleTemplateChange(e.target.value)}
                                            disabled={processing}
                                        >
                                            <option value="STANDARD_20_5">20 Soru / 5 Şık (A-E)</option>
                                            <option value="STANDARD_20_4">20 Soru / 4 Şık (A-D)</option>
                                            <option value="STANDARD_40_5">40 Soru / 5 Şık (A-E)</option>
                                            <option value="STANDARD_100_5">100 Soru / 5 Şık (A-E)</option>
                                        </select>
                                    </div>

                                    <div className="form-group">
                                        <label className="label">Bağlı Sınav (Puanlama İçin)</label>
                                        <select
                                            className="select"
                                            value={selectedExamId}
                                            onChange={(e) => setSelectedExamId(e.target.value)}
                                            disabled={processing}
                                        >
                                            <option value="">-- Sadece Okuma (Puanlama Yok) --</option>
                                            {exams.map(exam => (
                                                <option key={exam.id} value={exam.id}>
                                                    {exam.title} ({exam.questionsCount ?? '?'} Soru)
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="row" style={{ gap: 12 }}>
                                        <div className="form-group" style={{ flex: 1 }}>
                                            <label className="label">Soru Sayısı</label>
                                            <input
                                                type="number"
                                                className="input"
                                                min="1"
                                                max="200"
                                                value={template.questionCount}
                                                onChange={(e) => handleCustomTemplate({
                                                    ...template,
                                                    questionCount: parseInt(e.target.value) || 20
                                                })}
                                                disabled={processing}
                                            />
                                        </div>
                                        <div className="form-group" style={{ flex: 1 }}>
                                            <label className="label">Şık Sayısı</label>
                                            <input
                                                type="number"
                                                className="input"
                                                min="2"
                                                max="10"
                                                value={template.optionCount}
                                                onChange={(e) => handleCustomTemplate({
                                                    ...template,
                                                    optionCount: parseInt(e.target.value) || 5
                                                })}
                                                disabled={processing}
                                            />
                                        </div>
                                    </div>

                                    <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={debugMode}
                                            onChange={(e) => setDebugMode(e.target.checked)}
                                            disabled={processing}
                                        />
                                        Debug Overlay Göster
                                    </label>
                                </div>
                            </div>

                            {/* Process Button */}
                            <div className="omr-process-section">
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={handleProcess}
                                    disabled={processing || images.length === 0}
                                    style={{ width: '100%' }}
                                >
                                    {processing ? 'Sunucuda İşleniyor...' :
                                        'İşlemi Başlat'}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Right Panel - Results */}
                    <div className="panel">
                        {/* Processing View */}
                        {processing && (
                            <ProcessingView
                                currentStep={currentStep}
                                progress={progress}
                                error={error}
                                debugMode={debugMode}
                                thresholdMethod={thresholdMethod}
                            />
                        )}

                        {/* Error Display */}
                        {error && !processing && (
                            <div className="notice error">
                                <strong>Hata:</strong> {error}
                            </div>
                        )}

                        {/* Page Navigation */}
                        {result && result.pages.length > 1 && (
                            <div className="omr-page-nav">
                                {result.pages.map((_, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        className={`btn ${idx === currentPageIndex ? 'btn-primary' : 'btn-secondary'}`}
                                        onClick={() => setCurrentPageIndex(idx)}
                                    >
                                        Sayfa {idx + 1}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Review Panel */}
                        <ReviewPanel
                            pageResult={currentPageResult}
                            overlayImage={currentPageResult?.overlayImageBase64}
                            showDebugOverlay={debugMode}
                        />

                        {/* Export Panel */}
                        <ExportPanel
                            result={result}
                            disabled={processing}
                        />
                    </div>
                </div>

                {/* Hidden canvas for processing */}
                <canvas ref={canvasRef} style={{ display: 'none' }} />
            </div>
        </AppShell>
    );
}
