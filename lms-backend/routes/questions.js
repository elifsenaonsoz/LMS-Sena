const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const wrapAsync = require('../middleware/wrapAsync');
const questionsController = require('../controllers/questionsController');

router.get('/', requireAuth, wrapAsync(questionsController.getQuestions));
router.post('/', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), wrapAsync(questionsController.createQuestion));
router.delete('/:id', requireAuth, wrapAsync(questionsController.deleteQuestion));

module.exports = router;
