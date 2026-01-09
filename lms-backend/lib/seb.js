const isSebRequest = (req) => {
  const sebHeader = (req.headers['x-safeexambrowser'] || '').toString().toLowerCase();
  const ua = (req.headers['user-agent'] || '').toLowerCase();
  return sebHeader === '1' || ua.includes('safeexambrowser') || ua.includes('seb');
};

module.exports = {
  isSebRequest,
};
