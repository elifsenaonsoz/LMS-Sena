const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const rubricsController = require('../controllers/rubricsController');

router.get('/:questionId', requireAuth, rubricsController.getRubricByQuestion);
router.post('/', requireAuth, requireRole('INSTRUCTOR'), rubricsController.upsertRubric);
router.delete('/:questionId', requireAuth, requireRole('INSTRUCTOR'), rubricsController.deleteRubric);

module.exports = router;
