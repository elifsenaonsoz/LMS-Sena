/**
 * Security Audit Logger Middleware
 * Logs security-relevant events for compliance and forensics
 */

const prisma = require('../prisma/client');

// Events to log
const AUDIT_EVENTS = {
    LOGIN_SUCCESS: 'LOGIN_SUCCESS',
    LOGIN_FAILED: 'LOGIN_FAILED',
    LOGOUT: 'LOGOUT',
    EXAM_STARTED: 'EXAM_STARTED',
    EXAM_SUBMITTED: 'EXAM_SUBMITTED',
    GRADE_UPDATED: 'GRADE_UPDATED',
    USER_CREATED: 'USER_CREATED',
    USER_DELETED: 'USER_DELETED',
    ROLE_CHANGED: 'ROLE_CHANGED',
    PASSWORD_RESET: 'PASSWORD_RESET',
    PROCTORING_EVENT: 'PROCTORING_EVENT',
    ENROLLMENT_CREATED: 'ENROLLMENT_CREATED',
    DATA_EXPORT: 'DATA_EXPORT',
};

/**
 * Mask sensitive data in details object
 * Prevents passwords, tokens, secrets from being logged
 */
function maskSensitiveData(details) {
    const masked = { ...details };
    const sensitiveKeys = ['password', 'token', 'secret', 'apiKey', 'resetToken', 'accessToken', 'refreshToken'];

    function maskRecursive(obj) {
        for (const key in obj) {
            const lowerKey = key.toLowerCase();
            if (sensitiveKeys.some(sk => lowerKey.includes(sk.toLowerCase()))) {
                obj[key] = '***MASKED***';
            } else if (typeof obj[key] === 'object' && obj[key] !== null) {
                maskRecursive(obj[key]);
            }
        }
    }

    maskRecursive(masked);
    return masked;
}

/**
 * Log an audit event
 * @param {string} eventType - Type of event from AUDIT_EVENTS
 * @param {object} details - Event details
 * @param {object} req - Express request object (optional)
 */
async function logAuditEvent(eventType, details = {}, req = null) {
    try {
        // Mask sensitive data before logging
        const sanitizedDetails = maskSensitiveData(details.extra || {});

        const entry = {
            eventType,
            userId: details.userId || req?.user?.id || null,
            targetId: details.targetId || null,
            targetType: details.targetType || null,
            ip: req?.ip || details.ip || null,
            userAgent: req?.get('user-agent') || details.userAgent || null,
            details: JSON.stringify(sanitizedDetails),
            timestamp: new Date(),
        };

        // Log to console in development
        if (process.env.NODE_ENV !== 'production') {
            console.log('[AUDIT]', eventType, entry);
        }

        // Store in database if AuditLog model exists
        if (prisma.auditLog) {
            await prisma.auditLog.create({ data: entry });
        }
    } catch (err) {
        // Don't fail the request if audit logging fails
        console.error('[AUDIT_ERROR]', err.message);
    }
}

/**
 * Middleware to log auth events
 */
function auditAuthMiddleware(req, res, next) {
    const originalJson = res.json.bind(res);

    res.json = function (data) {
        // Log based on response
        if (req.path === '/login') {
            if (res.statusCode < 400 && data?.token) {
                logAuditEvent(AUDIT_EVENTS.LOGIN_SUCCESS, {
                    userId: data.user?.id,
                    extra: { email: data.user?.email }
                }, req);
            } else if (res.statusCode >= 400) {
                logAuditEvent(AUDIT_EVENTS.LOGIN_FAILED, {
                    extra: { email: req.body?.email, reason: data?.error }
                }, req);
            }
        }
        return originalJson(data);
    };

    next();
}

/**
 * Log exam events
 */
function logExamEvent(eventType, userId, examId, attemptId, extra = {}, req = null) {
    logAuditEvent(eventType, {
        userId,
        targetId: attemptId || examId,
        targetType: attemptId ? 'attempt' : 'exam',
        extra: { examId, attemptId, ...extra }
    }, req);
}

module.exports = {
    AUDIT_EVENTS,
    logAuditEvent,
    auditAuthMiddleware,
    logExamEvent,
};
