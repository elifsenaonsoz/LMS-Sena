// middleware/auth.js
const jwt = require("jsonwebtoken");
const { normalizeRole } = require("./authorize");

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [type, token] = header.split(" ");

  if (type !== "Bearer" || !token) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.id, role: payload.role, roleNormalized: normalizeRole(payload.role) };
    return next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

function requireRole(...roles) {
  const allowed = roles.map((role) => normalizeRole(role));
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const current = req.user.roleNormalized ?? normalizeRole(req.user.role);
    if (!allowed.includes(current)) {
      return res.status(403).json({ error: "Forbidden", code: "FORBIDDEN_ROLE" });
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole, normalizeRole };
