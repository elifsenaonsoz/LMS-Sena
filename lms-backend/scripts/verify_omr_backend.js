const { runWorker } = require("../backend/omrNEW/runWorker");
const path = require("path");

const TEST_IMAGE = process.argv[2];

if (!TEST_IMAGE) {
    console.error("Usage: node scripts/verify_omr_backend.js <image_path>");
    process.exit(1);
}

const template = {
    numQuestions: 20,
    numOptions: 5
};

async function test() {
    console.log(`Processing ${TEST_IMAGE}...`);
    try {
        const start = Date.now();
        const result = await runWorker(TEST_IMAGE, template);
        const duration = Date.now() - start;

        console.log("SUCCESS!");
        console.log(`Duration: ${duration}ms`);
        console.log("Answers:", JSON.stringify(result.resultJson.answers, null, 2));
        console.log("Summary:", result.resultJson.summary);
        console.log("Overlay Base64 Length:", result.previewBase64.length);

    } catch (e) {
        console.error("FAILED:", e);
        process.exit(1);
    }
}

test();
