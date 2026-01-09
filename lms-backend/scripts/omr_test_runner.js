const fs = require('fs');
const path = require('path');
const { runWorker } = require('../backend/omrNEW/runWorker');

const TEST_DIR = path.join(__dirname, '../test-assets/omr');
const GROUND_TRUTH_PATH = path.join(TEST_DIR, 'ground_truth.json');
const REPORT_PATH = path.join(__dirname, '../omr_accuracy_report.md');

const template = {
    numQuestions: 20,
    numOptions: 5
};

async function runTests() {
    console.log("Starting OMR Regression Suite...");

    if (!fs.existsSync(GROUND_TRUTH_PATH)) {
        console.error("Ground truth file not found!");
        process.exit(1);
    }

    const groundTruth = JSON.parse(fs.readFileSync(GROUND_TRUTH_PATH, 'utf8'));
    const files = fs.readdirSync(TEST_DIR).filter(f => f.match(/\.(png|jpg|jpeg)$/i));

    let totalQuestions = 0;
    let correctPredictions = 0;
    let errors = [];

    let reportLines = [
        "# OMR Accuracy Report",
        `Date: ${new Date().toISOString()}`,
        "",
        "| Image | Accuracy | Speed (ms) | Errors |",
        "|-------|----------|------------|--------|"
    ];

    for (const file of files) {
        if (!groundTruth[file]) {
            console.warn(`Skipping ${file} (no ground truth)`);
            continue;
        }

        console.log(`Processing ${file}...`);
        const filePath = path.join(TEST_DIR, file);
        const expected = groundTruth[file]; // Object { "1": "A", ... }

        try {
            const start = Date.now();
            const { resultJson } = await runWorker(filePath, template);
            const duration = Date.now() - start;

            // Analyze results
            let fileCorrect = 0;
            let fileTotal = 0;
            let fileErrors = [];

            // Verify each expectation
            for (const [qIdxStr, expectedAns] of Object.entries(expected)) {
                const qIdx = parseInt(qIdxStr);
                const actual = resultJson.answers.find(a => a.index === qIdx);

                fileTotal++;

                const actualMarked = actual ? actual.marked : null;

                if (actualMarked === expectedAns) {
                    fileCorrect++;
                    correctPredictions++;
                } else {
                    fileErrors.push(`Q${qIdx}: Exp ${expectedAns}, Got ${actualMarked}`);
                    errors.push({ file, qIdx, expected: expectedAns, actual: actualMarked });
                    console.error(`  [FAIL] ${file} Q${qIdx}: Expected ${expectedAns}, Got ${actualMarked}`);
                }

                totalQuestions++;
            }

            const accuracy = fileTotal > 0 ? ((fileCorrect / fileTotal) * 100).toFixed(1) : "N/A";
            const errorStr = fileErrors.length > 0 ? fileErrors.join(", ") : "✅";

            reportLines.push(`| ${file} | ${accuracy}% | ${duration} | ${errorStr} |`);

        } catch (e) {
            console.error(`  [ERROR] Processing ${file}:`, e.message);
            reportLines.push(`| ${file} | ERROR | - | ${e.message} |`);
        }
    }

    // Overall stats
    const totalAccuracy = totalQuestions > 0 ? ((correctPredictions / totalQuestions) * 100).toFixed(2) : "0.00";

    reportLines.push("");
    reportLines.push(`**Overall Accuracy: ${totalAccuracy}%** (${correctPredictions}/${totalQuestions})`);

    fs.writeFileSync(REPORT_PATH, reportLines.join("\n"));
    console.log(`\nTest Complete. Report saved to ${REPORT_PATH}`);
    console.log(`Overall Accuracy: ${totalAccuracy}%`);

    if (parseFloat(totalAccuracy) < 99.0) {
        console.error("FAILED: Accuracy below 99%");
        process.exit(1);
    }
}

runTests();
