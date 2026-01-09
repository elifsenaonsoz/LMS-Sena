const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const fsp = fs.promises;
const os = require("os");

const DEBUG = process.env.OMR_DEBUG === "1";
const TIMEOUT_MS = 120000;
const WORKER_PATH = path.join(__dirname, "worker.py");
const VENV_PYTHON = path.join(__dirname, "..", "..", "..", ".venv", "bin", "python3");

async function findPython() {
  const candidates = [process.env.OMR_PYTHON_BIN, VENV_PYTHON, "python3", "python"].filter(Boolean);
  for (const cmd of candidates) {
    try {
      await new Promise((resolve, reject) => {
        const proc = spawn(cmd, ["--version"], { shell: false });
        proc.on("close", (code) => (code === 0 ? resolve() : reject()));
        proc.on("error", reject);
      });
      await new Promise((resolve, reject) => {
        const proc = spawn(cmd, ["-c", "import cv2, numpy, fitz; print('OK')"], { shell: false });
        let out = "";
        proc.stdout.on("data", (d) => (out += d.toString()));
        proc.on("close", (code) => (code === 0 && out.includes("OK") ? resolve() : reject()));
        proc.on("error", reject);
      });
      return cmd;
    } catch {
      continue;
    }
  }
  return null;
}

async function fileToBase64(filePath) {
  const buffer = await fsp.readFile(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === ".png" ? "image/png" : "application/octet-stream";
  return `data:${mime};base64,${buffer.toString("base64")}`;
}

async function executeWorker(pythonCmd, inputPath, template) {
  const outputDir = template?.outputDir || null;
  return new Promise((resolve, reject) => {
    const proc = spawn(
      pythonCmd,
      outputDir ? [WORKER_PATH, inputPath, JSON.stringify(template), outputDir] : [WORKER_PATH, inputPath, JSON.stringify(template)],
      {
        shell: false,
        timeout: TIMEOUT_MS,
        env: { ...process.env, OMR_DEBUG: DEBUG ? "1" : "0" },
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

async function runWorker(inputPath, template) {
  const pythonCmd = await findPython();
  if (!pythonCmd) {
    throw new Error("Python 3 not found. Please install Python 3.");
  }

  await fsp.access(WORKER_PATH);

  try {
    if (DEBUG) {
      console.log(`[OMRNEW] Using Python: ${pythonCmd}`);
      console.log(`[OMRNEW] Input: ${inputPath}`);
    }

    const { stdout } = await executeWorker(pythonCmd, inputPath, template);

    // Parse the last line as JSON in case there is debug output before it
    const lines = stdout.trim().split("\n");
    let lastLine = lines[lines.length - 1];

    // Look for the last line that looks like JSON
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].trim().startsWith('{')) {
        lastLine = lines[i];
        break;
      }
    }

    let resultJson;
    try {
      resultJson = JSON.parse(lastLine);
    } catch (e) {
      throw new Error(`Invalid JSON from worker: ${stdout}`);
    }

    if (resultJson.error) {
      throw new Error(resultJson.error);
    }

    // resultJson contains { answers: [], overlayImage: "data:..." }
    // We map it to what the controller expects
    return {
      resultJson: {
        answers: resultJson.answers,
        summary: resultJson.summary || {}, // Backend controller may override/compute for grading
        message: "OMR processed successfully"
      },
      previewBase64: resultJson.overlayImage, // Logic expects this separate key
      debug: resultJson.debug
    };

  } catch (error) {
    console.error("OMR Worker Error:", error);
    throw error;
  }
}

module.exports = { runWorker, findPython };
