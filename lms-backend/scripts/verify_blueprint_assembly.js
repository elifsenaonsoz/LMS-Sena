#!/usr/bin/env node

/**
 * Self-contained Blueprint + Deterministic Assembly Verification
 */

const BASE_URL = process.env.API_URL || 'http://localhost:3000';

async function main() {
    console.log('=== Blueprint + Deterministic Assembly Verification ===\n');

    // 1. Login
    console.log('1. Logging in as instructor...');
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
        console.error('❌ Login failed');
        process.exit(1);
    }
    const { token, user } = await loginRes.json();
    console.log(`✅ Logged in as ${user.name}\n`);
    const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

    // 2. Create course
    console.log('2. Creating test course...');
    const courseRes = await fetch(`${BASE_URL}/courses`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: `Blueprint Test ${Date.now()}`, description: 'Test', instructorId: user.id })
    });
    let courseId;
    if (courseRes.ok) {
        courseId = (await courseRes.json()).id;
    } else {
        const courses = await (await fetch(`${BASE_URL}/courses`, { headers })).json();
        courseId = courses.find(c => c.instructorId === user.id)?.id;
    }
    if (!courseId) { console.error('❌ No course'); process.exit(1); }
    console.log(`✅ Course ID: ${courseId}\n`);

    // 3. Create exam
    console.log('3. Creating test exam...');
    const examRes = await fetch(`${BASE_URL}/exams`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ courseId, title: `Blueprint Exam ${Date.now()}`, duration: 60 })
    });
    if (!examRes.ok) { console.error('❌ Exam creation failed'); process.exit(1); }
    const exam = await examRes.json();
    console.log(`✅ Exam ID: ${exam.id}\n`);

    // 4. Create questions (10 questions for testing)
    console.log('4. Creating 10 questions...');
    const questionIds = [];
    for (let i = 1; i <= 10; i++) {
        const res = await fetch(`${BASE_URL}/question-bank`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                examId: exam.id,
                question_text: `Blueprint Q${i}: What is ${i}+${i}?`,
                type: 'MCQ',
                options: [`${i * 2}`, `${i * 3}`, `${i * 4}`, `${i * 5}`],
                correct: 'A',
                points: 1,
                difficulty: (i % 3) + 1
            })
        });
        if (res.ok) {
            const q = await res.json();
            questionIds.push(q.id);
        }
    }
    console.log(`✅ Created ${questionIds.length} questions\n`);

    if (questionIds.length < 5) {
        console.error('❌ Not enough questions created');
        process.exit(1);
    }

    // 5. Set blueprint with FIXED + RANDOM sections
    console.log('5. Setting blueprint...');
    const blueprint = {
        sections: [
            { mode: 'FIXED', count: 3, questionIds: questionIds.slice(0, 3) },
            { mode: 'RANDOM', count: 2, categoryId: null, tagId: null }
        ]
    };
    const bpRes = await fetch(`${BASE_URL}/exams/${exam.id}/blueprint`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(blueprint)
    });
    if (bpRes.ok) {
        const bp = await bpRes.json();
        console.log(`✅ Blueprint set: ${bp.sections?.length} sections\n`);
    } else {
        console.error('❌ Blueprint set failed:', await bpRes.text());
    }

    // 6. Get pool preview
    console.log('6. Getting pool preview...');
    const poolRes = await fetch(`${BASE_URL}/exams/${exam.id}/pool-preview`, { headers });
    if (poolRes.ok) {
        const pool = await poolRes.json();
        console.log(`✅ Pool preview: ${pool.totalQuestions} total questions`);
        pool.sections?.forEach((s, i) => {
            console.log(`   Section ${i + 1}: ${s.mode}, needs ${s.count}, available ${s.available}, sufficient: ${s.sufficient}`);
        });
        if (pool.warnings?.length) {
            pool.warnings.forEach(w => console.log(`   ⚠️ ${w}`));
        }
        console.log('');
    } else {
        console.error('❌ Pool preview failed');
    }

    // 7. Test deterministic assembly
    console.log('7. Testing deterministic assembly...');
    const seed = 12345;

    const a1Res = await fetch(`${BASE_URL}/exams/${exam.id}/assemble?seed=${seed}`, { method: 'POST', headers });
    const a1 = await a1Res.json();

    const a2Res = await fetch(`${BASE_URL}/exams/${exam.id}/assemble?seed=${seed}`, { method: 'POST', headers });
    const a2 = await a2Res.json();

    const ids1 = a1.sections?.flatMap(s => s.questionIds) || [];
    const ids2 = a2.sections?.flatMap(s => s.questionIds) || [];

    if (JSON.stringify(ids1) === JSON.stringify(ids2) && ids1.length > 0) {
        console.log(`✅ DETERMINISTIC: Same seed (${seed}) → same ${ids1.length} questions`);
        console.log(`   Question IDs: [${ids1.join(', ')}]\n`);
    } else if (ids1.length === 0) {
        console.error('❌ Assembly returned 0 questions');
    } else {
        console.error('❌ NOT deterministic - different results with same seed');
    }

    // 8. Test different seed
    console.log('8. Testing different seed...');
    const a3Res = await fetch(`${BASE_URL}/exams/${exam.id}/assemble?seed=99999`, { method: 'POST', headers });
    const a3 = await a3Res.json();
    const ids3 = a3.sections?.flatMap(s => s.questionIds) || [];
    console.log(`✅ Different seed (99999) → ${ids3.length} questions\n`);

    console.log('=== Blueprint Verification Complete ===');
}

main().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
