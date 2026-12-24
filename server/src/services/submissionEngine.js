import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';

/**
 * Máy trạng thái 10 giây / câu đồng bộ Server (Server-Authoritative State Machine)
 *
 * Luật cốt lõi:
 * - Mỗi câu có `exam.perQuestionSeconds` giây (mặc định 10s).
 * - Trả lời ĐÚNG -> chuyển ngay sang câu kế tiếp, reset đồng hồ 10s mới.
 * - Trả lời SAI (nếu freezeOnWrong = true) -> khóa (isCurrentLocked = true, lockedUntil = questionExpiresAt),
 *   trả 423 Locked nếu cố trả lời tiếp, KHÔNG tiết lộ đáp án đúng, chờ đồng hồ chạy về 0s mới chuyển câu.
 * - Đóng tab / F5 không thể câu giờ: `syncSubmissionTimer` tự chốt hết giờ các câu đã quá hạn.
 */

export const MAX_CONSECUTIVE_SKIPPED = 5;

function countTrailingConsecutiveTimeouts(order, upToIndex, answersByQId) {
  let streak = 0;
  for (let i = upToIndex - 1; i >= 0; i--) {
    const ans = answersByQId.get(order[i].questionId);
    if (ans && ans.isTimedOut && !ans.selectedOption) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export function parseQuestionOrder(submission) {
  try {
    const parsed = JSON.parse(submission.questionOrderJson || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function mapDisplayToOriginal(displayKey, optionOrder = ['A', 'B', 'C', 'D']) {
  const idx = ['A', 'B', 'C', 'D'].indexOf(displayKey);
  if (idx === -1) return null;
  return optionOrder[idx] || null;
}

export function mapOriginalToDisplay(originalKey, optionOrder = ['A', 'B', 'C', 'D']) {
  if (!originalKey) return null;
  const idx = optionOrder.indexOf(originalKey);
  if (idx === -1) return null;
  return ['A', 'B', 'C', 'D'][idx];
}

async function loadSubmissionFull(submissionId) {
  return prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      exam: {
        include: {
          questions: true,
        },
      },
      answers: true,
    },
  });
}

function computeSummaryStats(order, questionsById, answersByQId) {
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;
  let earnedPoints = 0;
  let totalPoints = 0;

  for (const item of order) {
    const q = questionsById.get(item.questionId);
    const pts = q?.points ?? 1;
    totalPoints += pts;

    const ans = answersByQId.get(item.questionId);
    if (!ans || ans.isTimedOut || !ans.selectedOption) {
      unansweredCount += 1;
    } else if (ans.isCorrect) {
      correctCount += 1;
      earnedPoints += pts;
    } else {
      wrongCount += 1;
    }
  }

  const score = totalPoints > 0 ? Number(((earnedPoints / totalPoints) * 10).toFixed(2)) : 0;
  return { correctCount, wrongCount, unansweredCount, score };
}

/**
 * Đồng bộ hóa đồng hồ câu hỏi của submission theo thời gian thực của server.
 * Tự động chốt hết giờ các câu đã quá hạn và tự động nộp bài nếu hết câu cuối.
 */
export async function syncSubmissionTimer(submissionId, now = new Date()) {
  const submission = await loadSubmissionFull(submissionId);
  if (!submission) {
    throw new AppError(404, 'Không tìm thấy bài làm.');
  }

  if (submission.status !== 'IN_PROGRESS') {
    return submission;
  }

  const order = parseQuestionOrder(submission);
  const questionsById = new Map(submission.exam.questions.map((q) => [q.id, q]));
  const answersByQId = new Map(submission.answers.map((a) => [a.questionId, a]));
  const perQMs = (submission.exam.perQuestionSeconds || 10) * 1000;

  // Nếu chưa có mốc thời gian câu đầu (phòng hờ), khởi tạo ngay
  if (!submission.questionStartedAt || !submission.questionExpiresAt) {
    const expiresAt = new Date(now.getTime() + perQMs);
    await prisma.submission.update({
      where: { id: submission.id },
      data: {
        questionStartedAt: now,
        questionExpiresAt: expiresAt,
        isCurrentLocked: false,
        lockedUntil: null,
      },
    });
    return loadSubmissionFull(submissionId);
  }

  let currentIdx = submission.currentQuestionIndex;
  let qStartedAt = new Date(submission.questionStartedAt);
  let qExpiresAt = new Date(submission.questionExpiresAt);
  let changed = false;
  let endedByTimeout = false;
  let autoSubmittedByIdle = false;

  // Vòng lặp chốt tất cả các câu đã quá hạn (chống tắt tab/F5 câu giờ)
  // Nếu bỏ qua 5 câu liên tiếp -> tự động nộp bài & chấm điểm ngay!
  while (currentIdx < order.length && now.getTime() >= qExpiresAt.getTime()) {
    changed = true;
    const currentItem = order[currentIdx];
    const existingAnswer = answersByQId.get(currentItem.questionId);

    if (!existingAnswer) {
      const created = await prisma.submissionAnswer.create({
        data: {
          submissionId: submission.id,
          questionId: currentItem.questionId,
          selectedOption: null,
          isCorrect: false,
          isTimedOut: true,
          timeSpentMs: perQMs,
          answeredAt: null,
          frozenUntil: null,
        },
      });
      answersByQId.set(currentItem.questionId, created);
      endedByTimeout = true;
    } else {
      endedByTimeout = false;
    }

    currentIdx += 1;
    qStartedAt = new Date(qExpiresAt.getTime());
    qExpiresAt = new Date(qStartedAt.getTime() + perQMs);

    // Kiểm tra bỏ qua 5 câu liên tiếp -> dừng ngay và nộp bài tự động
    if (countTrailingConsecutiveTimeouts(order, currentIdx, answersByQId) >= MAX_CONSECUTIVE_SKIPPED) {
      autoSubmittedByIdle = true;
      endedByTimeout = true;
      break;
    }
  }

  if (!changed) {
    return submission;
  }

  const stats = computeSummaryStats(order, questionsById, answersByQId);

  if (currentIdx >= order.length || autoSubmittedByIdle) {
    // Hoàn thành toàn bộ câu hỏi hoặc bỏ qua 5 câu liên tiếp -> tự động nộp & chốt điểm
    await prisma.submission.update({
      where: { id: submission.id },
      data: {
        status: endedByTimeout ? 'TIMED_OUT' : 'SUBMITTED',
        currentQuestionIndex: order.length,
        questionStartedAt: null,
        questionExpiresAt: null,
        isCurrentLocked: false,
        lockedUntil: null,
        submittedAt: autoSubmittedByIdle ? qStartedAt : now,
        score: stats.score,
        correctCount: stats.correctCount,
        wrongCount: stats.wrongCount,
        unansweredCount: stats.unansweredCount,
      },
    });
  } else {
    // Chuyển sang câu kế tiếp tương ứng mốc thời gian hiện tại
    await prisma.submission.update({
      where: { id: submission.id },
      data: {
        currentQuestionIndex: currentIdx,
        questionStartedAt: qStartedAt,
        questionExpiresAt: qExpiresAt,
        isCurrentLocked: false,
        lockedUntil: null,
        correctCount: stats.correctCount,
        wrongCount: stats.wrongCount,
        unansweredCount: stats.unansweredCount,
      },
    });
  }

  return loadSubmissionFull(submissionId);
}

/**
 * Tạo payload an toàn cho phòng thi đang diễn ra.
 * TUYỆT ĐỐI không trả về `correctOption` hay `explanation`.
 */
export function buildActiveSubmissionPayload(submission, now = new Date()) {
  const order = parseQuestionOrder(submission);
  const questionsById = new Map(submission.exam.questions.map((q) => [q.id, q]));
  const answersByQId = new Map(submission.answers.map((a) => [a.questionId, a]));

  const progressGrid = order.map((item, idx) => {
    const ans = answersByQId.get(item.questionId);
    let status = 'PENDING';
    if (idx === submission.currentQuestionIndex && submission.status === 'IN_PROGRESS') {
      status = submission.isCurrentLocked ? 'FROZEN' : 'CURRENT';
    } else if (ans) {
      if (ans.isCorrect) status = 'CORRECT';
      else if (ans.isTimedOut) status = 'TIMED_OUT';
      else status = 'WRONG';
    }
    return { index: idx, status };
  });

  let currentQuestion = null;
  if (submission.status === 'IN_PROGRESS' && submission.currentQuestionIndex < order.length) {
    const curItem = order[submission.currentQuestionIndex];
    const q = questionsById.get(curItem.questionId);
    const ans = answersByQId.get(curItem.questionId);
    const optionOrder = curItem.optionOrder || ['A', 'B', 'C', 'D'];

    if (q) {
      const displayKeys = ['A', 'B', 'C', 'D'];
      const options = displayKeys.map((displayKey, i) => {
        const origKey = optionOrder[i];
        return {
          key: displayKey,
          text: submission.exam.mode === 'PDF' ? `Đáp án ${displayKey}` : q[`option${origKey}`] || '',
        };
      });

      currentQuestion = {
        index: submission.currentQuestionIndex,
        total: order.length,
        questionId: q.id,
        content: q.content,
        points: q.points,
        options,
        startedAt: submission.questionStartedAt?.toISOString() || null,
        expiresAt: submission.questionExpiresAt?.toISOString() || null,
        isLocked: submission.isCurrentLocked,
        lockedUntil: submission.lockedUntil?.toISOString() || null,
        selectedOption: ans?.selectedOption
          ? mapOriginalToDisplay(ans.selectedOption, optionOrder)
          : null,
        // Chỉ tiết lộ đáp án đúng & lời giải SAU KHI đã chọn sai và đang bị đóng băng chờ hết 10s
        correctOption: submission.isCurrentLocked
          ? mapOriginalToDisplay(q.correctOption, optionOrder)
          : null,
        explanation: submission.isCurrentLocked ? q.explanation || null : null,
      };
    }
  }

  const correctCount = submission.answers.filter((a) => a.isCorrect === true).length;
  const wrongCount = submission.answers.filter((a) => a.isCorrect === false && !a.isTimedOut).length;
  const unansweredCount = submission.answers.filter((a) => a.isTimedOut).length;
  const consecutiveTimeouts = countTrailingConsecutiveTimeouts(
    order,
    submission.currentQuestionIndex,
    answersByQId
  );

  return {
    serverTime: now.toISOString(),
    submission: {
      id: submission.id,
      examId: submission.examId,
      attemptNumber: submission.attemptNumber,
      status: submission.status,
      currentQuestionIndex: submission.currentQuestionIndex,
      totalQuestions: submission.totalQuestions,
      isCurrentLocked: submission.isCurrentLocked,
      lockedUntil: submission.lockedUntil?.toISOString() || null,
      questionStartedAt: submission.questionStartedAt?.toISOString() || null,
      questionExpiresAt: submission.questionExpiresAt?.toISOString() || null,
      startedAt: submission.startedAt.toISOString(),
      submittedAt: submission.submittedAt?.toISOString() || null,
      score: submission.score,
      correctCount,
      wrongCount,
      unansweredCount,
      consecutiveTimeouts,
      maxConsecutiveTimeouts: MAX_CONSECUTIVE_SKIPPED,
      violationCount: submission.violationCount,
    },
    exam: {
      id: submission.exam.id,
      title: submission.exam.title,
      examCode: submission.exam.examCode,
      mode: submission.exam.mode,
      perQuestionSeconds: submission.exam.perQuestionSeconds,
      freezeOnWrong: submission.exam.freezeOnWrong,
      freezeSeconds: submission.exam.freezeSeconds,
      antiCheatEnabled: submission.exam.antiCheatEnabled,
      showResultMode: submission.exam.showResultMode,
      hasPdf: Boolean(submission.exam.pdfStorageKey),
    },
    currentQuestion,
    progressGrid,
  };
}

/**
 * Xử lý nộp đáp án cho câu hiện tại:
 * - Nếu đang đóng băng (now < lockedUntil) -> trả 423 Locked (không có grace period).
 * - Cho phép gracePeriodMs (mặc định 400ms) cho độ trễ mạng khi chưa đóng băng.
 * - ĐÚNG -> chuyển câu mới ngay lập tức (hoặc kết thúc bài nếu câu cuối).
 * - SAI -> đóng băng đến hết questionExpiresAt, KHÔNG trả đáp án đúng.
 */
export async function handleSubmitAnswer({ submissionId, studentId, selectedOption }) {
  const now = new Date();
  let submission = await loadSubmissionFull(submissionId);

  if (!submission) {
    throw new AppError(404, 'Không tìm thấy bài làm.');
  }
  if (submission.studentId !== studentId) {
    throw new AppError(403, 'Bạn không có quyền thao tác trên bài làm này.');
  }
  if (submission.status !== 'IN_PROGRESS') {
    throw new AppError(400, 'Bài thi này đã kết thúc.');
  }

  // 1. Nếu đang bị đóng băng do trả lời sai trước đó -> chặn tuyệt đối bằng 423 Locked
  if (submission.isCurrentLocked && submission.lockedUntil && now.getTime() < submission.lockedUntil.getTime()) {
    throw new AppError(
      423,
      'Câu hỏi đang bị đóng băng do bạn đã trả lời sai. Vui lòng chờ hết giờ câu hiện tại.',
      {
        isFrozen: true,
        lockedUntil: submission.lockedUntil.toISOString(),
        serverTime: now.toISOString(),
      }
    );
  }

  // 2. Kiểm tra quá hạn câu hiện tại (cho phép biên độ trễ mạng gracePeriodMs)
  const graceMs = env.answerGracePeriodMs;
  const expiresMs = submission.questionExpiresAt ? submission.questionExpiresAt.getTime() : 0;

  if (submission.isCurrentLocked || now.getTime() > expiresMs + graceMs) {
    submission = await syncSubmissionTimer(submissionId, now);
    const state = buildActiveSubmissionPayload(submission, now);
    return {
      isCorrect: false,
      isFrozen: submission.isCurrentLocked,
      lockedUntil: submission.lockedUntil?.toISOString() || null,
      timedOutBeforeAnswer: true,
      isFinished: submission.status !== 'IN_PROGRESS',
      serverTime: now.toISOString(),
      state,
    };
  }

  const order = parseQuestionOrder(submission);
  const currentItem = order[submission.currentQuestionIndex];
  if (!currentItem) {
    submission = await syncSubmissionTimer(submissionId, now);
    return {
      isCorrect: false,
      isFrozen: false,
      lockedUntil: null,
      isFinished: true,
      serverTime: now.toISOString(),
      state: buildActiveSubmissionPayload(submission, now),
    };
  }

  const existingAnswer = submission.answers.find((a) => a.questionId === currentItem.questionId);
  if (existingAnswer) {
    throw new AppError(423, 'Câu hỏi này đã được ghi nhận đáp án.', {
      isFrozen: submission.isCurrentLocked,
      lockedUntil: submission.lockedUntil?.toISOString() || null,
      serverTime: now.toISOString(),
    });
  }

  const question = submission.exam.questions.find((q) => q.id === currentItem.questionId);
  if (!question) {
    throw new AppError(500, 'Dữ liệu câu hỏi không đồng bộ.');
  }

  const originalOption = mapDisplayToOriginal(selectedOption, currentItem.optionOrder);
  if (!originalOption) {
    throw new AppError(400, 'Đáp án chọn không hợp lệ (chỉ nhận A, B, C hoặc D).');
  }

  const perQMs = (submission.exam.perQuestionSeconds || 10) * 1000;
  const startedMs = submission.questionStartedAt ? submission.questionStartedAt.getTime() : now.getTime();
  const timeSpentMs = Math.min(perQMs, Math.max(0, now.getTime() - startedMs));
  const isCorrect = originalOption === question.correctOption;

  // TRƯỜNG HỢP 1: TRẢ LỜI ĐÚNG (hoặc đề không bật freezeOnWrong) -> QUA CÂU NGAY
  if (isCorrect || !submission.exam.freezeOnWrong) {
    const newAnswerData = {
      submissionId: submission.id,
      questionId: question.id,
      selectedOption: originalOption,
      isCorrect,
      isTimedOut: false,
      timeSpentMs,
      answeredAt: now,
      frozenUntil: null,
    };

    // Tính thống kê trực tiếp trên bộ nhớ (tránh 2 lần query loadSubmissionFull dư thừa)
    const nextAnswers = [...submission.answers, newAnswerData];
    const qMap = new Map(submission.exam.questions.map((q) => [q.id, q]));
    const aMap = new Map(nextAnswers.map((a) => [a.questionId, a]));
    const stats = computeSummaryStats(order, qMap, aMap);

    const nextIdx = submission.currentQuestionIndex + 1;
    const isFinished = nextIdx >= order.length;
    const nextExpires = isFinished ? null : new Date(now.getTime() + perQMs);

    const updateSubData = isFinished
      ? {
          status: 'SUBMITTED',
          currentQuestionIndex: order.length,
          questionStartedAt: null,
          questionExpiresAt: null,
          isCurrentLocked: false,
          lockedUntil: null,
          submittedAt: now,
          score: stats.score,
          correctCount: stats.correctCount,
          wrongCount: stats.wrongCount,
          unansweredCount: stats.unansweredCount,
        }
      : {
          currentQuestionIndex: nextIdx,
          questionStartedAt: now,
          questionExpiresAt: nextExpires,
          isCurrentLocked: false,
          lockedUntil: null,
          correctCount: stats.correctCount,
          wrongCount: stats.wrongCount,
          unansweredCount: stats.unansweredCount,
        };

    // Gom 2 lệnh ghi vào 1 transaction duy nhất (giảm 50% độ trễ mạng DB)
    const [createdAnswer] = await prisma.$transaction([
      prisma.submissionAnswer.create({ data: newAnswerData }),
      prisma.submission.update({ where: { id: submission.id }, data: updateSubData }),
    ]);

    const inMemorySubmission = {
      ...submission,
      ...updateSubData,
      answers: [...submission.answers, createdAnswer],
    };
    const state = buildActiveSubmissionPayload(inMemorySubmission, now);

    return {
      isCorrect,
      isFrozen: false,
      lockedUntil: null,
      isFinished,
      nextQuestion: state.currentQuestion,
      serverTime: now.toISOString(),
      state,
    };
  }

  // TRƯỜNG HỢP 2: TRẢ LỜI SAI & freezeOnWrong = true -> ĐÓNG BĂNG THEO SỐ GIÂY GIÁO VIÊN CÀI (HOẶC ĐẾN HẾT GIỜ CÂU ĐÓ)
  const customFreezeMs =
    submission.exam.freezeSeconds && submission.exam.freezeSeconds > 0
      ? submission.exam.freezeSeconds * 1000
      : null;
  const frozenUntil = customFreezeMs
    ? new Date(now.getTime() + customFreezeMs)
    : new Date(Math.max(now.getTime(), expiresMs));
  const wrongAnswerData = {
    submissionId: submission.id,
    questionId: question.id,
    selectedOption: originalOption,
    isCorrect: false,
    isTimedOut: false,
    timeSpentMs,
    answeredAt: now,
    frozenUntil,
  };

  const nextAnswers = [...submission.answers, wrongAnswerData];
  const qMap = new Map(submission.exam.questions.map((q) => [q.id, q]));
  const aMap = new Map(nextAnswers.map((a) => [a.questionId, a]));
  const stats = computeSummaryStats(order, qMap, aMap);

  const lockUpdateData = {
    isCurrentLocked: true,
    lockedUntil: frozenUntil,
    questionExpiresAt: frozenUntil,
    correctCount: stats.correctCount,
    wrongCount: stats.wrongCount,
    unansweredCount: stats.unansweredCount,
  };

  const [createdWrongAnswer] = await prisma.$transaction([
    prisma.submissionAnswer.create({ data: wrongAnswerData }),
    prisma.submission.update({ where: { id: submission.id }, data: lockUpdateData }),
  ]);

  const inMemorySubmission = {
    ...submission,
    ...lockUpdateData,
    answers: [...submission.answers, createdWrongAnswer],
  };
  const state = buildActiveSubmissionPayload(inMemorySubmission, now);

  // Đóng băng chờ hết 10s và trả về đáp án đúng để học sinh xem ngay
  return {
    isCorrect: false,
    isFrozen: true,
    lockedUntil: frozenUntil.toISOString(),
    correctOption: mapOriginalToDisplay(question.correctOption, currentItem.optionOrder),
    explanation: question.explanation || null,
    isFinished: false,
    serverTime: now.toISOString(),
    state,
  };
}

/**
 * Chuyển câu khi đồng hồ 10s về 0 (cả trường hợp đang đóng băng lẫn hết giờ chưa chọn).
 */
export async function handleAdvanceQuestion({ submissionId, studentId }) {
  const now = new Date();
  let submission = await loadSubmissionFull(submissionId);

  if (!submission) {
    throw new AppError(404, 'Không tìm thấy bài làm.');
  }
  if (submission.studentId !== studentId) {
    throw new AppError(403, 'Bạn không có quyền thao tác trên bài làm này.');
  }

  if (submission.status !== 'IN_PROGRESS') {
    return {
      advanced: false,
      isFinished: true,
      serverTime: now.toISOString(),
      state: buildActiveSubmissionPayload(submission, now),
    };
  }

  const expiresMs = submission.questionExpiresAt ? submission.questionExpiresAt.getTime() : 0;
  // Nếu đồng hồ server vẫn còn > 150ms -> chưa cho nhảy câu sớm
  if (expiresMs - now.getTime() > 150) {
    return {
      advanced: false,
      isFinished: false,
      remainingMs: expiresMs - now.getTime(),
      serverTime: now.toISOString(),
      state: buildActiveSubmissionPayload(submission, now),
    };
  }

  // Cho phép biên độ 150ms để tránh kẹt ở 0.0s do lệch clock nhỏ
  const effectiveNow = new Date(Math.max(now.getTime(), expiresMs));
  submission = await syncSubmissionTimer(submissionId, effectiveNow);
  const state = buildActiveSubmissionPayload(submission, now);

  return {
    advanced: true,
    isFinished: submission.status !== 'IN_PROGRESS',
    serverTime: now.toISOString(),
    state,
  };
}

/**
 * Học sinh chủ động kết thúc sớm bài thi.
 */
export async function handleFinishSubmissionEarly({ submissionId, studentId }) {
  const now = new Date();
  let submission = await syncSubmissionTimer(submissionId, now);

  if (submission.studentId !== studentId) {
    throw new AppError(403, 'Bạn không có quyền nộp bài làm này.');
  }

  if (submission.status !== 'IN_PROGRESS') {
    return submission;
  }

  const order = parseQuestionOrder(submission);
  const qMap = new Map(submission.exam.questions.map((q) => [q.id, q]));
  const aMap = new Map(submission.answers.map((a) => [a.questionId, a]));
  const stats = computeSummaryStats(order, qMap, aMap);

  await prisma.submission.update({
    where: { id: submission.id },
    data: {
      status: 'SUBMITTED',
      currentQuestionIndex: order.length,
      questionStartedAt: null,
      questionExpiresAt: null,
      isCurrentLocked: false,
      lockedUntil: null,
      submittedAt: now,
      score: stats.score,
      correctCount: stats.correctCount,
      wrongCount: stats.wrongCount,
      unansweredCount: stats.unansweredCount,
    },
  });

  return loadSubmissionFull(submissionId);
}

/**
 * Đồng bộ các bài thi đang IN_PROGRESS đã quá hạn của 1 đề thi
 * (giúp tự động chốt điểm học sinh đã tắt web bỏ qua >= 5 câu liên tiếp khi GV xem bảng điểm).
 */
export async function syncStaleExamSubmissions(examId) {
  const now = new Date();
  const stale = await prisma.submission.findMany({
    where: {
      examId,
      status: 'IN_PROGRESS',
      questionExpiresAt: { lte: now },
    },
    select: { id: true },
    take: 50,
  });

  if (stale.length === 0) return;

  for (const s of stale) {
    await syncSubmissionTimer(s.id, now).catch(() => {});
  }
}

/**
 * Trả kết quả chi tiết bài làm theo đúng `showResultMode` của giáo viên.
 */
export async function buildSubmissionResultPayload({ submissionId, requester }) {
  const now = new Date();
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      student: { select: { id: true, fullName: true, email: true } },
      exam: {
        include: {
          teacher: { select: { id: true, fullName: true } },
          questions: true,
        },
      },
      answers: true,
      violations: { orderBy: { occurredAt: 'asc' } },
    },
  });

  if (!submission) {
    throw new AppError(404, 'Không tìm thấy bài làm.');
  }

  const isOwnerStudent = requester.id === submission.studentId;
  const isOwnerTeacher = requester.role === 'TEACHER' && requester.id === submission.exam.teacherId;
  const isAdmin = requester.role === 'ADMIN';

  if (!isOwnerStudent && !isOwnerTeacher && !isAdmin) {
    throw new AppError(403, 'Bạn không có quyền xem kết quả bài làm này.');
  }

  if (submission.status === 'IN_PROGRESS') {
    throw new AppError(400, 'Bài thi vẫn đang diễn ra, chưa có kết quả cuối cùng.');
  }

  // Xác định có được hiển thị đáp án đúng & lời giải không
  let canSeeAnswers = true;
  if (requester.role === 'STUDENT') {
    if (submission.exam.showResultMode === 'HIDE_ANSWERS') {
      canSeeAnswers = false;
    } else if (submission.exam.showResultMode === 'AFTER_CLOSE') {
      const closedByStatus = submission.exam.status === 'CLOSED';
      const closedByTime = submission.exam.closeAt && now >= new Date(submission.exam.closeAt);
      canSeeAnswers = Boolean(closedByStatus || closedByTime);
    }
  }

  const order = parseQuestionOrder(submission);
  const qMap = new Map(submission.exam.questions.map((q) => [q.id, q]));
  const aMap = new Map(submission.answers.map((a) => [a.questionId, a]));

  const details = order.map((item, idx) => {
    const q = qMap.get(item.questionId);
    const ans = aMap.get(item.questionId);
    const optionOrder = item.optionOrder || ['A', 'B', 'C', 'D'];
    const displayKeys = ['A', 'B', 'C', 'D'];

    const options = displayKeys.map((dk, i) => {
      const origKey = optionOrder[i];
      return {
        key: dk,
        text: submission.exam.mode === 'PDF' ? `Đáp án ${dk}` : q?.[`option${origKey}`] || '',
      };
    });

    const selectedDisplay = ans?.selectedOption
      ? mapOriginalToDisplay(ans.selectedOption, optionOrder)
      : null;
    const correctDisplay = canSeeAnswers && q ? mapOriginalToDisplay(q.correctOption, optionOrder) : null;

    let outcome = 'UNANSWERED';
    if (ans?.isCorrect) outcome = 'CORRECT';
    else if (ans?.isTimedOut) outcome = 'TIMED_OUT';
    else if (ans?.selectedOption) outcome = 'WRONG_FROZEN';

    return {
      index: idx,
      questionId: item.questionId,
      content: q?.content || `Câu ${idx + 1}`,
      points: q?.points ?? 1,
      options,
      selectedOption: selectedDisplay,
      correctOption: correctDisplay,
      explanation: canSeeAnswers ? q?.explanation || null : null,
      isCorrect: ans?.isCorrect ?? false,
      isTimedOut: ans?.isTimedOut ?? false,
      outcome,
      timeSpentMs: ans?.timeSpentMs ?? null,
    };
  });

  const totalDurationMs =
    submission.submittedAt && submission.startedAt
      ? Math.max(0, new Date(submission.submittedAt).getTime() - new Date(submission.startedAt).getTime())
      : null;

  return {
    canSeeAnswers,
    showResultMode: submission.exam.showResultMode,
    submission: {
      id: submission.id,
      attemptNumber: submission.attemptNumber,
      status: submission.status,
      startedAt: submission.startedAt,
      submittedAt: submission.submittedAt,
      totalDurationMs,
      score: submission.score,
      correctCount: submission.correctCount ?? 0,
      wrongCount: submission.wrongCount ?? 0,
      unansweredCount: submission.unansweredCount ?? 0,
      totalQuestions: submission.totalQuestions,
      violationCount: submission.violationCount,
      student: submission.student,
    },
    exam: {
      id: submission.exam.id,
      title: submission.exam.title,
      examCode: submission.exam.examCode,
      mode: submission.exam.mode,
      perQuestionSeconds: submission.exam.perQuestionSeconds,
      freezeOnWrong: submission.exam.freezeOnWrong,
      showResultMode: submission.exam.showResultMode,
      status: submission.exam.status,
      closeAt: submission.exam.closeAt,
      teacher: submission.exam.teacher,
    },
    violations: submission.violations,
    details,
  };
}
