const express = require("express");
const { requireAuth } = require("../middleware/auth");
const {
  startProctoring,
  uploadSnapshot,
  listSnapshots,
} = require("../controllers/proctoringController");

const router = express.Router();

router.post("/:attemptId/start", requireAuth, startProctoring);
router.post("/:attemptId/snapshot", requireAuth, uploadSnapshot);
router.post("/:attemptId/log", requireAuth, require("../controllers/proctoringController").logEvent);
router.get("/:attemptId/list", requireAuth, listSnapshots);
router.get("/image", requireAuth, require("../controllers/proctoringController").getSnapshotImage);

module.exports = router;
