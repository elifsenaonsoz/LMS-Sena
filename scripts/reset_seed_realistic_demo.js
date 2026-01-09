#!/usr/bin/env node

/**
 * Reset and Seed Realistic Demo Data
 * Creates proper Turkish course names, exams, and question bank
 * 
 * Usage: node scripts/reset_seed_realistic_demo.js
 */

const BASE_URL = process.env.API_URL || 'http://localhost:3000';

// Demo users
const USERS = {
    admin: { email: 'admin_demo@example.com', password: 'Admin123!', name: 'Demo Admin' },
    instructor: { email: 'instructor_demo@example.com', password: 'Instructor123!', name: 'Dr. Elif Sena Önsöz' },
    student: { email: 'student_demo@example.com', password: 'Student123!', name: 'Demo Öğrenci' },
};

// Realistic Turkish courses
const COURSES = [
    { title: 'YZM212 Makine Öğrenmesi', description: 'Denetimli ve denetimsiz öğrenme, sinir ağları, derin öğrenme temelleri' },
    { title: 'YZM214 Esnek Hesaplama', description: 'Bulanık mantık, genetik algoritmalar, karınca kolonisi optimizasyonu' },
    { title: 'YZM216 Sayısal Analiz', description: 'Sayısal yöntemler, enterpolasyon, diferansiyel denklemler' },
];

// Realistic Turkish exams
const EXAMS = [
    { title: 'Vize Sınavı (Çoktan Seçmeli)', duration: 60, seb_required: false },
    { title: 'OMR Demo Sınavı - 25 Soru', duration: 45, seb_required: false },
    { title: 'Final Sınavı (SEB Korumalı)', duration: 90, seb_required: true, seb_password: 'demo123' },
];

// 25 realistic MCQ questions for OMR demo
const QUESTIONS_25 = [
    { q: 'Makine öğrenmesinde "overfitting" (aşırı uyum) ne anlama gelir?', a: 'A', options: ['Modelin eğitim verisine çok iyi uyması', 'Modelin yeterince öğrenememesi', 'Veri setinin küçük olması', 'Öznitelik sayısının az olması'] },
    { q: 'Gradyan iniş algoritmasında öğrenme oranı (learning rate) çok büyük seçilirse ne olur?', a: 'B', options: ['Daha hızlı yakınsama', 'Optimum değer atlanabilir', 'Daha iyi genelleme', 'Hiçbir etkisi olmaz'] },
    { q: 'K-Means algoritması hangi öğrenme türüne örnektir?', a: 'C', options: ['Denetimli öğrenme', 'Pekiştirmeli öğrenme', 'Denetimsiz öğrenme', 'Yarı-denetimli öğrenme'] },
    { q: 'Yapay sinir ağlarında aktivasyon fonksiyonunun görevi nedir?', a: 'A', options: ['Doğrusal olmayan dönüşüm eklemek', 'Ağırlıkları sıfırlamak', 'Girdi verisini normalize etmek', 'Çıktı katmanını oluşturmak'] },
    { q: 'Destek vektör makinelerinde (SVM) en iyi ayırıcı düzlem nasıl belirlenir?', a: 'B', options: ['En yakın noktaya göre', 'Margin maksimize edilerek', 'Rastgele seçilerek', 'Ortalama alınarak'] },
    { q: 'Random Forest algoritmasında "bagging" ne anlama gelir?', a: 'A', options: ['Bootstrap örnekleme ile topluluk oluşturma', 'Ağaç sayısını azaltma', 'Öznitelik seçimi yapma', 'Tahminleri ortalamayla birleştirme'] },
    { q: 'Derin öğrenmede CNN (Evrişimli Sinir Ağları) hangi tür veriler için uygundur?', a: 'C', options: ['Metin verisi', 'Zaman serisi', 'Görüntü verisi', 'Tablo verisi'] },
    { q: 'LSTM ağlarında "forget gate" ne işe yarar?', a: 'B', options: ['Yeni bilgi eklemek', 'Gereksiz bilgiyi unutmak', 'Çıktı üretmek', 'Girdiyi işlemek'] },
    { q: 'Genetik algoritmalarda "crossover" operatörü ne yapar?', a: 'A', options: ['İki ebeveyni birleştirerek yavru oluşturur', 'Popülasyonu sıralar', 'Uygunluk değeri hesaplar', 'Mutasyon uygular'] },
    { q: 'Bulanık mantıkta üyelik fonksiyonu neyi temsil eder?', a: 'C', options: ['Kesin sınır değerlerini', 'Boolean değerleri', 'Bir kümeye ait olma derecesini', 'Sayısal hesaplama sonuçlarını'] },
    { q: 'Newton-Raphson yöntemi hangi amaçla kullanılır?', a: 'B', options: ['Enterpolasyon', 'Kök bulma', 'Türev hesaplama', 'Matris çarpımı'] },
    { q: 'Lagrange enterpolasyonunun dezavantajı nedir?', a: 'A', options: ['Runge fenomeni', 'Yavaş hesaplama', 'Kesinlik eksikliği', 'Uygulama zorluğu'] },
    { q: 'Karınca kolonisi optimizasyonu hangi problem sınıfı için geliştirilmiştir?', a: 'D', options: ['Sınıflandırma', 'Regresyon', 'Kümeleme', 'Kombinatoryal optimizasyon'] },
    { q: 'Parçacık sürü optimizasyonunda "pbest" neyi temsil eder?', a: 'A', options: ['Parçacığın en iyi konumu', 'Global en iyi konum', 'Ortalama hız', 'Rastgele konum'] },
    { q: 'Yapay bağışıklık sistemlerinde "klonal seçim" ne anlama gelir?', a: 'B', options: ['Rastgele seçim', 'En iyi bireylerin çoğaltılması', 'Popülasyonun azaltılması', 'Mutasyon oranının artırılması'] },
    { q: 'Runge-Kutta yöntemleri hangi denklem türünü çözmek için kullanılır?', a: 'C', options: ['Lineer denklemler', 'Polinom denklemler', 'Diferansiyel denklemler', 'Matris denklemleri'] },
    { q: 'Gauss eliminasyonu hangi işlem için kullanılır?', a: 'A', options: ['Lineer denklem sistemi çözme', 'Enterpolasyon', 'Optimizasyon', 'Kök bulma'] },
    { q: 'Simüle tavlama algoritmasında "sıcaklık" parametresinin rolü nedir?', a: 'B', options: ['Hesaplama hızını ayarlamak', 'Kötü çözümleri kabul etme olasılığını kontrol etmek', 'Popülasyon boyutunu belirlemek', 'Enerji fonksiyonunu tanımlamak'] },
    { q: 'Backpropagation algoritması hangi amaçla kullanılır?', a: 'A', options: ['Ağırlıkları güncellemek', 'Aktivasyon fonksiyonu seçmek', 'Katman sayısını belirlemek', 'Veriyi normalleştirmek'] },
    { q: 'PCA (Temel Bileşen Analizi) ne işe yarar?', a: 'C', options: ['Sınıflandırma', 'Kümeleme', 'Boyut azaltma', 'Regresyon'] },
    { q: 'Dropout tekniği sinir ağlarında neden kullanılır?', a: 'A', options: ['Overfitting önlemek', 'Eğitimi hızlandırmak', 'Doğruluğu artırmak', 'Bellek kullanımını azaltmak'] },
    { q: 'Batch normalization tekniğinin faydası nedir?', a: 'B', options: ['Veri miktarını artırır', 'Eğitimi stabilize eder', 'Katman sayısını azaltır', 'Aktivasyon fonksiyonunu değiştirir'] },
    { q: 'Transfer öğrenmede önceden eğitilmiş modeller nasıl kullanılır?', a: 'A', options: ['İlk katmanlar dondurulup son katmanlar yeniden eğitilir', 'Model tamamen yeniden eğitilir', 'Sadece son katman kullanılır', 'Model hiç değiştirilmez'] },
    { q: 'Attention mekanizması NLP\'de ne sağlar?', a: 'C', options: ['Hız artışı', 'Bellek tasarrufu', 'Bağlamsal odaklanma', 'Basit hesaplama'] },
    { q: 'BERT modelinin temel özelliği nedir?', a: 'B', options: ['Tek yönlü bağlam', 'Çift yönlü bağlam anlama', 'Sadece cümle sınıflandırma', 'Görüntü işleme'] },
];

async function main() {
    console.log('=== Realistic Demo Seed ===\n');

    // Login as instructor
    console.log('1. Logging in as instructor...');
    const loginRes = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: USERS.instructor.email, password: USERS.instructor.password }),
    });

    if (!loginRes.ok) {
        console.error('❌ Login failed. Make sure demo users exist.');
        console.log('   Trying to create instructor user...');
        const regRes = await fetch(`${BASE_URL}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...USERS.instructor, role: 'INSTRUCTOR' }),
        });
        if (!regRes.ok) {
            console.error('❌ Could not create user');
            process.exit(1);
        }
        console.log('   ✓ Created instructor user');
        return main(); // Retry
    }

    const { token, user } = await loginRes.json();
    console.log(`✅ Logged in: ${user.name}\n`);
    const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

    // Create courses
    console.log('2. Creating courses...');
    const createdCourses = [];

    for (const course of COURSES) {
        try {
            const res = await fetch(`${BASE_URL}/courses`, {
                method: 'POST',
                headers,
                body: JSON.stringify(course),
            });
            if (res.ok) {
                const created = await res.json();
                createdCourses.push(created);
                console.log(`   ✓ ${course.title} (ID: ${created.id})`);
            } else {
                console.log(`   ⚠ ${course.title} - already exists or error`);
            }
        } catch (e) {
            console.log(`   ⚠ ${course.title} - ${e.message}`);
        }
    }
    console.log('');

    // Get first course for exams
    let courseId = createdCourses[0]?.id;
    if (!courseId) {
        const coursesRes = await fetch(`${BASE_URL}/courses`, { headers });
        const courses = await coursesRes.json();
        courseId = courses[0]?.id;
        console.log(`   Using existing course ID: ${courseId}`);
    }

    if (!courseId) {
        console.error('❌ No course available for exams');
        process.exit(1);
    }

    // Create exams
    console.log('3. Creating exams...');
    let omrExamId = null;

    for (const exam of EXAMS) {
        try {
            const res = await fetch(`${BASE_URL}/exams`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ ...exam, courseId }),
            });
            if (res.ok) {
                const created = await res.json();
                console.log(`   ✓ ${exam.title} (ID: ${created.id})`);
                if (exam.title.includes('OMR')) {
                    omrExamId = created.id;
                }
            } else {
                console.log(`   ⚠ ${exam.title} - error creating`);
            }
        } catch (e) {
            console.log(`   ⚠ ${exam.title} - ${e.message}`);
        }
    }
    console.log('');

    // Create questions for OMR exam
    if (omrExamId) {
        console.log(`4. Creating 25 questions for OMR exam (ID: ${omrExamId})...`);
        const answerKey = [];

        for (let i = 0; i < QUESTIONS_25.length; i++) {
            const q = QUESTIONS_25[i];
            try {
                const res = await fetch(`${BASE_URL}/questions`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        examId: omrExamId,
                        question_text: `Soru ${i + 1}: ${q.q}`,
                        question_type: 'MCQ',
                        points: 4,
                        option_a: q.options[0],
                        option_b: q.options[1],
                        option_c: q.options[2],
                        option_d: q.options[3],
                        correct_answer: q.a,
                    }),
                });
                if (res.ok) {
                    answerKey.push(q.a);
                    if (i < 5 || i === 24) {
                        console.log(`   ✓ Soru ${i + 1}: ${q.a}`);
                    } else if (i === 5) {
                        console.log(`   ... (adding questions 6-24)`);
                    }
                }
            } catch (e) {
                console.log(`   ⚠ Question ${i + 1} - ${e.message}`);
            }
        }

        console.log(`\n   📋 Answer Key: ${answerKey.join(',')}`);
        console.log(`   📝 Total Questions: ${answerKey.length}`);
    } else {
        console.log('4. Skipping questions (no OMR exam created)\n');
    }

    console.log('\n=== Demo Seed Complete ===');
    console.log(`Courses: ${createdCourses.length || 'using existing'}`);
    console.log(`OMR Exam ID: ${omrExamId || 'N/A'}`);
    console.log('\nDemo Users:');
    Object.entries(USERS).forEach(([role, u]) => {
        console.log(`  ${role}: ${u.email} / ${u.password}`);
    });
}

main().catch(err => {
    console.error('Error:', err);
    process.exit(1);
});
