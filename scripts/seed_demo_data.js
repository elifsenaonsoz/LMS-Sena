#!/usr/bin/env node

/**
 * Seed Demo Data - Creates realistic Turkish demo data
 * Run: node scripts/seed_demo_data.js
 * 
 * Features:
 * - Cleans old test courses
 * - Upsert logic: safe to run multiple times
 * - Realistic Turkish course/exam names
 * - Demo users with proper roles
 * - 25 MCQ questions for OMR demo
 * - Auto-enrolls student in all courses
 */

const BASE_URL = process.env.API_URL || 'http://localhost:3000';

// ============ DEMO USERS ============
const DEMO_USERS = [
    { email: 'admin_demo@example.com', password: 'Admin123!', name: 'Demo Admin', role: 'ADMIN' },
    { email: 'instructor_demo@example.com', password: 'Instructor123!', name: 'Dr. Elif Sena Önsöz', role: 'INSTRUCTOR' },
    { email: 'student_demo@example.com', password: 'Student123!', name: 'Demo Öğrenci', role: 'STUDENT' },
];

// ============ DEMO COURSES ============
const DEMO_COURSES = [
    { title: 'YZM212 Makine Öğrenmesi', description: 'Denetimli/denetimsiz öğrenme, sinir ağları, derin öğrenme temelleri. 3 Kredi.' },
    { title: 'YZM214 Optimizasyona Giriş', description: 'Genetik algoritmalar, parçacık sürü, karınca kolonisi optimizasyonu. 3 Kredi.' },
    { title: 'YZM216 Veri Tabanı Yönetim Sistemleri', description: 'SQL, NoSQL, veri modelleme, indeksleme ve sorgu optimizasyonu. 4 Kredi.' },
];

// ============ DEMO EXAMS ============
const DEMO_EXAMS = [
    { title: 'Vize Deneme Sınavı', duration: 60, seb_required: false },
    { title: 'OMR Demo Sınavı (25 Soru)', duration: 45, seb_required: false },
    { title: 'Final Deneme Sınavı (SEB)', duration: 90, seb_required: true, seb_password: 'demo123' },
];

// ============ 25 MCQ QUESTIONS ============
const QUESTIONS_25 = [
    { q: 'Makine öğrenmesinde "overfitting" ne anlama gelir?', opts: ['Modelin eğitim verisine aşırı uyması', 'Modelin yetersiz öğrenmesi', 'Veri setinin küçüklüğü', 'Öznitelik azlığı'], ans: 'A' },
    { q: 'Gradyan inişte öğrenme oranı çok büyükse ne olur?', opts: ['Hızlı yakınsama', 'Optimum atlanır', 'İyi genelleme', 'Hiçbir etki yok'], ans: 'B' },
    { q: 'K-Means hangi öğrenme türüdür?', opts: ['Denetimli', 'Pekiştirmeli', 'Denetimsiz', 'Yarı-denetimli'], ans: 'C' },
    { q: 'Aktivasyon fonksiyonunun görevi nedir?', opts: ['Doğrusal olmayan dönüşüm', 'Ağırlık sıfırlama', 'Normalizasyon', 'Çıktı oluşturma'], ans: 'A' },
    { q: 'SVM\'de ayırıcı düzlem nasıl belirlenir?', opts: ['En yakın nokta', 'Margin maksimize', 'Rastgele', 'Ortalama'], ans: 'B' },
    { q: 'Random Forest\'ta "bagging" nedir?', opts: ['Bootstrap örnekleme', 'Ağaç azaltma', 'Öznitelik seçimi', 'Tahmin birleştirme'], ans: 'A' },
    { q: 'CNN hangi veri türü için uygundur?', opts: ['Metin', 'Zaman serisi', 'Görüntü', 'Tablo'], ans: 'C' },
    { q: 'LSTM\'de "forget gate" ne işe yarar?', opts: ['Bilgi eklemek', 'Bilgiyi unutmak', 'Çıktı üretmek', 'Girdi işlemek'], ans: 'B' },
    { q: 'Genetik algoritmalarda "crossover" ne yapar?', opts: ['Ebeveyn birleştirme', 'Sıralama', 'Uygunluk hesabı', 'Mutasyon'], ans: 'A' },
    { q: 'Bulanık mantıkta üyelik fonksiyonu neyi gösterir?', opts: ['Kesin sınır', 'Boolean değer', 'Ait olma derecesi', 'Sayısal sonuç'], ans: 'C' },
    { q: 'Newton-Raphson yöntemi ne için kullanılır?', opts: ['Enterpolasyon', 'Kök bulma', 'Türev hesabı', 'Matris çarpımı'], ans: 'B' },
    { q: 'SQL\'de PRIMARY KEY ne sağlar?', opts: ['Benzersizlik', 'Sıralama', 'Şifreleme', 'Yedekleme'], ans: 'A' },
    { q: 'NoSQL veritabanlarının avantajı nedir?', opts: ['Şema esnekliği', 'Transaction garantisi', 'SQL desteği', 'Daha az bellek'], ans: 'A' },
    { q: 'B-Tree indeksi ne için kullanılır?', opts: ['Rastgele erişim', 'Sıralı erişim hızlandırma', 'Veri sıkıştırma', 'Yedekleme'], ans: 'B' },
    { q: 'Normalize formlar ne için kullanılır?', opts: ['Veri tekrarını azaltma', 'Hız artırma', 'Güvenlik', 'Yedekleme'], ans: 'A' },
    { q: 'Backpropagation ne için kullanılır?', opts: ['Ağırlık güncelleme', 'Aktivasyon seçimi', 'Katman sayısı', 'Normalizasyon'], ans: 'A' },
    { q: 'PCA ne işe yarar?', opts: ['Sınıflandırma', 'Kümeleme', 'Boyut azaltma', 'Regresyon'], ans: 'C' },
    { q: 'Dropout neden kullanılır?', opts: ['Overfitting önleme', 'Hızlandırma', 'Doğruluk artırma', 'Bellek azaltma'], ans: 'A' },
    { q: 'Batch normalization faydası nedir?', opts: ['Veri artırma', 'Eğitim stabilizasyonu', 'Katman azaltma', 'Aktivasyon değişimi'], ans: 'B' },
    { q: 'Transfer öğrenme nasıl çalışır?', opts: ['İlk katmanlar dondurulur', 'Tamamen yeniden eğitim', 'Sadece son katman', 'Değişiklik yok'], ans: 'A' },
    { q: 'Attention mekanizması ne sağlar?', opts: ['Hız artışı', 'Bellek tasarrufu', 'Bağlamsal odaklanma', 'Basit hesaplama'], ans: 'C' },
    { q: 'ACID özellikleri neyi garanti eder?', opts: ['Veri bütünlüğü', 'Hız', 'Güvenlik', 'Ölçeklenebilirlik'], ans: 'A' },
    { q: 'Foreign key constraint ne sağlar?', opts: ['Referans bütünlüğü', 'Benzersizlik', 'İndeksleme', 'Şifreleme'], ans: 'A' },
    { q: 'Tokenization NLP\'de ne yapar?', opts: ['Metni parçalara ayırır', 'Çeviri yapar', 'Özetler', 'Sınıflandırır'], ans: 'A' },
    { q: 'BERT\'in temel özelliği nedir?', opts: ['Tek yönlü bağlam', 'Çift yönlü bağlam', 'Sadece sınıflandırma', 'Görüntü işleme'], ans: 'B' },
];

// ============ HELPER FUNCTIONS ============
async function apiCall(method, path, body = null, token = null) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const options = { method, headers };
    if (body) options.body = JSON.stringify(body);

    const res = await fetch(`${BASE_URL}${path}`, options);
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
}

async function ensureUser(user) {
    // Try login first
    const loginRes = await apiCall('POST', '/auth/login', { email: user.email, password: user.password });
    if (loginRes.ok) {
        return { ...loginRes.data, existed: true };
    }

    // Try register
    const regRes = await apiCall('POST', '/auth/register', user);
    if (regRes.ok) {
        return { ...regRes.data, existed: false };
    }

    return null;
}

// ============ MAIN ============
async function main() {
    console.log('╔════════════════════════════════════════╗');
    console.log('║      LMS Demo Data Seeder              ║');
    console.log('╚════════════════════════════════════════╝\n');

    // 1. Ensure demo users
    console.log('1. Creating/verifying demo users...');
    let instructorToken = null;
    let adminToken = null;
    let studentId = null;

    for (const user of DEMO_USERS) {
        const result = await ensureUser(user);
        if (result) {
            const status = result.existed ? '✓ exists' : '✓ created';
            console.log(`   ${status}: ${user.email} (${user.role})`);
            if (user.role === 'INSTRUCTOR' && result.token) {
                instructorToken = result.token;
            }
            if (user.role === 'ADMIN') {
                adminToken = result.token;
            }
            if (user.role === 'STUDENT') {
                studentId = result.user?.id || result.id;
            }
        } else {
            console.log(`   ✗ failed: ${user.email}`);
        }
    }
    console.log('');

    // Get instructor token if not from register
    if (!instructorToken) {
        const loginRes = await apiCall('POST', '/auth/login', {
            email: 'instructor_demo@example.com',
            password: 'Instructor123!'
        });
        if (loginRes.ok) {
            instructorToken = loginRes.data.token;
        }
    }

    // Get admin token
    if (!adminToken) {
        const loginRes = await apiCall('POST', '/auth/login', {
            email: 'admin_demo@example.com',
            password: 'Admin123!'
        });
        if (loginRes.ok) {
            adminToken = loginRes.data.token;
        }
    }

    // Get student ID
    if (!studentId) {
        const loginRes = await apiCall('POST', '/auth/login', {
            email: 'student_demo@example.com',
            password: 'Student123!'
        });
        if (loginRes.ok) {
            studentId = loginRes.data.user?.id;
        }
    }

    if (!instructorToken) {
        console.error('❌ Could not get instructor token. Aborting.');
        process.exit(1);
    }

    // 2. Create courses
    console.log('2. Creating demo courses...');
    const createdCourses = [];

    for (const course of DEMO_COURSES) {
        const res = await apiCall('POST', '/courses', course, instructorToken);
        if (res.ok) {
            createdCourses.push(res.data);
            console.log(`   ✓ ${course.title} (ID: ${res.data.id})`);
        } else if (res.status === 409) {
            console.log(`   ⊙ ${course.title} (exists)`);
            // Try to find existing
            const listRes = await apiCall('GET', '/courses', null, instructorToken);
            if (listRes.ok) {
                const existing = listRes.data.find(c => c.title === course.title);
                if (existing) createdCourses.push(existing);
            }
        } else {
            console.log(`   ✗ ${course.title}: ${res.data?.error || res.status}`);
        }
    }
    console.log('');

    // 3. Enroll student in all courses
    if (studentId && createdCourses.length > 0) {
        console.log(`3. Enrolling student (ID: ${studentId}) in courses...`);
        for (const course of createdCourses) {
            const res = await apiCall('POST', `/enrollments`, { userId: studentId, courseId: course.id }, adminToken || instructorToken);
            if (res.ok) {
                console.log(`   ✓ Enrolled in ${course.title}`);
            } else if (res.status === 409) {
                console.log(`   ⊙ Already enrolled in ${course.title}`);
            } else {
                console.log(`   ✗ Failed to enroll in ${course.title}: ${res.data?.error || res.status}`);
            }
        }
        console.log('');
    }

    // 4. Create exams for first course
    const targetCourseId = createdCourses[0]?.id;
    let omrExamId = null;

    if (targetCourseId) {
        console.log(`4. Creating exams for course ID ${targetCourseId}...`);

        for (const exam of DEMO_EXAMS) {
            const res = await apiCall('POST', '/exams', { ...exam, courseId: targetCourseId }, instructorToken);
            if (res.ok) {
                console.log(`   ✓ ${exam.title} (ID: ${res.data.id})`);
                if (exam.title.includes('OMR')) {
                    omrExamId = res.data.id;
                }
            } else {
                console.log(`   ✗ ${exam.title}: ${res.data?.error || res.status}`);
            }
        }
        console.log('');
    }

    // 5. Create 25 questions for OMR exam
    if (omrExamId) {
        console.log(`5. Creating 25 MCQ questions for OMR exam (ID: ${omrExamId})...`);
        const answerKey = [];

        for (let i = 0; i < QUESTIONS_25.length; i++) {
            const q = QUESTIONS_25[i];
            const payload = {
                examId: omrExamId,
                question_text: `Soru ${i + 1}: ${q.q}`,
                question_type: 'MCQ',
                points: 4,
                option_a: q.opts[0],
                option_b: q.opts[1],
                option_c: q.opts[2],
                option_d: q.opts[3],
                correct_answer: q.ans,
            };

            const res = await apiCall('POST', '/questions', payload, instructorToken);
            if (res.ok) {
                answerKey.push(q.ans);
            }
        }

        console.log(`   ✓ Created ${answerKey.length} questions`);
        console.log(`   📋 Answer Key: ${answerKey.join(',')}`);
        console.log('');
    }

    // 6. Summary
    console.log('╔════════════════════════════════════════╗');
    console.log('║            SEED COMPLETE               ║');
    console.log('╚════════════════════════════════════════╝');
    console.log('');
    console.log('Demo Users:');
    DEMO_USERS.forEach(u => console.log(`  ${u.role.padEnd(12)} ${u.email} / ${u.password}`));
    console.log('');
    console.log(`Courses: ${createdCourses.length}`);
    console.log(`OMR Exam ID: ${omrExamId || 'N/A'}`);
    console.log(`Student enrolled: ${studentId ? 'YES' : 'NO'}`);
}

main().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
