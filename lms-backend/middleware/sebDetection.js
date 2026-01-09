/**
 * Safe Exam Browser (SEB) Detection Middleware
 * Detects if request is coming from Safe Exam Browser
 */

/**
 * Check if request is from Safe Exam Browser
 * @param {Request} req - Express request object
 * @returns {boolean} - True if SEB is detected
 */
function isSEB(req) {
    // Check User-Agent for SafeExamBrowser
    const ua = req.get('user-agent') || '';
    const hasSEBUA = /SafeExamBrowser/i.test(ua);

    // Check for SEB-specific headers
    const hasSEBHeader = !!(
        req.get('x-safeexambrowser-requesthash') ||
        req.get('x-safeexambrowser-configkeyhash') ||
        req.get('x-safeexambrowser-browserexamkey')
    );

    return hasSEBUA || hasSEBHeader;
}

/**
 * Middleware to require Safe Exam Browser
 * Returns 403 if not detected
 */
function requireSEB(req, res, next) {
    if (!isSEB(req)) {
        return res.status(403).json({
            code: 'SEB_REQUIRED',
            error: 'This exam requires Safe Exam Browser',
            downloadUrl: `/api/exams/${req.params.id}/seb-config`,
            message: 'Please download the SEB config file and open it with Safe Exam Browser'
        });
    }
    next();
}

/**
 * Get SEB information from request
 */
function getSEBInfo(req) {
    return {
        isSEB: isSEB(req),
        userAgent: req.get('user-agent'),
        requestHash: req.get('x-safeexambrowser-requesthash'),
        configKeyHash: req.get('x-safeexambrowser-configkeyhash'),
        browserExamKey: req.get('x-safeexambrowser-browserexamkey'),
    };
}

module.exports = {
    isSEB,
    requireSEB,
    getSEBInfo,
};
