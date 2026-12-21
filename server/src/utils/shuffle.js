export function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildQuestionOrder(questions, { shuffleQuestions = false, shuffleOptions = false, mode = 'STANDARD' }) {
  const ordered = shuffleQuestions ? shuffleArray(questions) : [...questions].sort((a, b) => a.orderIndex - b.orderIndex);
  const canShuffleOptions = shuffleOptions && mode === 'STANDARD';

  return ordered.map((q) => ({
    questionId: q.id,
    optionOrder: canShuffleOptions ? shuffleArray(['A', 'B', 'C', 'D']) : ['A', 'B', 'C', 'D'],
  }));
}
