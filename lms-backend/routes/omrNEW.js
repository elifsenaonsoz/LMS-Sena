const express = require("express");
const router = express.Router();
const { requireAuth, requireRole } = require("../middleware/auth");
const omrController = require("../backend/omrNEW/omrController");

router.post(
  "/process",
  requireAuth,  // Only require authentication, no specific role
  omrController.processOMR
);

router.post(
  "/grade",
  requireAuth,  // Only require authentication
  omrController.gradeOMR
);

module.exports = router;
