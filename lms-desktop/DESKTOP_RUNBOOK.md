# Desktop App Runbook (LMS Electron)

Bu döküman, Electron masaüstü uygulamasını çalıştırmak için gereken adımları açıklar.

## Gereksinimler

- Node.js 18+
- macOS 12+ / Windows 10+ / Ubuntu 20.04+

---

## Kurulum

```bash
cd lms-desktop
npm install
```

---

## Ortam Değişkenleri

`src/main.js` veya `.env` dosyasında:

```bash
# Local development
LMS_API_BASE=http://localhost:5173

# Production (tunnel açıksa)
LMS_API_BASE=https://lms.elifsenaonsoz.site
```

---

## Geliştirme Modu

```bash
npm run dev
```

Bu komut:
1. Vite dev server başlatır (frontend için)
2. Electron main process başlatır
3. Renderer process yüklenir

---

## Demo Akışı

1. App açılır
2. Login sayfası görünür
3. Demo kullanıcı ile giriş:
   - `instructor_demo@example.com` / `Instructor123!`
4. Dashboard görünür
5. Kurslar, sınavlar, OMR işlemleri web ile aynı

---

## Build (Production)

### macOS

```bash
npm run dist
# Çıktı: dist/LMS*.dmg
```

### Windows

```bash
# Windows'ta çalıştır
npm run dist
# Çıktı: dist/LMS*.exe
```

### Linux

```bash
npm run dist
# Çıktı: dist/LMS*.AppImage, dist/LMS*.deb
```

---

## CI/CD (GitHub Actions)

`.github/workflows/desktop-build.yml` mevcut:

```yaml
# Trigger: push to main (lms-desktop/** paths)
# Matrix: macos-latest, windows-latest, ubuntu-latest
# Artifacts: .dmg, .exe, .AppImage, .deb
```

### Manuel Çalıştırma

```bash
# GitHub'da Actions sekmesinden "Run workflow"
```

---

## Özellikler

| Özellik | Durum | Notlar |
|---------|-------|--------|
| Login | ✅ | Web ile aynı |
| Courses | ✅ | API'den yüklenir |
| Exams | ✅ | SEB desteği |
| OMR | ✅ | Dosya yükle ve işle |
| Tray Icon | ⚠️ | Temel destek |
| Auto-update | ⚠️ | Yapılandırma gerekli |
| Offline | 🔧 | Planlı |

---

## Proje Yapısı

```
lms-desktop/
├── src/
│   ├── main.js          # Electron main process
│   ├── preload.js       # Context bridge
│   └── renderer/        # React components (opsiyonel)
├── assets/
│   └── icon.png         # App icon
├── resources/           # Platform-specific resources
├── package.json
└── electron-builder.yml # Build config
```

---

## Sorun Giderme

| Sorun | Çözüm |
|-------|-------|
| "Cannot find module" | `npm install` |
| White screen | DevTools aç (Cmd+Option+I), console kontrol |
| Build fail | Node version kontrol (18+) |
| Code signing | macOS'ta Keychain Access kontrol |
| Windows Defender | Exclusion ekle veya sign |

---

## Kanıt

```bash
# Dev run log
npm run dev 2>&1 | tee ../logs/desktop_dev_run.txt

# Screenshot
# macOS: Cmd+Shift+3 (screen) or Cmd+Shift+4 (selection)
```

---

## Hızlı Başlangıç (3 Komut)

```bash
cd lms-desktop
npm install
npm run dev
```

Uygulama açılmalı ve login sayfası görünmeli.
