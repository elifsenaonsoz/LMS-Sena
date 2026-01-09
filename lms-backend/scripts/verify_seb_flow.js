#!/usr/bin/env node

/**
 * SEB Flow Verification
 */

const BASE_URL = process.env.API_URL || 'http://localhost:3000';

async function main() {
    console.log('=== SEB Flow Verification ===\n');

    // 1. Login as instructor
    console.log('1. Logging in as instructor...');
    let loginRes = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'hoca@demo.local', password: '123456' })
    });
    if (!loginRes.ok) {
        console.error('❌ Instructor login failed');
        process.exit(1);
    }
    const instructor = await loginRes.json();
    console.log(`✅ Logged in as instructor: ${instructor.user.name}\n`);
    const iHeaders = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${instructor.token}` };

    // 2. Create course and SEB-required exam
    console.log('2. Creating SEB-required exam...');
    let courseId;
    const coursesRes = await fetch(`${BASE_URL}/courses`, { headers: iHeaders });
    const courses = await coursesRes.json();
    const myCourse = courses.find(c => c.instructorId === instructor.user.id);

    if (myCourse) {
        courseId = myCourse.id;
    } else {
        const newCourseRes = await fetch(`${BASE_URL}/courses`, {
            method: 'POST',
            headers: iHeaders,
            body: JSON.stringify({ title: `SEB Test Course ${Date.now()}`, description: 'Test', instructorId: instructor.user.id })
        });
        if (newCourseRes.ok) {
            courseId = (await newCourseRes.json()).id;
        }
    }

    if (!courseId) {
        console.error('❌ No course available');
        process.exit(1);
    }

    const examRes = await fetch(`${BASE_URL}/exams`, {
        method: 'POST',
        headers: iHeaders,
        body: JSON.stringify({
            courseId,
            title: `SEB Exam ${Date.now()}`,
            duration: 30,
            seb_required: true,
            seb_password: 'sebtest123'
        })
    });

    if (!examRes.ok) {
        console.error('❌ Exam creation failed:', await examRes.text());
        process.exit(1);
    }
    const exam = await examRes.json();
    console.log(`✅ Created SEB exam ID: ${exam.id}, sebRequired: ${exam.seb_required}\n`);

    // 3. Add a question so exam is takeable
    console.log('3. Adding questions to exam...');
    const qRes = await fetch(`${BASE_URL}/question-bank`, {
        method: 'POST',
        headers: iHeaders,
        body: JSON.stringify({
            examId: exam.id,
            question_text: 'SEB Test Question',
            type: 'MCQ',
            options: ['A', 'B', 'C', 'D'],
            correct: 'A'
        })
    });
    if (qRes.ok) {
        console.log('✅ Question added\n');
    }

    // 4. Get SEB config
    console.log('4. Getting SEB config...');
    const configRes = await fetch(`${BASE_URL}/exams/${exam.id}/seb/config?format=json`, { headers: iHeaders });
    if (configRes.ok) {
        const config = await configRes.json();
        console.log(`✅ SEB config received:`);
        console.log(`   startUrl: ${config.startUrl}`);
        console.log(`   examId: ${config.examId}\n`);
    } else {
        console.log('❌ SEB config failed\n');
    }

    // 5. Login as student
    console.log('5. Logging in as student...');
    let studentLoginRes = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ogrenci@demo.local', password: '123456' })
    });
    if (!studentLoginRes.ok) {
        console.log('⚠️ Student login failed\n');
        process.exit(1);
    } else {
        const student = await studentLoginRes.json();
        console.log(`✅ Logged in as student: ${student.user.name}\n`);
        const sHeaders = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${student.token}` };

        // 6. Try to start exam WITHOUT SEB header (should fail)
        console.log('6. Testing start WITHOUT SEB header (should fail)...');
        const noSebRes = await fetch(`${BASE_URL}/exams/${exam.id}/attempts/start`, {
            method: 'POST',
            headers: sHeaders
        });
        if (noSebRes.status === 403) {
            const err = await noSebRes.json();
            if (err.error === 'SEB_REQUIRED') {
                console.log('✅ Correctly blocked: SEB_REQUIRED\n');
            } else {
                console.log(`⚠️ Blocked but with: ${err.error}\n`);
            }
        } else {
            console.log(`❌ Expected 403, got ${noSebRes.status}\n`);
        }

        // 7. Try to start exam WITH SEB header
        console.log('7. Testing start WITH SEB header...');
        const sebHeaders = {
            ...sHeaders,
            'User-Agent': 'Mozilla/5.0 (compatible; SafeExamBrowser)',
            'X-SafeExamBrowser': '1'
        };

        // First unlock with password
        const unlockRes = await fetch(`${BASE_URL}/exams/${exam.id}/unlock`, {
            method: 'POST',
            headers: sebHeaders,
            body: JSON.stringify({ password: 'sebtest123' })
        });
        if (unlockRes.ok) {
            console.log('   ✅ Exam unlocked with password');
        }

        const withSebRes = await fetch(`${BASE_URL}/exams/${exam.id}/attempts/start`, {
            method: 'POST',
            headers: sebHeaders
        });
        if (withSebRes.ok) {
            const attempt = await withSebRes.json();
            console.log(`✅ Started with SEB! AttemptId: ${attempt.attemptId}\n`);
        } else {
            const err = await withSebRes.json();
            console.log(`⚠️ Start with SEB status ${withSebRes.status}: ${err.error}\n`);
        }
    }

    // 8. Test password reset
    console.log('8. Testing SEB password reset...');
    const resetRes = await fetch(`${BASE_URL}/exams/${exam.id}/seb-password`, {
        method: 'PATCH',
        headers: iHeaders,
        body: JSON.stringify({ password: 'newsebpass456' })
    });
    if (resetRes.ok) {
        console.log('✅ SEB password reset successful\n');
    } else {
        console.log('❌ Password reset failed\n');
    }

    console.log('=== SEB Verification Complete ===');
}

main().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
