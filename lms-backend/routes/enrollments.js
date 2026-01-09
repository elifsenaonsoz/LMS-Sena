const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const enrollmentsController = require('../controllers/enrollmentsController');

router.get('/', requireAuth, enrollmentsController.getEnrollments);
// Allow both STUDENT (self-enroll) and ADMIN (enroll others)
router.post('/', requireAuth, requireRole('STUDENT', 'ADMIN', 'INSTRUCTOR'), enrollmentsController.createEnrollment);

module.exports = router;

