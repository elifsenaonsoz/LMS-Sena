const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const userId = req.user?.id ?? 'anon';
    const uploadDir = path.join(__dirname, '..', 'uploads', 'questions', String(userId));
    fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const safeName = file.originalname.replace(/[^a-zA-Z0-9_.-]/g, '_');
    cb(null, `${timestamp}_${safeName}`);
  },
});

const upload = multer({ storage });

router.post('/', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'file is required' });
  const relativePath = path
    .relative(path.join(__dirname, '..', 'uploads'), req.file.path)
    .split(path.sep)
    .join('/');
  const url = `/uploads/${relativePath}`;
  return res.status(201).json({
    key: relativePath,
    url,
    originalName: req.file.originalname,
    size: req.file.size,
    mimeType: req.file.mimetype,
  });
});

module.exports = router;
