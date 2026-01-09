const express = require("express");
const router = express.Router();
const { requireAuth, requireRole } = require("../middleware/auth");
const submissionsController = require("../controllers/submissionsController");

// öğrenci submit atar
router.post("/", requireAuth, requireRole("STUDENT"), submissionsController.createSubmission);

// instructor attempt detail
router.get("/attempts/:attemptId", requireAuth, requireRole("INSTRUCTOR"), submissionsController.getAttemptDetail);

// submissions görme: şimdilik auth olsun (detayı sonra daraltacağız)
router.get("/", requireAuth, submissionsController.getSubmissions);

module.exports = router;
