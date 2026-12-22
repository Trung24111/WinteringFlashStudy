export function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildQuestionOrder(
  questions,
  { shuffleQuestions = false, shuffleOptions = false, mode = 'STANDARD', questionLimit = null }
) {
  const hasLimit = Number.isInteger(questionLimit) && questionLimit > 0 && questionLimit < questions.length;
  // Khi bốc theo số câu chọn từ ngân hàng lớn -> luôn trộn ngẫu nhiên rồi lấy đúng số câu yêu cầu
  const baseOrdered =
    shuffleQuestions || hasLimit
      ? shuffleArray(questions)
      : [...questions].sort((a, b) => a.orderIndex - b.orderIndex);

  const selected = hasLimit ? baseOrdered.slice(0, questionLimit) : baseOrdered;
  const canShuffleOptions = shuffleOptions && mode === 'STANDARD';

  return selected.map((q) => ({
    questionId: q.id,
    optionOrder: canShuffleOptions ? shuffleArray(['A', 'B', 'C', 'D']) : ['A', 'B', 'C', 'D'],
  }));
}
