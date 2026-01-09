# Fixtures Directory

Bu klasör OMR ve diğer testler için örnek dosyaları içerir.

## Gerekli Dosyalar

### `optik_sample.jpg` (veya `.png`)
25 soruluk bir optik cevap kağıdı taraması.

**Format gereksinimleri:**
- Minimum 1200x1600 piksel
- Net, düz tarama (telefon fotosu da olabilir)
- Bubble'lar A-D veya A-E formatında
- Her satır bir soru (1-25 arası)

### Örnek Template ROI
```json
{
  "answers_main": {
    "x": 0.10,
    "y": 0.15,
    "w": 0.35,
    "h": 0.70
  },
  "questionRange": [1, 25],
  "options": ["A", "B", "C", "D"]
}
```

Bu değerleri optik formunuza göre ayarlamanız gerekebilir:
- `x`: ROI sol kenarının sayfa genişliğine oranı
- `y`: ROI üst kenarının sayfa yüksekliğine oranı
- `w`: ROI genişliğinin sayfa genişliğine oranı
- `h`: ROI yüksekliğinin sayfa yüksekliğine oranı

## Kullanım

```bash
# Worker'ı doğrudan test et
cd lms-backend/backend/omrNEW
python3 worker.py ../../fixtures/optik_sample.jpg '{"answers_main":{"x":0.1,"y":0.2,"w":0.4,"h":0.7},"questionRange":[1,25],"options":["A","B","C","D"]}' /tmp/omr_test

# Sonucu kontrol et
cat /tmp/omr_test/result.json
```
