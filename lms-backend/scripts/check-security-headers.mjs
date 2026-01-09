/**
 * Security Headers Checker
 * Verifies that critical security headers are present in HTTP responses
 * Part of MADDE 14 compliance automation
 */

import http from 'http';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000';
const REQUIRED_HEADERS = {
    'x-content-type-options': 'nosniff',
    'x-frame-options': ['DENY', 'SAMEORIGIN'], // Accept either
    'referrer-policy': true, // Just check existence
};

const RECOMMENDED_HEADERS = {
    'strict-transport-security': true, // Only in production
    'content-security-policy': true,
    'permissions-policy': true,
};

async function checkHeaders() {
    return new Promise((resolve, reject) => {
        const url = new URL(BACKEND_URL);
        const options = {
            hostname: url.hostname,
            port: url.port || 3000,
            path: '/health',
            method: 'GET',
        };

        const req = http.request(options, (res) => {
            const headers = res.headers;
            let failed = false;
            let warnings = 0;

            console.log('\\n🔒 Security Headers Check\\n');
            console.log(`Testing: ${BACKEND_URL}/health\\n`);

            // Check required headers
            Object.entries(REQUIRED_HEADERS).forEach(([header, expected]) => {
                const value = headers[header];

                if (!value) {
                    console.log(`❌ FAIL: ${header} - Missing`);
                    failed = true;
                } else if (Array.isArray(expected)) {
                    if (expected.some(v => value.includes(v))) {
                        console.log(`✅ PASS: ${header} = ${value}`);
                    } else {
                        console.log(`❌ FAIL: ${header} = ${value} (expected one of: ${expected.join(', ')})`);
                        failed = true;
                    }
                } else if (expected === true) {
                    console.log(`✅ PASS: ${header} = ${value}`);
                } else if (value.includes(expected)) {
                    console.log(`✅ PASS: ${header} = ${value}`);
                } else {
                    console.log(`❌ FAIL: ${header} = ${value} (expected: ${expected})`);
                    failed = true;
                }
            });

            // Check recommended headers
            console.log('\\n📋 Recommended Headers (warnings only):\\n');
            Object.entries(RECOMMENDED_HEADERS).forEach(([header, _]) => {
                const value = headers[header];
                if (!value) {
                    console.log(`⚠️  WARN: ${header} - Missing (recommended for production)`);
                    warnings++;
                } else {
                    console.log(`✅ INFO: ${header} = ${value}`);
                }
            });

            console.log('\\n' + '='.repeat(60));
            if (failed) {
                console.log('❌ Security headers check FAILED');
                console.log('   Required headers are missing or misconfigured.');
                resolve({ success: false, warnings });
            } else {
                console.log(`✅ Security headers check PASSED${warnings > 0 ? ` (${warnings} warnings)` : ''}`);
                resolve({ success: true, warnings });
            }
            console.log('='.repeat(60) + '\\n');
        });

        req.on('error', (err) => {
            console.error(`❌ ERROR: Could not connect to ${BACKEND_URL}`);
            console.error(`   ${err.message}`);
            console.error('   Make sure the backend is running on port 3000');
            reject(err);
        });

        req.end();
    });
}

// Run check
checkHeaders()
    .then(({ success }) => {
        process.exit(success ? 0 : 1);
    })
    .catch(() => {
        process.exit(1);
    });
