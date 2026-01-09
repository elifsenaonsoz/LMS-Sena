const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const assignmentsController = require('../controllers/assignmentsController');

router.get(
  '/:submissionId/download',
  requireAuth,
  requireRole('INSTRUCTOR'),
  assignmentsController.downloadAssignmentSubmission
);

module.exports = router;
