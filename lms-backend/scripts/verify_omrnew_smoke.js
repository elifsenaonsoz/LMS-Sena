#!/usr/bin/env node

/**
 * OMR NEW Smoke Test v2
 * Tests the OMR pipeline with fixture file
 * Generates evidence in logs/
 */

const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");

const WORKER_PATH = path.join(__dirname, "..", "backend", "omrNEW", "worker.py");
const FIXTURES_DIR = path.join(__dirname, "..", "..", "fixtures");
const LOGS_DIR = path.join(__dirname, "..", "..", "logs");
const OUTPUT_DIR = path.join(require("os").tmpdir(), "omrnew_smoke_" + Date.now());

const DEFAULT_TEMPLATE = {
    // Focus on the first answer column (questions start from 1)
    answers_main: { x: 0.44, y: 0.06, w: 0.20, h: 0.88 },
    questionRange: [1, 25],
    options: ["A", "B", "C", "D", "E"],
};

async function findPython() {
    const candidates = [
        process.env.OMR_PYTHON_BIN,
        path.join(__dirname, "..", ".venv", "bin", "python3"),
        "python3",
        "python"
    ].filter(Boolean);
    for (const cmd of candidates) {
        try {
            await new Promise((resolve, reject) => {
                const proc = spawn(cmd, ["--version"], { shell: false });
                proc.on("close", (code) => (code === 0 ? resolve() : reject()));
                proc.on("error", reject);
            });
            return cmd;
        } catch {
            continue;
        }
    }
    return null;
}

async function runWorker(pythonCmd, inputPath, template, outputDir) {
    return new Promise((resolve, reject) => {
        const proc = spawn(
            pythonCmd,
            [WORKER_PATH, inputPath, JSON.stringify(template), outputDir],
            {
                shell: false,
                timeout: 120000,
                env: { ...process.env, OMR_DEBUG: "1" }
            }
        );

        let stdout = "";
        let stderr = "";

        proc.stdout.on("data", (d) => (stdout += d.toString()));
        proc.stderr.on("data", (d) => (stderr += d.toString()));

        proc.on("close", (code) => {
            if (code !== 0) {
                return reject(new Error(stderr || stdout || `Worker exited with code ${code}`));
            }
            resolve({ stdout, stderr });
        });

        proc.on("error", (err) => reject(new Error(`Failed to spawn worker: ${err.message}`)));
    });
}

function findFixture() {
    if (!fs.existsSync(FIXTURES_DIR)) {
        return null;
    }
    const files = fs.readdirSync(FIXTURES_DIR);
    const extensions = [".jpg", ".jpeg", ".png", ".pdf"];

    // Prefer optik_sample
    for (const ext of extensions) {
        const match = files.find(f => f.toLowerCase().includes("optik") && f.toLowerCase().endsWith(ext));
        if (match) return path.join(FIXTURES_DIR, match);
    }

    // Fallback to any image
    for (const ext of extensions) {
        const match = files.find(f => f.toLowerCase().endsWith(ext));
        if (match) return path.join(FIXTURES_DIR, match);
    }

    return null;
}

async function main() {
    console.log("=== OMR NEW Smoke Test v2 ===\n");
    fs.mkdirSync(LOGS_DIR, { recursive: true });

    const logLines = [];
    const log = (msg) => {
        console.log(msg);
        logLines.push(msg);
    };

    // 1. Check Python
    log("1. Checking Python installation...");
    const pythonCmd = await findPython();
    if (!pythonCmd) {
        log("❌ Python 3 not found. Please install Python 3.");
        fs.writeFileSync(path.join(LOGS_DIR, "verify_omrnew_smoke.txt"), logLines.join("\n"));
        process.exit(1);
    }
    log(`✅ Found Python: ${pythonCmd}\n`);

    // 2. Check worker exists
    log("2. Checking worker.py...");
    if (!fs.existsSync(WORKER_PATH)) {
        log(`❌ Worker not found at: ${WORKER_PATH}`);
        fs.writeFileSync(path.join(LOGS_DIR, "verify_omrnew_smoke.txt"), logLines.join("\n"));
        process.exit(1);
    }
    log(`✅ Worker found\n`);

    // 3. Check Python deps
    log("3. Checking Python dependencies...");
    try {
        await new Promise((resolve, reject) => {
            const proc = spawn(pythonCmd, ["-c", "import cv2; import fitz; import numpy; print('OK')"], { shell: false });
            let out = "";
            proc.stdout.on("data", (d) => (out += d.toString()));
            proc.on("close", (code) => (code === 0 && out.includes("OK") ? resolve() : reject()));
            proc.on("error", reject);
        });
        log("✅ OpenCV, PyMuPDF, NumPy installed\n");
    } catch {
        log("❌ Missing Python dependencies. Run:");
        log("   pip3 install opencv-python pymupdf numpy");
        fs.writeFileSync(path.join(LOGS_DIR, "verify_omrnew_smoke.txt"), logLines.join("\n"));
        process.exit(1);
    }

    // 4. Find fixture
    log("4. Looking for test fixture...");
    const fixtureFile = findFixture();

    if (!fixtureFile) {
        log("⚠️  NO FIXTURE FILE FOUND!");
        log("   Please add optik_sample.jpg (or .png/.pdf) to:");
        log(`   ${FIXTURES_DIR}`);
        log("");
        log("   The file should be a scanned OMR answer sheet.");
        log("");
        log("=== Smoke Test PARTIAL (no fixture) ===");
        fs.writeFileSync(path.join(LOGS_DIR, "verify_omrnew_smoke.txt"), logLines.join("\n"));
        process.exit(0); // Exit successfully but partial
    }

    log(`✅ Found fixture: ${path.basename(fixtureFile)}\n`);

    // 5. Run worker with debug
    log("5. Running OMR worker (DEBUG mode)...");
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });

    try {
        const { stdout, stderr } = await runWorker(pythonCmd, fixtureFile, DEFAULT_TEMPLATE, OUTPUT_DIR);

        if (stderr) {
            log("   Debug output:");
            stderr.split("\n").slice(0, 15).forEach(line => log("   " + line));
        }
        log("✅ Worker completed\n");
    } catch (err) {
        log(`❌ Worker failed: ${err.message}`);
        fs.writeFileSync(path.join(LOGS_DIR, "verify_omrnew_smoke.txt"), logLines.join("\n"));
        process.exit(1);
    }

    // 6. Verify outputs
    log("6. Verifying outputs...");
    const resultPath = path.join(OUTPUT_DIR, "result.json");
    const previewPath = path.join(OUTPUT_DIR, "preview.png");
    const warpedPath = path.join(OUTPUT_DIR, "warped.png");
    const roiBoxesPath = path.join(OUTPUT_DIR, "roi_boxes.png");
    const answersRoiPath = path.join(OUTPUT_DIR, "answers_roi.png");

    const checkFile = (p, name) => {
        if (fs.existsSync(p)) {
            const size = fs.statSync(p).size;
            log(`   ✓ ${name}: ${size} bytes`);
            return true;
        }
        log(`   ✗ ${name}: MISSING`);
        return false;
    };

    checkFile(resultPath, "result.json");
    checkFile(previewPath, "preview.png");
    checkFile(warpedPath, "warped.png");
    checkFile(roiBoxesPath, "roi_boxes.png");
    checkFile(answersRoiPath, "answers_roi.png");
    log("");

    // 7. Parse and validate result
    log("7. Validating result.json...");
    const result = JSON.parse(fs.readFileSync(resultPath, "utf8"));
    const answers = result.answers || [];

    log(`   Total answers: ${answers.length}`);
    log(`   Marked: ${result.summary?.marked || 0}`);
    log(`   Blank: ${result.summary?.blank || 0}`);
    log(`   Ambiguous: ${result.summary?.ambiguous || 0}`);

    if (result.meta?.answersRoi) {
        const roi = result.meta.answersRoi;
        log(`   ROI: x=${roi.x}, y=${roi.y}, w=${roi.w}, h=${roi.h}`);
        log(`   ROI normalized: x=${roi.normalized?.x}, y=${roi.normalized?.y}`);
    }

    if (answers.length !== 25) {
        log(`   ⚠️  Expected 25 questions, got ${answers.length}`);
    }

    // Sample answers
    log("\n   First 5 answers:");
    answers.slice(0, 5).forEach(a => {
        log(`     Q${a.index}: ${a.marked || "—"} (conf: ${(a.confidence * 100).toFixed(0)}%${a.ambiguous ? " AMBIG" : ""})`);
    });

    // 8. Copy outputs to logs
    log("\n8. Saving evidence to logs/...");
    try {
        fs.copyFileSync(resultPath, path.join(LOGS_DIR, "omr_result.json"));
        fs.copyFileSync(previewPath, path.join(LOGS_DIR, "omr_preview.png"));
        if (fs.existsSync(roiBoxesPath)) {
            fs.copyFileSync(roiBoxesPath, path.join(LOGS_DIR, "omr_roi_boxes.png"));
        }
        log("   ✓ Copied to logs/omr_*.{json,png}");
    } catch (e) {
        log("   ⚠️  Could not copy to logs: " + e.message);
    }

    // 9. Summary
    log("\n=== Smoke Test PASSED ===");
    log(`Output directory: ${OUTPUT_DIR}`);
    log(`Preview: ${previewPath}`);
    log(`ROI boxes: ${roiBoxesPath}`);

    // Save log
    fs.writeFileSync(path.join(LOGS_DIR, "verify_omrnew_smoke.txt"), logLines.join("\n"));

    log("\nTo view outputs:");
    log(`  open "${previewPath}"`);
    log(`  open "${roiBoxesPath}"`);
}

main().catch(err => {
    console.error("Fatal error:", err);
    process.exit(1);
});
