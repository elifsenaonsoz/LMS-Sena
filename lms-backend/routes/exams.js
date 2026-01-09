const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const wrapAsync = require('../middleware/wrapAsync');
const examsController = require('../controllers/examsController');
const gradebookController = require('../controllers/gradebookController');
const questionBankController = require('../controllers/questionBankController');

router.get('/', requireAuth, wrapAsync(examsController.getExams));
router.post('/', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), wrapAsync(examsController.createExam));
router.get('/:id', requireAuth, wrapAsync(examsController.getExam));
router.get('/:id/seb-config', requireAuth, wrapAsync(examsController.getSebConfig));
router.get('/:examId/seb/config', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), wrapAsync(examsController.getSebConfigV1));
router.post('/:id/unlock', requireAuth, requireRole('STUDENT'), wrapAsync(examsController.unlockExam));
router.post('/:examId/attempts/start', requireAuth, requireRole('STUDENT'), wrapAsync(examsController.startExamAttempt));
router.get(
  '/:examId/blueprint',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  wrapAsync(examsController.getExamBlueprint)
);
router.put(
  '/:examId/blueprint',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  wrapAsync(examsController.upsertExamBlueprint)
);
router.get('/:examId/attempts', requireAuth, requireRole('INSTRUCTOR'), wrapAsync(examsController.getExamAttempts));
router.get('/:examId/analytics', requireAuth, requireRole('INSTRUCTOR'), wrapAsync(examsController.getExamAnalytics));
router.get('/:examId/attempts/export.csv', requireAuth, requireRole('INSTRUCTOR'), wrapAsync(examsController.exportExamAttemptsCsv));
router.get('/:examId/gradebook', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), wrapAsync(gradebookController.getExamGradebook));
router.patch('/:id/seb-password', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), wrapAsync(examsController.resetSebPassword));
// Alias route for backwards compatibility
router.patch('/:examId/seb-password', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), wrapAsync(examsController.resetSebPassword));
router.delete('/:id', requireAuth, wrapAsync(examsController.deleteExam));

// Blueprint assembly endpoints
router.post('/:examId/assemble', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), wrapAsync(examsController.assembleExam));
router.get('/:examId/pool-preview', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), wrapAsync(examsController.getPoolPreview));

// Add questions from question bank
router.post('/:examId/questions/from-bank', requireAuth, requireRole('INSTRUCTOR'), wrapAsync(questionBankController.addQuestionsFromBank));

module.exports = router;
