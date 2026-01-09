const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const metaController = require('../controllers/questionMetaController');

router.get('/categories', requireAuth, metaController.listCategories);
router.post('/categories', requireAuth, requireRole('INSTRUCTOR'), metaController.createCategory);
router.delete('/categories/:id', requireAuth, requireRole('INSTRUCTOR'), metaController.deleteCategory);

router.get('/tags', requireAuth, metaController.listTags);
router.post('/tags', requireAuth, requireRole('INSTRUCTOR'), metaController.createTag);
router.delete('/tags/:id', requireAuth, requireRole('INSTRUCTOR'), metaController.deleteTag);

module.exports = router;
