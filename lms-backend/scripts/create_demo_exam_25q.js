#!/usr/bin/env node

/**
 * Seed Demo OMR Exam
 * 
 * Creates a 25-question MCQ exam for OMR testing
 */

const BASE_URL = process.env.API_URL || 'http://localhost:3000';

const DEMO_QUESTIONS = [
    { q: "Türkiye'nin başkenti neresidir?", options: ["İstanbul", "Ankara", "İzmir", "Bursa"], correct: "B" },
    { q: "2 + 2 kaç eder?", options: ["3", "4", "5", "6"], correct: "B" },
    { q: "Dünyanın en büyük okyanusu hangisidir?", options: ["Atlantik", "Hint", "Pasifik", "Arktik"], correct: "C" },
    { q: "Hangisi bir programlama dilidir?", options: ["HTML", "CSS", "Python", "XML"], correct: "C" },
    { q: "İnsan vücudundaki en büyük organ hangisidir?", options: ["Kalp", "Beyin", "Deri", "Karaciğer"], correct: "C" },
    { q: "Hangisi bir kıta değildir?", options: ["Avrupa", "Asya", "Hindistan", "Afrika"], correct: "C" },
    { q: "Bir yılda kaç ay vardır?", options: ["10", "11", "12", "13"], correct: "C" },
    { q: "Güneş sistemindeki en büyük gezegen hangisidir?", options: ["Mars", "Jüpiter", "Satürn", "Neptün"], correct: "B" },
    { q: "H2O'nun adı nedir?", options: ["Oksijen", "Hidrojen", "Su", "Karbondioksit"], correct: "C" },
    { q: "Hangisi bir memeli değildir?", options: ["Balina", "Yunus", "Köpekbalığı", "Fok"], correct: "C" },
    { q: "Bir üçgenin iç açıları toplamı kaç derecedir?", options: ["90", "180", "270", "360"], correct: "B" },
    { q: "Hangisi bir renk değildir?", options: ["Kırmızı", "Mavi", "Müzik", "Yeşil"], correct: "C" },
    { q: "Bir haftada kaç gün vardır?", options: ["5", "6", "7", "8"], correct: "C" },
    { q: "Hangisi bir meyve değildir?", options: ["Elma", "Havuç", "Muz", "Portakal"], correct: "B" },
    { q: "Elektriği kim buldu?", options: ["Newton", "Einstein", "Franklin", "Edison"], correct: "C" },
    { q: "Hangisi bir ülke değildir?", options: ["Fransa", "Paris", "Almanya", "İtalya"], correct: "B" },
    { q: "Bir düzinede kaç tane vardır?", options: ["6", "10", "12", "24"], correct: "C" },
    { q: "Hangisi bir element değildir?", options: ["Altın", "Gümüş", "Bronz", "Demir"], correct: "C" },
    { q: "Bir santimetrede kaç milimetre vardır?", options: ["1", "10", "100", "1000"], correct: "B" },
    { q: "Hangisi bir gezegen değildir?", options: ["Mars", "Güneş", "Venüs", "Merkür"], correct: "B" },
    { q: "DNA'nın tam adı nedir?", options: ["Deoksiribonükleik Asit", "Ribonükleik Asit", "Amino Asit", "Yağ Asidi"], correct: "A" },
    { q: "Hangisi bir baş şehir değildir?", options: ["Tokyo", "Berlin", "New York", "Londra"], correct: "C" },
    { q: "Bir metrede kaç santimetre vardır?", options: ["10", "100", "1000", "10000"], correct: "B" },
    { q: "Hangisi bir deniz canlısı değildir?", options: ["Yılan", "Balık", "Denizanası", "Ahtapot"], correct: "A" },
    { q: "Pi sayısının yaklaşık değeri nedir?", options: ["2.14", "3.14", "4.14", "5.14"], correct: "B" },
];

async function main() {
    console.log("=== Seed Demo OMR Exam ===\n");

    // 1. Login as instructor
    console.log("1. Logging in as instructor...");
    let loginRes = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'instructor_demo@example.com', password: 'Instructor123!' })
    });

    if (!loginRes.ok) {
        loginRes = await fetch(`${BASE_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'instructor@example.com', password: 'password123' })
        });
    }

    if (!loginRes.ok) {
        console.error("❌ Instructor login failed");
        process.exit(1);
    }

    const { token, user } = await loginRes.json();
    console.log(`✅ Logged in as: ${user.name}\n`);
    const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

    // 2. Get or create course
    console.log("2. Getting/creating course...");
    const coursesRes = await fetch(`${BASE_URL}/courses`, { headers });
    const courses = await coursesRes.json();
    let courseId = courses.find(c => c.instructorId === user.id)?.id;

    if (!courseId) {
        const newCourse = await fetch(`${BASE_URL}/courses`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                title: 'OMR Demo Kursu',
                description: 'OMR testi için örnek kurs',
                instructorId: user.id
            })
        });
        if (newCourse.ok) {
            courseId = (await newCourse.json()).id;
            console.log(`✅ Created new course ID: ${courseId}\n`);
        }
    } else {
        console.log(`✅ Using existing course ID: ${courseId}\n`);
    }

    if (!courseId) {
        console.error("❌ Could not get/create course");
        process.exit(1);
    }

    // 3. Create exam
    console.log("3. Creating OMR demo exam (25 questions)...");
    const examRes = await fetch(`${BASE_URL}/exams`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            courseId,
            title: `OMR Demo Sınavı ${Date.now()}`,
            description: '25 soruluk OMR test sınavı',
            duration: 60,
            shuffleQuestions: false
        })
    });

    if (!examRes.ok) {
        console.error("❌ Failed to create exam:", await examRes.text());
        process.exit(1);
    }

    const exam = await examRes.json();
    console.log(`✅ Created exam ID: ${exam.id}\n`);

    // 4. Add questions
    console.log("4. Adding 25 questions...");
    let addedCount = 0;

    for (let i = 0; i < DEMO_QUESTIONS.length; i++) {
        const q = DEMO_QUESTIONS[i];
        const qRes = await fetch(`${BASE_URL}/question-bank`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                examId: exam.id,
                question_text: q.q,
                type: 'MCQ',
                options: q.options,
                correct: q.correct,
                points: 4
            })
        });

        if (qRes.ok) {
            addedCount++;
            process.stdout.write(`\r   Added: ${addedCount}/25`);
        }
    }

    console.log(`\n✅ Added ${addedCount} questions\n`);

    // 5. Summary
    console.log("=== Demo Exam Created ===");
    console.log(`Exam ID: ${exam.id}`);
    console.log(`Exam Title: ${exam.title}`);
    console.log(`Course ID: ${courseId}`);
    console.log(`Questions: ${addedCount}`);
    console.log(`\nCevap Anahtarı (OMR için):`);
    console.log(DEMO_QUESTIONS.map((q, i) => `${i + 1}:${q.correct}`).join(" "));
    console.log(`\nKullanım:`);
    console.log(`POST /api/omrNEW/grade`);
    console.log(`  - file: optik tarama dosyası`);
    console.log(`  - examId: ${exam.id}`);
}

main().catch(err => {
    console.error("Fatal error:", err);
    process.exit(1);
});
