// Native fetch used

const BASE_URL = 'http://localhost:3000';
const ADMIN_EMAIL = 'admin_demo@example.com';
const ADMIN_PASS = 'Admin123!';

const KEEP_TITLES = [
    'YZM212 Makine Öğrenmesi',
    'YZM214 Optimizasyona Giriş',
    'YZM216 Veri Tabanı Yönetim Sistemleri'
];

async function main() {
    // 1. Login
    console.log('Logging in as Admin...');
    const loginRes = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASS })
    });

    if (!loginRes.ok) {
        console.error('Login failed');
        return;
    }

    const { token } = await loginRes.json();

    // 2. Get Courses
    console.log('Fetching courses...');
    const coursesRes = await fetch(`${BASE_URL}/courses`, {
        headers: { 'Authorization': `Bearer ${token}` }
    });

    const courses = await coursesRes.json();
    console.log(`Found ${courses.length} courses.`);

    // 3. Delete old/duplicate courses
    // Strategy: Keep the LATEST course for each title in KEEP_TITLES.
    // Delete everything else.

    const toDelete = [];
    const kept = new Set();

    // Sort by ID desc so we see newest first
    courses.sort((a, b) => b.id - a.id);

    for (const c of courses) {
        if (KEEP_TITLES.includes(c.title)) {
            if (!kept.has(c.title)) {
                kept.add(c.title);
                console.log(`Keeping LATEST: ${c.title} (ID: ${c.id})`);
            } else {
                toDelete.push(c);
            }
        } else {
            toDelete.push(c);
        }
    }

    console.log(`Deleting ${toDelete.length} old/duplicate courses...`);

    for (const c of toDelete) {
        console.log(`Deleting: ${c.title} (ID: ${c.id})`);
        const delRes = await fetch(`${BASE_URL}/courses/${c.id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (delRes.ok) process.stdout.write('✓ ');
        else process.stdout.write('✗ ');
    }
    console.log('\nDone.');
}

main();
