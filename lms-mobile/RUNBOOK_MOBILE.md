# Mobile App Runbook (LMS Expo)

Bu döküman, mobil uygulamayı çalıştırmak ve OMR kamera taramasını test etmek için gereken adımları açıklar.

## Gereksinimler

- Node.js 18+
- Expo CLI: `npm install -g expo-cli`
- iOS: Xcode + Simulator veya fiziksel cihaz
- Android: Android Studio + Emulator veya fiziksel cihaz
- Expo Go app (fiziksel cihazlar için)

---

## Kurulum

```bash
cd lms-mobile
npm install
```

---

## Ortam Değişkenleri

`.env` dosyası oluştur (veya app.json'da yapılandır):

```bash
# Local development
EXPO_PUBLIC_API_BASE_URL=http://localhost:3000

# Android emulator için
EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3000

# Production (tunnel/domain açıksa)
EXPO_PUBLIC_API_BASE_URL=https://api.elifsenaonsoz.site
```

---

## Çalıştırma

```bash
# Expo dev server başlat
npx expo start

# iOS Simulator
npx expo start --ios

# Android Emulator
npx expo start --android

# Web (test için)
npx expo start --web
```

---

## Demo Akışı

### 1. Login
- Email: `student_demo@example.com`
- Password: `Student123!`
- Veya "Misafir Giriş" ile devam

### 2. Kurslar
- Giriş sonrası otomatik kurs listesi görünür
- "YZM212 Makine Öğrenmesi" seç

### 3. Sınavlar
- "OMR Demo Sınavı (25 Soru)" seç

### 4. OMR Tarama
- "Optik Tara" butonuna tıkla
- Kamera izni ver
- Optik formu çek veya galeriden seç
- "Gönder" ile backend'e yolla
- Sonuçları mobilde gör

---

## Kamera Kullanımı

### Expo Camera

```tsx
import * as ImagePicker from 'expo-image-picker';

const takePhoto = async () => {
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    quality: 1,
  });
  
  if (!result.canceled) {
    // Upload to backend
    uploadToOMR(result.assets[0].uri);
  }
};
```

### Backend'e Gönderme

```tsx
const uploadToOMR = async (uri) => {
  const formData = new FormData();
  formData.append('file', {
    uri,
    name: 'scan.jpg',
    type: 'image/jpeg',
  });
  formData.append('sheetType', 'A-E');
  formData.append('examId', '30'); // OMR demo exam
  
  const response = await fetch(`${API_BASE}/api/omrNEW/grade`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
    body: formData,
  });
  
  const data = await response.json();
  // Show results
};
```

---

## Ekranlar

| Ekran | Dosya | Açıklama |
|-------|-------|----------|
| Login | LoginScreen | Email/password + guest |
| Courses | CoursesScreen | Kayıtlı dersler |
| Exams | ExamsScreen | Ders sınavları |
| Exam Detail | ExamDetailScreen | Sınav bilgisi |
| OMR Scan | OMRScreen | Kamera + upload |

---

## Sorun Giderme

| Sorun | Çözüm |
|-------|-------|
| "Network request failed" | API_BASE_URL kontrol, backend çalışıyor mu? |
| Kamera izni yok | Ayarlar > Uygulama > İzinler |
| Android'de localhost | `10.0.2.2` kullan |
| iOS'ta HTTP hata | Info.plist'te NSAppTransportSecurity ekle |
| Expo build hata | `npx expo prebuild --clean` |

---

## Build (Production)

### APK (Android)

```bash
npx expo build:android -t apk
# veya
eas build -p android --profile preview
```

### IPA (iOS)

```bash
npx expo build:ios -t archive
# veya
eas build -p ios --profile preview
```

---

## Test Fixture

Demo için `fixtures/optik_sample.jpg` dosyasını kullan:
1. Transfer to phone
2. OMR ekranında galeriden seç
3. Sonuçları doğrula

---

## Kanıt

```bash
# Dev run log
npx expo start 2>&1 | tee ../logs/mobile_dev_run.txt

# Screenshot
# iOS: Cmd+S (Simulator)
# Android: Ctrl+S (Emulator)
```
