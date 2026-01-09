// routes/auth.js
const express = require("express");
const rateLimit = require("express-rate-limit");
const authController = require("../controllers/authController");
const { register, login, guest, forgot, reset } = authController;
const { auditAuthMiddleware } = require("../middleware/auditLogger");

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply audit logging to all auth routes
router.use(auditAuthMiddleware);

const passport = require("passport");

// Google
router.get("/google", passport.authenticate("google", { scope: ["profile", "email"], session: false }));
router.get(
  "/google/callback",
  passport.authenticate("google", { session: false, failureRedirect: "/login" }),
  authController.oauthCallback
);

// Microsoft
router.get("/microsoft", passport.authenticate("microsoft", { prompt: "select_account", session: false }));
router.get(
  "/microsoft/callback",
  passport.authenticate("microsoft", { session: false, failureRedirect: "/login" }),
  authController.oauthCallback
);

// Legacy/Demo
router.post("/register", register);
router.post("/login", loginLimiter, login);
router.post("/guest", authController.guest);
router.post("/demo-oauth", authController.demoOAuth);
router.post("/forgot", forgot);
router.post("/reset", reset);
router.post("/ldap", authController.ldapLogin);
router.post("/saml", authController.samlLogin);
router.post("/2fa/verify", authController.verify2FA);

module.exports = router;
