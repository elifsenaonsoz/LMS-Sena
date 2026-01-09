# LMS Demo Script (5 Dakika)

## Hazırlık

```bash
cd /Users/elifsena/Desktop/Savas_Final
./scripts/start_demo.sh
```

---

## 1. Login Ekranı (1 dk)

1. http://localhost:5173 aç
2. **TR/EN toggle** göster (sağ üst)
3. TR seçili iken tüm UI Türkçe
4. **Giriş Yap** sekmesi:
   - Email: `instructor_demo@example.com`
   - Şifre: `Instructor123!`
5. **Kayıt Ol** sekmesi göster:
   - Öğrenci / Eğitmen kartları
   - Form alanları
6. **Misafir Girişi** butonu göster
7. Google/Microsoft butonları göster

---

## 2. Instructor Dashboard (1 dk)

1. Giriş yap (Instructor)
2. **Ders Seçin** dropdown:
   - YZM212 Makine Öğrenmesi
   - YZM214 Optimizasyona Giriş
   - YZM216 Veri Tabanı
3. **Sınav Seçin**:
   - OMR Demo Sınavı (25 Soru)
4. Soru listesini göster

---

## 3. OMR Tarama (2 dk)

1. Soldaki menüden **Optik Okuyucu** tıkla
2. **Tarama Yükle**: fixtures/optik_sample.jpg
3. **Form Tipi**: A-B-C-D-E (5 seçenek)
4. **Sınav**: OMR Demo Sınavı
5. **İşle ve Notla** tıkla
6. Sonuçları göster:
   - ✅ GERÇEK TARAMA (OpenCV) badge
   - Doğru / Yanlış / Boş / Belirsiz sayıları (TR)
   - Kart renkleri (yeşil/kırmızı/turuncu)
   - Güvenilirlik (%) değerleri

---

## 4. Admin Panel (30 sn)

1. Çıkış yap
2. Admin ile giriş: `admin_demo@example.com` / `Admin123!`
3. Admin tüm kursları görüyor
4. Kullanıcı yönetimi göster

---

## 5. Mobil Uygulama (30 sn)

1. lms-mobile'ı göster (simulator veya telefon)
2. Giriş yap
3. Kurslar -> Sınavlar
4. Optik Tara -> Kamera
5. Sonuç göster

---

## Ana Mesaj

> "3 platform tam entegre çalışıyor: Web, Desktop, Mobile.
> Mobil cihazdan optik formu tarayıp sonuçları anında görebiliyoruz.
> Tüm UI Türkçe, gerçek OpenCV ile tarama yapılıyor."

---

## Demo Users Quick Reference

```
Admin:      admin_demo@example.com / Admin123!
Instructor: instructor_demo@example.com / Instructor123!
Student:    student_demo@example.com / Student123!
```

---

## Sorun Olursa

```bash
# Backend restart
pkill -f "node app.js"
cd lms-backend && node app.js

# Frontend restart
pkill -f vite
cd lms-frontend && npm run dev

# Verify all
./scripts/verify_all_today.sh
```
