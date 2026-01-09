const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const assignmentsController = require('../controllers/assignmentsController');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const assignmentId = req.assignment?.id ?? req.params.id;
    const studentId = req.user?.id;
    const uploadDir = assignmentsController.getAssignmentUploadDir(assignmentId, studentId);
    fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}_${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(new Error('Only PDF files are allowed'));
    }
    return cb(null, true);
  },
});

router.post('/', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), assignmentsController.createAssignment);
router.get('/', requireAuth, assignmentsController.listAssignments);
router.get('/:id/submissions', requireAuth, requireRole('INSTRUCTOR', 'ADMIN'), assignmentsController.listAssignmentSubmissions);
router.post(
  '/:id/submissions',
  requireAuth,
  requireRole('STUDENT'),
  assignmentsController.loadAssignmentForSubmission,
  upload.single('file'),
  assignmentsController.createAssignmentSubmission
);

router.use((err, req, res, next) => {
  if (err) {
    return res.status(400).json({ error: err.message || 'Upload failed' });
  }
  return next();
});

module.exports = router;
