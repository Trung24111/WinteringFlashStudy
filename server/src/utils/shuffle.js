export function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function normalizeQuestionText(content) {
  return String(content || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Khử trùng lặp tuyệt đối theo cả `id` và nội dung câu hỏi (cho chế độ STANDARD)
 * để đảm bảo trong 1 đề bốc ra (vd: 50 câu) không bao giờ trùng bất kỳ câu nào.
 */
function deduplicateQuestions(questions, mode = 'STANDARD') {
  const seenIds = new Set();
  const seenContent = new Set();
  const unique = [];

  for (const q of questions) {
    if (!q || seenIds.has(q.id)) continue;
    if (mode === 'STANDARD') {
      const key = normalizeQuestionText(q.content);
      if (key && seenContent.has(key)) continue;
      if (key) seenContent.add(key);
    }
    seenIds.add(q.id);
    unique.push(q);
  }

  return unique;
}

/**
 * Thuật toán bốc & trộn câu hỏi thông minh (Zero-Duplicate + Adaptive Spaced Practice):
 * - Đảm bảo 0 câu trùng lặp trong cùng 1 đề (khử trùng theo ID & nội dung).
 * - Khi có lịch sử làm bài (`adaptivePriority`):
 *   1) Ưu tiên cao nhất: Các câu đã làm SAI hoặc HẾT GIỜ ở các lần trước mà chưa khắc phục (`wrongOrTimedOutIds`).
 *   2) Ưu tiên thứ 2: Các câu CHƯA TỪNG LÀM trong ngân hàng đề (`unseenIds`).
 *   3) Ưu tiên thứ 3: Các câu đã làm đúng (`masteredIds`) chỉ dùng để bù cho đủ số câu yêu cầu.
 * - Cuối cùng trộn ngẫu nhiên toàn bộ tập đã chọn bằng Fisher-Yates.
 */
export function buildQuestionOrder(
  questions,
  {
    shuffleQuestions = false,
    shuffleOptions = false,
    mode = 'STANDARD',
    questionLimit = null,
    adaptivePriority = null,
  }
) {
  const uniquePool = deduplicateQuestions(questions, mode);
  const hasLimit = Number.isInteger(questionLimit) && questionLimit > 0 && questionLimit < uniquePool.length;
  const targetCount = hasLimit ? questionLimit : uniquePool.length;

  let selected = [];

  if (adaptivePriority && (hasLimit || shuffleQuestions)) {
    const wrongSet = adaptivePriority.wrongOrTimedOutIds || new Set();
    const unseenSet = adaptivePriority.unseenIds || new Set();

    const groupWrong = [];
    const groupUnseen = [];
    const groupMastered = [];

    for (const q of uniquePool) {
      if (wrongSet.has(q.id)) {
        groupWrong.push(q);
      } else if (unseenSet.has(q.id)) {
        groupUnseen.push(q);
      } else {
        groupMastered.push(q);
      }
    }

    // Lấy theo thứ tự ưu tiên: Sai/Hết giờ -> Chưa làm -> Đã thuộc (đủ đúng targetCount, không trùng)
    const prioritized = [
      ...shuffleArray(groupWrong),
      ...shuffleArray(groupUnseen),
      ...shuffleArray(groupMastered),
    ].slice(0, targetCount);

    // Trộn đều lại để câu sai và câu mới xen kẽ tự nhiên
    selected = shuffleArray(prioritized);
  } else {
    const baseOrdered =
      shuffleQuestions || hasLimit
        ? shuffleArray(uniquePool)
        : [...uniquePool].sort((a, b) => a.orderIndex - b.orderIndex);
    selected = baseOrdered.slice(0, targetCount);
  }

  const canShuffleOptions = shuffleOptions && mode === 'STANDARD';

  return selected.map((q) => ({
    questionId: q.id,
    optionOrder: canShuffleOptions ? shuffleArray(['A', 'B', 'C', 'D']) : ['A', 'B', 'C', 'D'],
  }));
}
