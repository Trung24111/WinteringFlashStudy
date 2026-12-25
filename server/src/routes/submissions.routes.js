import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { AppError, asyncHandler } from '../middlewares/errorHandler.js';
import { buildQuestionOrder } from '../utils/shuffle.js';
import {
  buildActiveSubmissionPayload,
  buildSubmissionResultPayload,
  handleAdvanceQuestion,
  handleFinishSubmissionEarly,
  handleSubmitAnswer,
  syncSubmissionTimer,
} from '../services/submissionEngine.js';

const router = express.Router();

const startExamSchema = z.object({
  password: z.string().optional(),
  questionCount: z.number().int().min(1).max(1000).nullable().optional(),
});

const answerSchema = z.object({
  selectedOption: z.enum(['A', 'B', 'C', 'D']),
});

const violationSchema = z.object({
  type: z.enum(['TAB_HIDDEN', 'WINDOW_BLUR']),
  note: z.string().trim().max(300).optional(),
});

// POST /api/exams/:id/start
router.post(
  '/exams/:id/start',
  authenticate,
  authorize('STUDENT'),
  asyncHandler(async (req, res) => {
    const { password, questionCount } = startExamSchema.parse(req.body || {});
    const exam = await prisma.exam.findUnique({
      where: { id: req.params.id },
      include: {
        questions: { orderBy: { orderIndex: 'asc' } },
      },
    });

    if (!exam) {
      throw new AppError(404, 'Không tìm thấy đề thi.');
    }

    if (exam.status !== 'PUBLISHED') {
      throw new AppError(403, 'Đề thi hiện không ở trạng thái mở.');
    }

    if (exam.questions.length === 0) {
      throw new AppError(400, 'Đề thi chưa có câu hỏi nào.');
    }

    const now = new Date();
    if (exam.openAt && now < new Date(exam.openAt)) {
      throw new AppError(403, 'Đề thi chưa đến giờ mở.');
    }
    if (exam.closeAt && now > new Date(exam.closeAt)) {
      throw new AppError(403, 'Đề thi đã hết thời hạn làm bài.');
    }

    // Kiểm tra xem có bài làm IN_PROGRESS đang dở không -> sync timer trước
    const existingSubs = await prisma.submission.findMany({
      where: { examId: exam.id, studentId: req.user.id },
      orderBy: { attemptNumber: 'desc' },
      include: {
        answers: {
          select: {
            questionId: true,
            isCorrect: true,
            isTimedOut: true,
            selectedOption: true,
          },
        },
      },
    });

    const activeSub = existingSubs.find((s) => s.status === 'IN_PROGRESS');
    if (activeSub) {
      const synced = await syncSubmissionTimer(activeSub.id, now);
      if (synced.status === 'IN_PROGRESS') {
        return res.json({
          resumed: true,
          ...buildActiveSubmissionPayload(synced, now),
        });
      }
    }

    // Kiểm tra mật khẩu phòng thi (nếu có)
    if (exam.passwordHash) {
      if (!password) {
        throw new AppError(403, 'Đề thi yêu cầu mật khẩu phòng thi.', { requiresPassword: true });
      }
      const ok = await bcrypt.compare(password, exam.passwordHash);
      if (!ok) {
        throw new AppError(403, 'Mật khẩu phòng thi không chính xác.', { requiresPassword: true });
      }
    }

    // Kiểm tra giới hạn số lượt làm
    const attemptsUsed = existingSubs.length;
    if (exam.maxAttempts !== null && attemptsUsed >= exam.maxAttempts) {
      throw new AppError(403, `Bạn đã hết số lượt làm bài cho phép (${exam.maxAttempts} lượt).`);
    }

    // Xác định số câu bốc cho lượt thi:
    // - Nếu giáo viên cài cứng exam.questionLimit -> luôn dùng số câu giáo viên quy định
    // - Nếu giáo viên để trống -> cho phép học sinh chọn số câu muốn bốc (mặc định tất cả)
    const effectiveLimit =
      exam.questionLimit && exam.questionLimit > 0
        ? Math.min(exam.questionLimit, exam.questions.length)
        : questionCount && questionCount > 0
          ? Math.min(questionCount, exam.questions.length)
          : null;

    // Phân tích lịch sử các lần làm trước của học sinh để ưu tiên đưa câu SAI & CHƯA LÀM vào lượt thi mới
    // Duyệt từ cũ -> mới để trạng thái gần nhất của mỗi câu quyết định xem học sinh đã sửa đúng hay vẫn còn sai
    const completedSubsChrono = [...existingSubs]
      .filter((s) => s.status !== 'IN_PROGRESS')
      .reverse();

    let adaptivePriority = null;
    if (completedSubsChrono.length > 0) {
      const latestOutcomeByQuestionId = new Map(); // 'CORRECT' | 'WRONG_OR_TIMEOUT'
      for (const sub of completedSubsChrono) {
        for (const ans of sub.answers || []) {
          if (ans.isCorrect === true) {
            latestOutcomeByQuestionId.set(ans.questionId, 'CORRECT');
          } else {
            // Sai (đóng băng) hoặc hết giờ chưa chọn -> đưa vào nhóm cần ôn lại
            latestOutcomeByQuestionId.set(ans.questionId, 'WRONG_OR_TIMEOUT');
          }
        }
      }

      const wrongOrTimedOutIds = new Set();
      const unseenIds = new Set();

      for (const q of exam.questions) {
        const outcome = latestOutcomeByQuestionId.get(q.id);
        if (!outcome) {
          unseenIds.add(q.id);
        } else if (outcome === 'WRONG_OR_TIMEOUT') {
          wrongOrTimedOutIds.add(q.id);
        }
      }

      adaptivePriority = { wrongOrTimedOutIds, unseenIds };
    }

    // Khởi tạo thứ tự câu hỏi & đáp án cố định trong questionOrderJson để F5 không bị đảo lại
    const order = buildQuestionOrder(exam.questions, {
      shuffleQuestions: exam.shuffleQuestions,
      shuffleOptions: exam.shuffleOptions,
      mode: exam.mode,
      questionLimit: effectiveLimit,
      adaptivePriority,
    });

    const perQMs = (exam.perQuestionSeconds || 10) * 1000;
    const questionExpiresAt = new Date(now.getTime() + perQMs);

    const created = await prisma.submission.create({
      data: {
        examId: exam.id,
        studentId: req.user.id,
        attemptNumber: attemptsUsed + 1,
        status: 'IN_PROGRESS',
        questionOrderJson: JSON.stringify(order),
        currentQuestionIndex: 0,
        questionStartedAt: now,
        questionExpiresAt,
        isCurrentLocked: false,
        lockedUntil: null,
        startedAt: now,
        totalQuestions: order.length,
        correctCount: 0,
        wrongCount: 0,
        unansweredCount: 0,
        violationCount: 0,
      },
      include: {
        exam: { include: { questions: true } },
        answers: true,
      },
    });

    res.status(201).json({
      resumed: false,
      ...buildActiveSubmissionPayload(created, now),
    });
  })
);

// GET /api/submissions/my
router.get(
  '/submissions/my',
  authenticate,
  authorize('STUDENT'),
  asyncHandler(async (req, res) => {
    const submissions = await prisma.submission.findMany({
      where: { studentId: req.user.id },
      orderBy: { startedAt: 'desc' },
      include: {
        exam: {
          select: {
            id: true,
            title: true,
            examCode: true,
            mode: true,
            perQuestionSeconds: true,
            showResultMode: true,
          },
        },
      },
    });

    res.json({ submissions });
  })
);

// GET /api/submissions/:id (Lấy trạng thái câu hỏi hiện tại + sync timer chống F5/tắt tab)
router.get(
  '/submissions/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const now = new Date();
    const synced = await syncSubmissionTimer(req.params.id, now);

    if (req.user.role === 'STUDENT' && synced.studentId !== req.user.id) {
      throw new AppError(403, 'Bạn không có quyền truy cập bài làm này.');
    }
    if (req.user.role === 'TEACHER' && synced.exam.teacherId !== req.user.id) {
      throw new AppError(403, 'Bạn không có quyền truy cập bài làm này.');
    }

    res.json(buildActiveSubmissionPayload(synced, now));
  })
);

// POST /api/submissions/:id/answer
router.post(
  '/submissions/:id/answer',
  authenticate,
  authorize('STUDENT'),
  asyncHandler(async (req, res) => {
    const { selectedOption } = answerSchema.parse(req.body);
    const result = await handleSubmitAnswer({
      submissionId: req.params.id,
      studentId: req.user.id,
      selectedOption,
    });
    res.json(result);
  })
);

// POST /api/submissions/:id/advance
router.post(
  '/submissions/:id/advance',
  authenticate,
  authorize('STUDENT'),
  asyncHandler(async (req, res) => {
    const result = await handleAdvanceQuestion({
      submissionId: req.params.id,
      studentId: req.user.id,
    });
    res.json(result);
  })
);

// POST /api/submissions/:id/violation
router.post(
  '/submissions/:id/violation',
  authenticate,
  authorize('STUDENT'),
  asyncHandler(async (req, res) => {
    const data = violationSchema.parse(req.body);

    const submission = await prisma.submission.findUnique({
      where: { id: req.params.id },
      include: { exam: { select: { antiCheatEnabled: true } } },
    });

    if (!submission) {
      throw new AppError(404, 'Không tìm thấy bài làm.');
    }
    if (submission.studentId !== req.user.id) {
      throw new AppError(403, 'Bạn không có quyền ghi nhận trên bài làm này.');
    }
    if (submission.status !== 'IN_PROGRESS') {
      return res.json({ recorded: false, violationCount: submission.violationCount });
    }

    const [, updated] = await prisma.$transaction([
      prisma.violationLog.create({
        data: {
          submissionId: submission.id,
          type: data.type,
          note: data.note || null,
        },
      }),
      prisma.submission.update({
        where: { id: submission.id },
        data: { violationCount: { increment: 1 } },
      }),
    ]);

    res.status(201).json({
      recorded: true,
      violationCount: updated.violationCount,
    });
  })
);

// POST /api/submissions/:id/finish (Kết thúc sớm bài thi)
router.post(
  '/submissions/:id/finish',
  authenticate,
  authorize('STUDENT'),
  asyncHandler(async (req, res) => {
    const finished = await handleFinishSubmissionEarly({
      submissionId: req.params.id,
      studentId: req.user.id,
    });

    res.json({
      message: 'Đã nộp bài thành công.',
      submissionId: finished.id,
      status: finished.status,
      score: finished.score,
    });
  })
);

// GET /api/submissions/:id/result
router.get(
  '/submissions/:id/result',
  authenticate,
  asyncHandler(async (req, res) => {
    const payload = await buildSubmissionResultPayload({
      submissionId: req.params.id,
      requester: req.user,
    });
    res.json(payload);
  })
);

export default router;
