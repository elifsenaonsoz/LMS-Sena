const multer = require("multer");
const path = require("path");
const os = require("os");
const fs = require("fs");
const fsp = fs.promises;
const prisma = require("../../prisma/client");
const { authorizeInstructorForExam } = require("../../middleware/authorize");
const { processAndGrade } = require("./omrEngine");

function parsePositiveInt(val) {
  if (val === undefined || val === null || val === "") return undefined;
  const n = Number(val);
  if (!Number.isFinite(n)) return undefined;
  const int = Math.trunc(n);
  return int > 0 ? int : undefined;
}

const uploadDir = path.join(os.tmpdir(), "omrnew-uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `omrnew_${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".png", ".jpg", ".jpeg", ".tiff", ".bmp"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error("Invalid file type. Allowed: PDF, PNG, JPG, TIFF, BMP"));
  },
}).single("file");

async function cleanupFile(filePath) {
  if (!filePath) return;
  try {
    await fsp.unlink(filePath);
  } catch {
    // Best-effort cleanup
  }
}

const processOMR = (req, res) => {
  upload(req, res, async (err) => {
    if (err) {
      return res.status(400).json({
        error: err.message || "Upload failed",
        code: "UPLOAD_FAILED",
        requestId: req.requestId,
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: "No file uploaded",
        code: "NO_FILE",
        requestId: req.requestId,
      });
    }

    const filePath = req.file.path;
    const fileSize = req.file.size;
    console.log(`[OMRNEW] Processing file: ${filePath}, size: ${fileSize} bytes, originalName: ${req.file.originalname}`);

    try {
      const sheetType = req.body?.sheetType || undefined;
      const templateOverrides = {
        numQuestions: parsePositiveInt(req.body?.numQuestions),
        numOptions: parsePositiveInt(req.body?.numOptions),
      };
      const result = await processAndGrade({ filePath, sheetType, templateOverrides });
      if (!result.ok) {
        return res.status(400).json({
          ok: false,
          error: result.error,
          code: result.code || "OMR_FAILED",
          requestId: req.requestId,
        });
      }
      return res.json({
        ok: true,
        engine: result.engine,
        overlayImage: result.overlayImage,
        summary: result.summary,
        perQuestion: result.perQuestion,
      });
    } catch (error) {
      console.error("[OMRNEW] process failed:", error);
      return res.status(500).json({
        error: "OMR processing failed",
        code: "PROCESS_FAILED",
        requestId: req.requestId,
      });
    } finally {
      await cleanupFile(filePath);
    }
  });
};

const gradeOMR = (req, res) => {
  upload(req, res, async (err) => {
    if (err) {
      return res.status(400).json({
        error: err.message || "Upload failed",
        code: "UPLOAD_FAILED",
        requestId: req.requestId,
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: "No file uploaded",
        code: "NO_FILE",
        requestId: req.requestId,
      });
    }

    const examId = Number(req.body?.examId);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({
        error: "examId is required and must be a positive integer",
        code: "MISSING_EXAM_ID",
        requestId: req.requestId,
      });
    }

    const filePath = req.file.path;
    try {
      const authz = await authorizeInstructorForExam(req, prisma, examId);
      if (!authz.ok) {
        return res.status(authz.status).json({ ...authz.body, requestId: req.requestId });
      }

      const sheetType = req.body?.sheetType || undefined;
      const templateOverrides = {
        numQuestions: parsePositiveInt(req.body?.numQuestions),
        numOptions: parsePositiveInt(req.body?.numOptions),
      };
      const result = await processAndGrade({ filePath, examId, sheetType, templateOverrides });
      if (!result.ok) {
        return res.status(400).json({
          ok: false,
          error: result.error,
          code: result.code || "OMR_FAILED",
          requestId: req.requestId,
        });
      }

      return res.json({
        ok: true,
        engine: result.engine,
        overlayImage: result.overlayImage,
        summary: result.summary,
        perQuestion: result.perQuestion,
      });
    } catch (error) {
      console.error("[OMRNEW] grade failed:", error);
      return res.status(500).json({
        error: "OMR grading failed",
        code: "GRADE_FAILED",
        requestId: req.requestId,
      });
    } finally {
      await cleanupFile(filePath);
    }
  });
};

module.exports = {
  processOMR,
  gradeOMR,
};
