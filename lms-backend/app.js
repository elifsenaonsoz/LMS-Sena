require("dotenv").config();

// FAIL FAST: JWT_SECRET is required for authentication
if (!process.env.JWT_SECRET) {
  console.error("❌ FATAL: JWT_SECRET env variable is not set!");
  console.error("   Add JWT_SECRET to your .env file and restart.");
  process.exit(1);
}
if (process.env.NODE_ENV !== "production") {
  console.log("✓ JWT_SECRET loaded (expires in:", process.env.JWT_EXPIRES_IN || "7d", ")");
}

const helmet = require("helmet");
const path = require("path");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");

// Load Environment Variables (Main + OAuth)
require("dotenv").config();
require("dotenv").config({ path: path.join(__dirname, "oauth.env") });

const passport = require("./config/passport");
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({
  origin: ["http://localhost:5173", "http://localhost:5174"],
  credentials: true
}));

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"], // Allow inline styles for React
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", "data:"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true,
  },
  referrerPolicy: { policy: 'no-referrer' },
  permissionsPolicy: {
    camera: [],
    microphone: [],
    geolocation: [],
  },
}));

app.use((req, res, next) => {
  const requestId = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString("hex");
  req.requestId = requestId;
  res.set("X-Request-Id", requestId);
  next();
});

const usersRouter = require("./routes/users");
const coursesRouter = require("./routes/courses");
const enrollmentsRouter = require("./routes/enrollments");
const examsRouter = require("./routes/exams");
const questionsRouter = require("./routes/questions");
const submissionsRouter = require("./routes/submissions");
const attemptsRouter = require("./routes/attempts");
const assignmentsRouter = require("./routes/assignments");
const assignmentSubmissionsRouter = require("./routes/assignmentSubmissions");
const authRoutes = require("./routes/auth");
const courseContentRouter = require("./routes/courseContent");
const questionMetaRouter = require("./routes/questionMeta");
const rubricsRouter = require("./routes/rubrics");
const uploadsRouter = require("./routes/uploads");
const proctoringRouter = require("./routes/proctoring");
const questionBankRouter = require("./routes/questionBank");
const omrNewRouter = require("./routes/omrNEW");

app.use(express.json({ limit: "2mb" }));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use(passport.initialize());

const apiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.', code: 'RATE_LIMITED' },
  skip: (req) => req.path.startsWith("/auth"),
});
app.use(apiLimiter);

// Auth limiter - stricter for brute-force protection
const authLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 20, // 20 attempts per 10 min
  message: { error: 'Too many login attempts, please try again later.', code: 'AUTH_RATE_LIMITED' },
  standardHeaders: true,
});
app.use("/auth", authLimiter, authRoutes);

// Submission limiter - prevent rapid exam submissions
const submissionLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  message: { error: 'Too many submissions, please slow down.', code: 'SUBMISSION_RATE_LIMITED' },
});
app.use("/attempts", submissionLimiter);
app.use("/submissions", submissionLimiter);

app.get("/", (req, res) => {
  res.json({ status: "LMS API running" });
});

app.get("/health", (req, res) => {
  res.json({ ok: true, ts: Date.now() });
});

app.use("/users", usersRouter);
app.use("/courses", coursesRouter);
app.use("/enrollments", enrollmentsRouter);
app.use("/exams", examsRouter);
app.use("/questions", questionsRouter);
app.use("/submissions", submissionsRouter);
app.use("/attempts", attemptsRouter);
app.use("/assignments", assignmentsRouter);
app.use("/assignment-submissions", assignmentSubmissionsRouter);
app.use("/", courseContentRouter);
app.use("/question-meta", questionMetaRouter);
app.use("/rubrics", rubricsRouter);
app.use("/uploads", uploadsRouter);
app.use("/proctoring", proctoringRouter);
app.use("/question-bank", questionBankRouter);
app.use("/api/omrNEW", omrNewRouter);
app.use("/api/features", require("./routes/features"));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error("[UNHANDLED]", err);
  const status = Number.isInteger(err?.status) ? err.status : 500;
  const code =
    typeof err?.code === "string" ? err.code : status >= 500 ? "INTERNAL" : undefined;
  const payload = {
    error: status >= 500 ? "ServerError" : "RequestError",
    requestId: req.requestId,
  };
  if (code) payload.code = code;
  if (process.env.NODE_ENV !== "production") {
    payload.message = err?.message;
    payload.stack = err?.stack;
    payload.route = `${req.method} ${req.originalUrl}`;
    payload.query = req.query;
    payload.userId = req.user?.id ?? null;
    payload.role = req.user?.role ?? null;
  }
  res.status(status).json(payload);
});

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
