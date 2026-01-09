const tokenize = (text) => {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
};

const jaccard = (aTokens, bTokens) => {
  const aSet = new Set(aTokens);
  const bSet = new Set(bTokens);
  if (!aSet.size || !bSet.size) return 0;
  let intersection = 0;
  for (const token of aSet) {
    if (bSet.has(token)) intersection += 1;
  }
  const union = aSet.size + bSet.size - intersection;
  return union === 0 ? 0 : intersection / union;
};

const computePlagiarism = (answerText, candidates) => {
  const tokens = tokenize(answerText);
  const matches = candidates
    .map((candidate) => {
      const similarity = jaccard(tokens, tokenize(candidate.text));
      return {
        submissionId: candidate.submissionId,
        similarity,
        snippet: candidate.text.slice(0, 160),
      };
    })
    .filter((m) => m.similarity > 0)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 3);

  const score = matches.length ? matches[0].similarity : 0;
  return { score, matches };
};

module.exports = {
  computePlagiarism,
};
