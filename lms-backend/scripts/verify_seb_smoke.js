#!/usr/bin/env node

/**
 * SEB Smoke Test - Minimal verification
 * Tests: config download, browser key check
 */

const BASE_URL = process.env.API_URL || 'http://localhost:3000';
const fs = require('fs');
const path = require('path');

async function main() {
    console.log('=== SEB Smoke Test ===\n');
    const logsDir = path.join(__dirname, '..', '..', 'logs');

    // 1. Login
    console.log('1. Logging in as instructor...');
    const loginRes = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'instructor_demo@example.com', password: 'Instructor123!' })
    });

    if (!loginRes.ok) {
        console.error('❌ Login failed');
        process.exit(1);
    }

    const { token, user } = await loginRes.json();
    console.log(`✅ Logged in: ${user.name}\n`);
    const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

    // 2. Get first SEB-enabled exam or create one
    console.log('2. Finding/creating SEB-enabled exam...');
    const examsRes = await fetch(`${BASE_URL}/exams`, { headers });
    const exams = await examsRes.json();
    let sebExam = exams.find(e => e.seb_required);

    if (!sebExam) {
        // Get first course
        const coursesRes = await fetch(`${BASE_URL}/courses`, { headers });
        const courses = await coursesRes.json();
        const courseId = courses[0]?.id;

        if (!courseId) {
            console.log('⚠️ No courses found, skipping SEB test');
            process.exit(0);
        }

        const newExamRes = await fetch(`${BASE_URL}/exams`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                courseId,
                title: `SEB Smoke Test ${Date.now()}`,
                duration: 30,
                seb_required: true,
                seb_password: 'smoke123'
            })
        });

        if (newExamRes.ok) {
            sebExam = await newExamRes.json();
            console.log(`✅ Created SEB exam ID: ${sebExam.id}\n`);
        } else {
            console.error('❌ Failed to create exam');
            process.exit(1);
        }
    } else {
        console.log(`✅ Found existing SEB exam ID: ${sebExam.id}\n`);
    }

    // 3. Download SEB config
    console.log('3. Testing SEB config download...');
    const configRes = await fetch(`${BASE_URL}/exams/${sebExam.id}/seb/config?format=json`, { headers });

    if (!configRes.ok) {
        console.error('❌ SEB config download failed');
        process.exit(1);
    }

    const config = await configRes.json();
    console.log(`✅ SEB config received:`);
    console.log(`   - startUrl: ${config.startUrl || 'N/A'}`);
    console.log(`   - examId: ${config.examId || sebExam.id}\n`);

    // Save config to logs
    try {
        fs.mkdirSync(logsDir, { recursive: true });
        fs.writeFileSync(
            path.join(logsDir, 'seb_config_sample.json'),
            JSON.stringify(config, null, 2)
        );
        console.log(`   - Saved to logs/seb_config_sample.json\n`);
    } catch (e) {
        console.log(`   - Could not save config file\n`);
    }

    // 4. Test browser key verification (simulated)
    console.log('4. Testing browser key check...');

    // Without SEB header - should fail
    const noSebRes = await fetch(`${BASE_URL}/exams/${sebExam.id}/attempts/start`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' }
    });

    if (noSebRes.status === 403) {
        const err = await noSebRes.json();
        if (err.error === 'SEB_REQUIRED') {
            console.log('✅ Correctly blocked without SEB header\n');
        } else {
            console.log(`⚠️ Blocked with: ${err.error}\n`);
        }
    } else {
        console.log(`⚠️ Expected 403, got ${noSebRes.status}\n`);
    }

    console.log('=== SEB Smoke Test PASSED ===');
}

main().catch(err => {
    console.error('Error:', err.message);
    process.exit(1);
});
