// Simple controller to return hardcoded feature status
// In a real app this might check DB or file existence

exports.getFeatures = (req, res) => {
    res.json({
        mobile: [
            { name: 'Video Player (HLS/DASH)', status: 'active', version: '1.0.0' },
            { name: 'PDF Viewer (Native)', status: 'active', version: '1.2.0' },
            { name: 'Anti-Cheat Service', status: 'active', version: '0.9.5' },
        ],
        web: [
            { name: 'Rubric System', status: 'active', version: '2.1.0' },
            { name: 'Plagiarism Check', status: 'active', version: '1.0.0' },
            { name: 'Theme Support (Dark/Light)', status: 'active', version: '1.5.0' },
            { name: 'OMR v2', status: 'active', version: '2.2.0' },
        ]
    });
};
