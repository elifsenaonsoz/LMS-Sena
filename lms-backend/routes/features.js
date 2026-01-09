const express = require('express');
const router = express.Router();
const featureController = require('../controllers/featureController');
const { requireAuth } = require('../middleware/auth');

router.get('/', requireAuth, featureController.getFeatures);

module.exports = router;
