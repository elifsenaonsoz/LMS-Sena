const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const wrapAsync = require('../middleware/wrapAsync');
const coursesController = require('../controllers/coursesController');
const gradebookController = require('../controllers/gradebookController');

router.get('/', requireAuth, wrapAsync(coursesController.getCourses));
router.post('/', requireAuth, requireRole('INSTRUCTOR'), wrapAsync(coursesController.createCourse));
router.get(
  '/:courseId/gradebook',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  wrapAsync(gradebookController.getCourseGradebook)
);

router.get(
  '/:courseId/gradebook/export',
  requireAuth,
  requireRole('INSTRUCTOR', 'ADMIN'),
  wrapAsync(gradebookController.exportCourseGradebook)
);

module.exports = router;
