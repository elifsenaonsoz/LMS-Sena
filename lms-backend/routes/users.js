const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const usersController = require('../controllers/usersController');

router.get('/', requireAuth, requireRole('ADMIN'), usersController.getUsers);
router.post('/', requireAuth, requireRole('ADMIN'), usersController.createUser);
router.patch('/:id', requireAuth, requireRole('ADMIN'), usersController.updateUser);
router.post('/:id/reset-password', requireAuth, requireRole('ADMIN'), usersController.resetPassword);

module.exports = router;
