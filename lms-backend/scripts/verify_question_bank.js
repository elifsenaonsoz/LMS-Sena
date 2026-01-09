#!/usr/bin/env node

/**
 * Self-contained verification for Question Bank
 * Creates own course/exam, tests all CRUD operations
 */

const BASE_URL = process.env.API_URL || 'http://localhost:3000';

async function main() {
    console.log('=== Question Bank Verification (Self-Contained) ===\n');

    // 1. Login as instructor
    console.log('1. Logging in as instructor...');
    let loginRes = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            email: 'instructor_demo@example.com',
            password: 'Instructor123!'
        })
    });

    if (!loginRes.ok) {
        // Try alternative credentials
        loginRes = await fetch(`${BASE_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: 'instructor@example.com',
                password: 'password123'
            })
        });
    }

    if (!loginRes.ok) {
        console.error('❌ Instructor login failed. Ensure demo data is seeded.');
        process.exit(1);
    }

    const { token, user } = await loginRes.json();
    console.log(`✅ Logged in as ${user.name} (ID: ${user.id})\n`);

    const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    };

    // 2. Create a test course (instructor becomes owner)
    console.log('2. Creating test course...');
    const courseRes = await fetch(`${BASE_URL}/courses`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            title: `QBank Test Course ${Date.now()}`,
            description: 'Auto-created for verification',
            instructorId: user.id
        })
    });

    let courseId;
    if (courseRes.ok) {
        const course = await courseRes.json();
        courseId = course.id;
        console.log(`✅ Created course ID: ${courseId}\n`);
    } else {
        // Use existing course
        console.log('⚠️ Could not create course, finding existing...');
        const listRes = await fetch(`${BASE_URL}/courses`, { headers });
        const courses = await listRes.json();
        const myCourse = courses.find(c => c.instructorId === user.id);
        if (myCourse) {
            courseId = myCourse.id;
            console.log(`✅ Using existing course ID: ${courseId}\n`);
        } else {
            console.error('❌ No accessible course found');
            process.exit(1);
        }
    }

    // 3. Create a test exam
    console.log('3. Creating test exam...');
    const examRes = await fetch(`${BASE_URL}/exams`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            courseId,
            title: `QBank Test Exam ${Date.now()}`,
            duration: 60
        })
    });

    if (!examRes.ok) {
        console.error('❌ Create exam failed:', await examRes.text());
        process.exit(1);
    }

    const exam = await examRes.json();
    console.log(`✅ Created exam ID: ${exam.id}\n`);

    // 4. Create questions in question bank
    console.log('4. Creating questions in bank...');
    const questionTypes = [
        { type: 'MCQ', question_text: 'MCQ Test Question', options: ['A', 'B', 'C', 'D'], correct: 'A' },
        { type: 'TRUE_FALSE', question_text: 'True/False Test', correct: true },
        { type: 'FILL_BLANK', question_text: 'Fill blank: The answer is ___', correct: 'test' }
    ];

    const createdIds = [];
    for (const q of questionTypes) {
        const res = await fetch(`${BASE_URL}/question-bank`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ ...q, examId: exam.id, points: 1 })
        });
        if (res.ok) {
            const created = await res.json();
            createdIds.push(created.id);
            console.log(`  ✅ Created ${q.type} question ID: ${created.id}`);
        } else {
            console.log(`  ❌ Failed to create ${q.type}:`, await res.text());
        }
    }
    console.log('');

    // 5. List questions
    console.log('5. Listing questions...');
    const listRes = await fetch(`${BASE_URL}/question-bank?page=1&pageSize=10`, { headers });
    if (listRes.ok) {
        const data = await listRes.json();
        console.log(`✅ Found ${data.total} questions (page ${data.page}/${data.totalPages})\n`);
    } else {
        console.log('❌ List failed:', await listRes.text());
    }

    // 6. Update a question
    if (createdIds.length > 0) {
        console.log('6. Updating first question...');
        const updateRes = await fetch(`${BASE_URL}/question-bank/${createdIds[0]}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ question_text: 'Updated MCQ Test Question', points: 2 })
        });
        if (updateRes.ok) {
            console.log('✅ Question updated\n');
        } else {
            console.log('❌ Update failed:', await updateRes.text(), '\n');
        }
    }

    // 7. Test import
    console.log('7. Testing import...');
    const importRes = await fetch(`${BASE_URL}/question-bank/import`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            examId: exam.id,
            questions: [
                { question_text: 'Imported Q1', type: 'MCQ', option_a: 'A', option_b: 'B', option_c: 'C', option_d: 'D', correct_answer: 'A' },
                { question_text: 'Imported Q2', type: 'TRUE_FALSE', tfCorrect: false }
            ]
        })
    });
    if (importRes.ok) {
        const importData = await importRes.json();
        console.log(`✅ Imported ${importData.imported}/${importData.total}\n`);
    } else {
        console.log('❌ Import failed:', await importRes.text(), '\n');
    }

    // 8. Test export
    console.log('8. Testing export...');
    const exportRes = await fetch(`${BASE_URL}/question-bank/export?examId=${exam.id}`, { headers });
    if (exportRes.ok) {
        const exportData = await exportRes.json();
        console.log(`✅ Exported ${exportData.count} questions\n`);
    } else {
        console.log('❌ Export failed:', await exportRes.text(), '\n');
    }

    // 9. Test add-to-exam (from bank to another exam or same)
    if (createdIds.length > 0) {
        console.log('9. Testing add questions from bank to exam...');
        const addRes = await fetch(`${BASE_URL}/exams/${exam.id}/questions/from-bank`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ questionIds: createdIds.slice(0, 1) })
        });
        if (addRes.ok) {
            const addData = await addRes.json();
            console.log(`✅ Added ${addData.added}, skipped ${addData.skipped}\n`);
        } else {
            console.log('❌ Add from bank failed:', await addRes.text(), '\n');
        }
    }

    // 10. Delete test question
    if (createdIds.length > 0) {
        console.log('10. Deleting last created question...');
        const delRes = await fetch(`${BASE_URL}/question-bank/${createdIds[createdIds.length - 1]}`, {
            method: 'DELETE',
            headers
        });
        if (delRes.ok) {
            console.log('✅ Question deleted\n');
        } else {
            console.log('❌ Delete failed:', await delRes.text(), '\n');
        }
    }

    console.log('=== Question Bank Verification Complete ===');
}

main().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
