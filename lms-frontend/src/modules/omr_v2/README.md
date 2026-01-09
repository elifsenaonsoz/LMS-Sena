# OMR V2 - Optik Okuyucu Sistemi

Frontend-only, OpenCV.js tabanlı optik form okuyucu.

## Özellikler

- **Tam OpenCV.js Pipeline**: Grayscale → Blur → Edge → Contour → Corner → Perspective → Threshold → Bubble
- **Adaptive Threshold Fallback**: 4 farklı parametre ile otomatik fallback
- **Çoklu İşaret Tespiti**: Birden fazla işaretleme geçersiz sayılır
- **Confidence Scoring**: Fill ratio, fark skoru ve gürültü cezası ile hesaplama
- **Template Versiyonlama**: Checksum ile template doğrulama
- **Multi-Page**: Birden fazla sayfa desteği
- **Debug Overlay**: Köşe ve bubble görselleştirme

## Kullanım

```bash
cd lms-frontend
npm run dev
# http://localhost:5173/omr-v2
```

## Dosya Yapısı

```
src/modules/omr_v2/
├── index.jsx              # Ana bileşen
├── types.js               # Tipler ve sabitler
├── core/
│   ├── opencv-loader.js   # OpenCV.js CDN loader
│   ├── image-pipeline.js  # Görüntü işleme
│   ├── bubble-detector.js # Bubble algılama
│   └── confidence-scorer.js
├── templates/
│   └── template-manager.js
├── components/
│   ├── ImageInput.jsx
│   ├── ProcessingView.jsx
│   ├── ReviewPanel.jsx
│   └── ExportPanel.jsx
└── styles/
    └── omr-v2.css
```

## Confidence Hesaplama

```
confidence = (fillRatio × 0.4) + (differenceScore × 0.4) - noisePenalty - multiMarkPenalty
```

- **fillRatio**: En yüksek doluluk oranı (0-1)
- **differenceScore**: İlk ve ikinci en yüksek arasındaki fark
- **noisePenalty**: Belirsiz bubble sayısı × 0.1
- **multiMarkPenalty**: Çoklu işaret varsa 0.5

## Limitasyonlar

1. Minimum 300 DPI önerilir
2. 4 köşe marker gereklidir
3. Çok bozuk görüntülerde corner detection başarısız olabilir
4. OpenCV.js CDN'e bağımlıdır (~8MB)

## JSON Export Formatı

```json
{
  "version": "2.0.0",
  "processedAt": "2025-01-09T...",
  "template": {
    "templateVersion": "1.0.0",
    "checksum": "a1b2c3d4",
    "questionCount": 20,
    "optionCount": 5
  },
  "pages": [{
    "pageIndex": 0,
    "questions": [{
      "questionIndex": 1,
      "answer": "B",
      "status": "marked",
      "confidence": 0.92,
      "confidenceBreakdown": {...}
    }],
    "stats": { "marked": 18, "blank": 1, "invalid": 1 }
  }],
  "summary": { "totalQuestions": 20, "overallConfidence": 0.87 }
}
```
