/**
 * XSS Sanitization Middleware
 * Sanitizes HTML input to prevent XSS attacks
 * Part of MADDE 14 security compliance
 */

const sanitizeHtml = require('sanitize-html');

/**
 * Sanitize HTML content with safe defaults
 */
function sanitize(dirty) {
    if (typeof dirty !== 'string') return dirty;

    return sanitizeHtml(dirty, {
        allowedTags: [
            'b', 'i', 'em', 'strong', 'a', 'p', 'br', 'ul', 'ol', 'li',
            'blockquote', 'code', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        ],
        allowedAttributes: {
            'a': ['href', 'title', 'target'],
            'code': ['class'],
        },
        allowedSchemes: ['http', 'https', 'mailto'],
        allowedSchemesByTag: {
            a: ['http', 'https', 'mailto'],
        },
    });
}

/**
 * Recursively sanitize object properties
 */
function sanitizeObject(obj, fieldsToSanitize = []) {
    if (!obj || typeof obj !== 'object') return obj;

    for (const key in obj) {
        if (fieldsToSanitize.length === 0 || fieldsToSanitize.includes(key)) {
            if (typeof obj[key] === 'string') {
                obj[key] = sanitize(obj[key]);
            } else if (typeof obj[key] === 'object') {
                sanitizeObject(obj[key], fieldsToSanitize);
            }
        }
    }

    return obj;
}

/**
 * Express middleware to sanitize request body
 * @param {string[]} fields - Array of field names to sanitize (empty = all string fields)
 */
function sanitizeMiddleware(fields = []) {
    return (req, res, next) => {
        if (req.body) {
            req.body = sanitizeObject(req.body, fields);
        }
        next();
    };
}

module.exports = {
    sanitize,
    sanitizeObject,
    sanitizeMiddleware,
};
