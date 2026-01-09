/**
 * Question Bank Routes
 */

const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const wrapAsync = require('../middleware/wrapAsync');
const controller = require('../controllers/questionBankController');

// List questions with pagination and filters
router.get('/', requireAuth, wrapAsync(controller.listQuestions));

// Create question
router.post('/', requireAuth, requireRole('INSTRUCTOR'), wrapAsync(controller.createQuestion));

// Update question
router.put('/:id', requireAuth, requireRole('INSTRUCTOR'), wrapAsync(controller.updateQuestion));

// Delete question
router.delete('/:id', requireAuth, requireRole('INSTRUCTOR'), wrapAsync(controller.deleteQuestion));

// Import questions from JSON
router.post('/import', requireAuth, requireRole('INSTRUCTOR'), wrapAsync(controller.importQuestions));

// Export questions to JSON
router.get('/export', requireAuth, requireRole('INSTRUCTOR'), wrapAsync(controller.exportQuestions));

module.exports = router;
