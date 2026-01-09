const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const attemptsController = require('../controllers/attemptsController');

router.get('/:attemptId', requireAuth, requireRole('INSTRUCTOR'), attemptsController.getAttemptDetail);
router.get('/:attemptId/export.pdf', requireAuth, requireRole('INSTRUCTOR'), attemptsController.exportAttemptPdf);
router.post('/:attemptId/grade', requireAuth, requireRole('INSTRUCTOR'), attemptsController.gradeAttemptQuestion);

module.exports = router;
