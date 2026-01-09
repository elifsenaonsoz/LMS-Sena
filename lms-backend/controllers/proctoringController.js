const prisma = require("../prisma/client");
const { minioClient, bucketName, ensureBucket } = require("../lib/minioClient");
const { authorizeInstructorForExam } = require("../middleware/authorize");

const sendError = (res, status, code, message, requestId) => {
  res.status(status).json({ code, requestId, message });
};

const parseAttemptId = (req, res) => {
  const requestId = req.requestId;
  const attemptId = Number(req.params.attemptId);
  if (!Number.isInteger(attemptId) || attemptId <= 0) {
    sendError(res, 400, "PROCTORING_INVALID_PAYLOAD", "Invalid attemptId.", requestId);
    return null;
  }
  return attemptId;
};

const getAttempt = async (attemptId) =>
  prisma.examSubmission.findUnique({
    where: { id: attemptId },
    select: { id: true, studentId: true, examId: true },
  });

const ensureStudentOwnership = async (req, res, attemptId) => {
  const requestId = req.requestId;
  const attempt = await getAttempt(attemptId);
  if (!attempt) {
    sendError(res, 404, "NOT_FOUND", "Attempt not found.", requestId);
    return null;
  }
  if (attempt.studentId !== req.user?.id) {
    sendError(res, 403, "FORBIDDEN", "Forbidden.", requestId);
    return null;
  }
  return attempt;
};

const ensureSession = async (attemptId) => {
  return prisma.proctoringSession.upsert({
    where: { submissionId: attemptId },
    update: {},
    create: {
      submissionId: attemptId,
      status: "ACTIVE",
    },
  });
};

const startProctoring = async (req, res) => {
  const requestId = req.requestId;
  const attemptId = parseAttemptId(req, res);
  if (!attemptId) return;

  const attempt = await ensureStudentOwnership(req, res, attemptId);
  if (!attempt) return;

  await ensureSession(attemptId);
  res.json({ attemptId, uploadIntervalSec: 10 });
};

const uploadSnapshot = async (req, res) => {
  const requestId = req.requestId;
  const attemptId = parseAttemptId(req, res);
  if (!attemptId) return;

  const attempt = await ensureStudentOwnership(req, res, attemptId);
  if (!attempt) return;

  const session = await ensureSession(attemptId);

  const imageBase64 = req.body?.imageBase64;
  if (!imageBase64 || typeof imageBase64 !== "string") {
    return sendError(res, 400, "PROCTORING_INVALID_PAYLOAD", "imageBase64 is required.", requestId);
  }

  const cleaned = imageBase64.includes(",") ? imageBase64.split(",").pop() : imageBase64;
  let buffer;
  try {
    buffer = Buffer.from(cleaned, "base64");
  } catch (err) {
    return sendError(res, 400, "PROCTORING_INVALID_PAYLOAD", "Invalid base64.", requestId);
  }

  const ts = Date.now();
  const key = `proctoring/${attemptId}/${ts}.jpg`;

  // 1. Upload to MinIO
  try {
    await ensureBucket();
    await new Promise((resolve, reject) => {
      minioClient.putObject(bucketName, key, buffer, buffer.length, { "Content-Type": "image/jpeg" }, (err, etag) => {
        if (err) return reject(err);
        return resolve(etag);
      });
    });
  } catch (err) {
    return sendError(res, 500, "PROCTORING_UPLOAD_FAILED", "Failed to upload snapshot.", requestId);
  }

  // 2. Log Event in DB
  const eventType = req.body.type || "SNAPSHOT";
  await prisma.proctoringEvent.create({
    data: {
      sessionId: session.id,
      type: eventType,
      severity: "INFO",
      snapshot: key,
      details: req.body.details || {},
    },
  });

  res.json({ ok: true, key, ts });
};

const logEvent = async (req, res) => {
  const requestId = req.requestId;
  const attemptId = parseAttemptId(req, res);
  if (!attemptId) return;

  const attempt = await ensureStudentOwnership(req, res, attemptId);
  if (!attempt) return;

  const session = await ensureSession(attemptId);

  const { type, severity, details } = req.body;
  if (!type) {
    return sendError(res, 400, "INVALID_PAYLOAD", "Type is required", requestId);
  }

  await prisma.proctoringEvent.create({
    data: {
      sessionId: session.id,
      type,
      severity: severity || "INFO",
      details: details || {},
    },
  });

  if (severity === "CRITICAL") {
    await prisma.proctoringSession.update({
      where: { id: session.id },
      data: { integrityScore: { decrement: 10 } }
    });
  }

  res.json({ ok: true });
};

const listSnapshots = async (req, res) => {
  const requestId = req.requestId;
  const attemptId = parseAttemptId(req, res);
  if (!attemptId) return;

  // Verify instructor access
  const attempt = await getAttempt(attemptId);
  if (!attempt) {
    return sendError(res, 404, "NOT_FOUND", "Attempt not found.", requestId);
  }
  const authz = await authorizeInstructorForExam(req, prisma, attempt.examId);
  if (!authz.ok) {
    return res.status(authz.status).json({
      code: authz.body?.code || "FORBIDDEN",
      requestId,
      message: authz.body?.error || "Forbidden.",
    });
  }

  // Return events from DB instead of raw MinIO list for richer data
  const session = await prisma.proctoringSession.findUnique({
    where: { submissionId: attemptId },
    include: { events: { orderBy: { timestamp: "desc" } } }
  });

  if (!session) {
    return res.json({ attemptId, items: [] });
  }

  res.json({ attemptId, items: session.events, integrityScore: session.integrityScore });
};

const getSnapshotImage = async (req, res) => {
  const requestId = req.requestId;
  const key = req.query.key;

  if (!key || typeof key !== "string") {
    return sendError(res, 400, "INVALID_REQUEST", "Key is required", requestId);
  }

  // Key format: proctoring/:attemptId/:ts.jpg
  const parts = key.split("/");
  if (parts.length < 3 || parts[0] !== "proctoring") {
    return sendError(res, 400, "INVALID_KEY", "Invalid key format", requestId);
  }

  const attemptId = Number(parts[1]);
  if (!attemptId) {
    return sendError(res, 400, "INVALID_KEY", "Invalid attempt ID in key", requestId);
  }

  // Verify access (Instructor or Admin)
  const attempt = await getAttempt(attemptId);
  if (!attempt) {
    return sendError(res, 404, "NOT_FOUND", "Attempt not found.", requestId);
  }

  const authz = await authorizeInstructorForExam(req, prisma, attempt.examId);
  if (!authz.ok) {
    return res.status(authz.status).json({
      code: authz.body?.code || "FORBIDDEN",
      requestId,
      message: authz.body?.error || "Forbidden.",
    });
  }

  // Stream from MinIO
  try {
    await ensureBucket();
    const stream = await minioClient.getObject(bucketName, key);
    res.setHeader("Content-Type", "image/jpeg");
    stream.pipe(res);
  } catch (err) {
    console.error("MinIO Error:", err);
    if (err.code === "NoSuchKey") {
      return sendError(res, 404, "NOT_FOUND", "Image not found", requestId);
    }
    return sendError(res, 500, "INTERNAL_ERROR", "Failed to retrieve image", requestId);
  }
};

module.exports = { startProctoring, uploadSnapshot, logEvent, listSnapshots, getSnapshotImage };
