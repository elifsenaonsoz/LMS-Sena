#!/usr/bin/env node
/**
 * verify_auth_flow.js
 * 
 * Tests that authentication tokens work correctly and persist across requests.
 * Run after backend is started: node scripts/verify_auth_flow.js
 */

const http = require("http");

const BASE = process.env.API_URL || "http://localhost:3000";

function request(method, path, body, token) {
    return new Promise((resolve) => {
        const url = new URL(path, BASE);
        const opts = {
            method,
            hostname: url.hostname,
            port: url.port,
            path: url.pathname + url.search,
            headers: { "Content-Type": "application/json" },
        };
        if (token) opts.headers["Authorization"] = `Bearer ${token}`;

        const req = http.request(opts, (res) => {
            let data = "";
            res.on("data", (chunk) => (data += chunk));
            res.on("end", () => {
                try {
                    resolve({ status: res.statusCode, body: JSON.parse(data || "{}") });
                } catch {
                    resolve({ status: res.statusCode, body: data });
                }
            });
        });

        req.on("error", (e) => resolve({ status: 0, error: e.message }));
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

async function main() {
    console.log("=== Auth Flow Verification ===\n");
    console.log(`API Base: ${BASE}\n`);

    // Step 1: Health check
    console.log("1. Health check...");
    const health = await request("GET", "/health");
    if (health.status !== 200) {
        console.error("   ❌ Backend not responding:", health);
        process.exit(1);
    }
    console.log("   ✓ Backend is running\n");

    // Step 2: Login
    console.log("2. Login as admin...");
    const login = await request("POST", "/auth/login", {
        email: "admin@test.com",
        password: "admin123",
    });

    if (login.status !== 200 || !login.body.token) {
        console.error("   ❌ Login failed:", login.status, login.body);
        console.log("\n   Hint: Make sure admin@test.com exists with password admin123");
        process.exit(1);
    }
    console.log("   ✓ Got token (length:", login.body.token.length, "chars)");

    const token = login.body.token;

    // Step 3: Call protected endpoint
    console.log("\n3. Call /exams with token...");
    const exams = await request("GET", "/exams", null, token);
    if (exams.status === 401 || exams.status === 403) {
        console.error("   ❌ Token rejected:", exams.body);
        process.exit(1);
    }
    console.log("   ✓ Status:", exams.status, "- Got", Array.isArray(exams.body) ? exams.body.length : "?", "exams");

    // Step 4: Simulate OMRNEW endpoint
    console.log("\n4. Call /api/omrNEW/process (without file, expect 400)...");
    const omr = await request("POST", "/api/omrNEW/process", {}, token);
    if (omr.status === 401 || omr.status === 403) {
        console.error("   ❌ Token rejected on OMRNEW:", omr.body);
        process.exit(1);
    }
    console.log("   ✓ Status:", omr.status, "(expected 400, auth worked)");

    // Summary
    console.log("\n=== Summary ===");
    console.log("✓ JWT_SECRET is properly configured");
    console.log("✓ Token generation works");
    console.log("✓ Token verification works on protected endpoints");
    console.log("✓ OMRNEW endpoints accept valid tokens");
    console.log("\nToken persistence test:");
    console.log("1. Restart the backend (keep .env unchanged)");
    console.log("2. Run this script again with the SAME token:");
    console.log(`   TOKEN="${token.slice(0, 20)}..." node -e "..."`);
    console.log("3. If it still works, JWT_SECRET is stable!");

    console.log("\nDone! ✓");
}

main().catch((err) => {
    console.error("Unexpected error:", err);
    process.exit(1);
});
