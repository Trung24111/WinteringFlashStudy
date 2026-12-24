import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { uploadDocMiddleware, uploadPdfMiddleware } from '../middlewares/upload.js';
import { AppError, asyncHandler } from '../middlewares/errorHandler.js';
import { parseQuestionsFromFile, SAMPLE_EXAM_TXT } from '../services/docParserService.js';
import {
  createFileReadStream,
  deleteStoredFile,
  fileExists,
  savePdfBuffer,
} from '../services/storageService.js';
import { getSystemSettings } from '../services/settingsService.js';
import { generateUniqueCode } from '../utils/codes.js';
import { buildCsvWithBom } from '../utils/csv.js';
import { syncStaleExamSubmissions } from '../services/submissionEngine.js';

const router = express.Router();

const questionInputSchema = z.object({
  id: z.string().trim().optional(),
  orderIndex: z.number().int().min(0).optional(),
  content: z.string().trim().min(1, 'Nội dung câu hỏi không được để trống.'),
  optionA: z.string().trim().nullable().optional(),
  optionB: z.string().trim().nullable().optional(),
  optionC: z.string().trim().nullable().optional(),
  optionD: z.string().trim().nullable().optional(),
  correctOption: z.enum(['A', 'B', 'C', 'D']),
  explanation: z.string().trim().nullable().optional(),
  points: z.number().positive().default(1),
});

const createExamSchema = z.object({
  title: z.string().trim().min(2, 'Tiêu đề đề thi tối thiểu 2 ký tự.').max(200),
  description: z.string().trim().max(1000).nullable().optional(),
  mode: z.enum(['STANDARD', 'PDF']).default('STANDARD'),
  pdfStorageKey: z.string().trim().nullable().optional(),
  pdfOriginalName: z.string().trim().nullable().optional(),
  pdfSizeBytes: z.number().int().nonnegative().nullable().optional(),
  classId: z.string().trim().nullable().optional(),
  classIds: z.array(z.string().trim().min(1)).optional(),
  perQuestionSeconds: z.number().int().min(3).max(300).optional(),
  questionLimit: z.number().int().min(1).max(1000).nullable().optional(),
  freezeOnWrong: z.boolean().default(true),
  freezeSeconds: z.number().int().min(1).max(120).nullable().optional(),
  openAt: z.string().datetime().nullable().optional(),
  closeAt: z.string().datetime().nullable().optional(),
  maxAttempts: z.number().int().min(1).max(100).nullable().optional(),
  password: z.string().trim().max(100).nullable().optional(),
  shuffleQuestions: z.boolean().default(false),
  shuffleOptions: z.boolean().default(false),
  antiCheatEnabled: z.boolean().default(false),
  showResultMode: z.enum(['IMMEDIATE', 'AFTER_CLOSE', 'HIDE_ANSWERS']).default('IMMEDIATE'),
  status: z.enum(['DRAFT', 'PUBLISHED', 'CLOSED']).default('PUBLISHED'),
  questions: z.array(questionInputSchema).min(1, 'Đề thi phải có ít nhất 1 câu hỏi.'),
});

const updateExamSchema = createExamSchema.partial().extend({
  clearPassword: z.boolean().optional(),
});

function normalizeAssignedClasses(exam) {
  const map = new Map();
  if (exam.class) {
    map.set(exam.class.id, {
      id: exam.class.id,
      name: exam.class.name,
      joinCode: exam.class.joinCode,
    });
  }
  if (Array.isArray(exam.examClasses)) {
    for (const ec of exam.examClasses) {
      if (ec.class) {
        map.set(ec.class.id, {
          id: ec.class.id,
          name: ec.class.name,
          joinCode: ec.class.joinCode,
        });
      }
    }
  }
  return [...map.values()];
}

function resolveIncomingClassIds(data) {
  if (Array.isArray(data.classIds)) {
    return [...new Set(data.classIds.filter(Boolean))];
  }
  if (data.classId) {
    return [data.classId];
  }
  return [];
}

async function assertExamOwnerOrAdmin(examId, user) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) {
    throw new AppError(404, 'Không tìm thấy đề thi.');
  }
  if (user.role !== 'ADMIN' && exam.teacherId !== user.id) {
    throw new AppError(403, 'Bạn không có quyền chỉnh sửa hoặc xem quản trị đề thi này.');
  }
  return exam;
}

// GET /api/exams/sample-file (tải file đề mẫu .txt để kiểm thử Parser)
router.get(
  '/sample-file',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="de-mau-azota-10s.txt"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(SAMPLE_EXAM_TXT);
  }
);

// POST /api/exams/parse-file (nhận .docx / .txt, tách câu hỏi tại Backend)
router.post(
  '/parse-file',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  uploadDocMiddleware,
  asyncHandler(async (req, res) => {
    const parsed = await parseQuestionsFromFile(req.file);
    res.json({
      message: `Đã tách thành công ${parsed.totalParsed} câu hỏi.`,
      ...parsed,
    });
  })
);

// POST /api/exams/upload-pdf (lưu file PDF UUID vào server/uploads/)
router.post(
  '/upload-pdf',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  uploadPdfMiddleware,
  asyncHandler(async (req, res) => {
    const saved = await savePdfBuffer(req.file.buffer);
    res.status(201).json({
      message: 'Tải lên tệp PDF thành công.',
      pdfStorageKey: saved.storageKey,
      pdfOriginalName: req.file.originalname,
      pdfSizeBytes: saved.sizeBytes,
    });
  })
);

// GET /api/exams/lookup/:examCode (Học sinh/GV tra cứu đề bằng mã đề trước khi vào phòng thi)
router.get(
  '/lookup/:examCode',
  authenticate,
  asyncHandler(async (req, res) => {
    const code = (req.params.examCode || '').trim().toUpperCase();
    const exam = await prisma.exam.findUnique({
      where: { examCode: code },
      include: {
        teacher: { select: { id: true, fullName: true } },
        class: { select: { id: true, name: true } },
        _count: { select: { questions: true } },
      },
    });

    if (!exam) {
      throw new AppError(404, 'Không tìm thấy đề thi với mã này.');
    }

    if (req.user.role === 'STUDENT' && exam.status !== 'PUBLISHED') {
      throw new AppError(403, 'Đề thi này hiện chưa mở hoặc đã đóng.');
    }

    let attemptsUsed = 0;
    let activeSubmissionId = null;

    if (req.user.role === 'STUDENT') {
      const mySubs = await prisma.submission.findMany({
        where: { examId: exam.id, studentId: req.user.id },
        orderBy: { startedAt: 'desc' },
        select: { id: true, status: true },
      });
      attemptsUsed = mySubs.length;
      const inProgress = mySubs.find((s) => s.status === 'IN_PROGRESS');
      activeSubmissionId = inProgress?.id || null;
    }

    res.json({
      exam: {
        id: exam.id,
        title: exam.title,
        description: exam.description,
        examCode: exam.examCode,
        mode: exam.mode,
        perQuestionSeconds: exam.perQuestionSeconds,
        questionLimit: exam.questionLimit,
        freezeOnWrong: exam.freezeOnWrong,
        freezeSeconds: exam.freezeSeconds,
        openAt: exam.openAt,
        closeAt: exam.closeAt,
        maxAttempts: exam.maxAttempts,
        hasPassword: Boolean(exam.passwordHash),
        shuffleQuestions: exam.shuffleQuestions,
        shuffleOptions: exam.shuffleOptions,
        antiCheatEnabled: exam.antiCheatEnabled,
        showResultMode: exam.showResultMode,
        status: exam.status,
        teacher: exam.teacher,
        class: exam.class,
        totalQuestions: exam._count.questions,
        attemptsUsed,
        activeSubmissionId,
      },
    });
  })
);

// GET /api/exams
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.user.role === 'TEACHER') {
      const exams = await prisma.exam.findMany({
        where: { teacherId: req.user.id },
        orderBy: { createdAt: 'desc' },
        include: {
          class: { select: { id: true, name: true, joinCode: true } },
          examClasses: { include: { class: { select: { id: true, name: true, joinCode: true } } } },
          _count: { select: { questions: true, submissions: true } },
        },
      });
      return res.json({
        exams: exams.map(({ passwordHash, examClasses, ...rest }) => ({
          ...rest,
          assignedClasses: normalizeAssignedClasses({ ...rest, examClasses }),
          hasPassword: Boolean(passwordHash),
        })),
      });
    }

    if (req.user.role === 'STUDENT') {
      const memberships = await prisma.classMember.findMany({
        where: { studentId: req.user.id },
        select: { classId: true },
      });
      const classIds = memberships.map((m) => m.classId);

      const exams =
        classIds.length > 0
          ? await prisma.exam.findMany({
              where: {
                status: 'PUBLISHED',
                OR: [
                  { classId: { in: classIds } },
                  { examClasses: { some: { classId: { in: classIds } } } },
                ],
              },
              orderBy: { createdAt: 'desc' },
              include: {
                class: { select: { id: true, name: true, joinCode: true } },
                examClasses: { include: { class: { select: { id: true, name: true, joinCode: true } } } },
                teacher: { select: { id: true, fullName: true } },
                _count: { select: { questions: true } },
              },
            })
          : [];

      return res.json({
        exams: exams.map(({ passwordHash, examClasses, ...rest }) => ({
          ...rest,
          assignedClasses: normalizeAssignedClasses({ ...rest, examClasses }),
          hasPassword: Boolean(passwordHash),
        })),
      });
    }

    // ADMIN
    const exams = await prisma.exam.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        teacher: { select: { id: true, fullName: true, email: true } },
        class: { select: { id: true, name: true, joinCode: true } },
        examClasses: { include: { class: { select: { id: true, name: true, joinCode: true } } } },
        _count: { select: { questions: true, submissions: true } },
      },
    });
    return res.json({
      exams: exams.map(({ passwordHash, examClasses, ...rest }) => ({
        ...rest,
        assignedClasses: normalizeAssignedClasses({ ...rest, examClasses }),
        hasPassword: Boolean(passwordHash),
      })),
    });
  })
);

// POST /api/exams
router.post(
  '/',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const data = createExamSchema.parse(req.body);
    const settings = await getSystemSettings();

    if (data.mode === 'PDF') {
      if (!data.pdfStorageKey) {
        throw new AppError(400, 'Đề thi chế độ PDF bắt buộc phải tải lên tệp PDF trước.');
      }
      const exists = await fileExists(data.pdfStorageKey);
      if (!exists) {
        throw new AppError(400, 'Tệp PDF đã tải lên không còn tồn tại trên máy chủ.');
      }
    }

    const targetClassIds = resolveIncomingClassIds(data);
    if (targetClassIds.length > 0) {
      const foundClasses = await prisma.class.findMany({
        where: { id: { in: targetClassIds } },
        select: { id: true, teacherId: true },
      });
      if (foundClasses.length !== targetClassIds.length) {
        throw new AppError(404, 'Một hoặc nhiều lớp học được chọn không tồn tại.');
      }
      if (req.user.role !== 'ADMIN' && foundClasses.some((c) => c.teacherId !== req.user.id)) {
        throw new AppError(403, 'Bạn chỉ có thể giao đề cho các lớp do mình quản lý.');
      }
    }

    const examCode = await generateUniqueCode(
      async (code) => Boolean(await prisma.exam.findUnique({ where: { examCode: code } })),
      6,
      'EX'
    );

    const passwordHash =
      data.password && data.password.length > 0 ? await bcrypt.hash(data.password, 10) : null;

    const created = await prisma.exam.create({
      data: {
        title: data.title,
        description: data.description || null,
        examCode,
        mode: data.mode,
        pdfStorageKey: data.mode === 'PDF' ? data.pdfStorageKey : null,
        pdfOriginalName: data.mode === 'PDF' ? data.pdfOriginalName || null : null,
        pdfSizeBytes: data.mode === 'PDF' ? data.pdfSizeBytes || null : null,
        teacherId: req.user.id,
        classId: targetClassIds[0] || null,
        examClasses:
          targetClassIds.length > 0
            ? {
                create: targetClassIds.map((cid) => ({ classId: cid })),
              }
            : undefined,
        perQuestionSeconds: data.perQuestionSeconds ?? settings.defaultPerQuestionSeconds ?? 10,
        questionLimit: data.questionLimit ?? null,
        freezeOnWrong: data.freezeOnWrong,
        freezeSeconds: data.freezeOnWrong ? (data.freezeSeconds ?? null) : null,
        openAt: data.openAt ? new Date(data.openAt) : null,
        closeAt: data.closeAt ? new Date(data.closeAt) : null,
        maxAttempts: data.maxAttempts ?? null,
        passwordHash,
        shuffleQuestions: data.mode === 'STANDARD' ? data.shuffleQuestions : false,
        shuffleOptions: data.mode === 'STANDARD' ? data.shuffleOptions : false,
        antiCheatEnabled: data.antiCheatEnabled,
        showResultMode: data.showResultMode,
        status: data.status,
        questions: {
          create: data.questions.map((q, idx) => ({
            orderIndex: idx,
            content: q.content || `Câu ${idx + 1}`,
            optionA: data.mode === 'PDF' ? null : q.optionA || '',
            optionB: data.mode === 'PDF' ? null : q.optionB || '',
            optionC: data.mode === 'PDF' ? null : q.optionC || '',
            optionD: data.mode === 'PDF' ? null : q.optionD || '',
            correctOption: q.correctOption,
            explanation: q.explanation || null,
            points: q.points ?? 1,
          })),
        },
      },
      include: {
        questions: { orderBy: { orderIndex: 'asc' } },
        class: { select: { id: true, name: true, joinCode: true } },
        examClasses: { include: { class: { select: { id: true, name: true, joinCode: true } } } },
      },
    });

    const { passwordHash: _ph, examClasses: _ec, ...safeExam } = created;
    res.status(201).json({
      message: 'Tạo đề thi thành công.',
      exam: {
        ...safeExam,
        assignedClasses: normalizeAssignedClasses(created),
        hasPassword: Boolean(_ph),
      },
    });
  })
);

// GET /api/exams/:id (chỉ Teacher sở hữu hoặc Admin xem full đáp án để chỉnh sửa)
router.get(
  '/:id',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    await assertExamOwnerOrAdmin(req.params.id, req.user);

    const exam = await prisma.exam.findUnique({
      where: { id: req.params.id },
      include: {
        class: { select: { id: true, name: true, joinCode: true } },
        examClasses: { include: { class: { select: { id: true, name: true, joinCode: true } } } },
        questions: { orderBy: { orderIndex: 'asc' } },
        _count: { select: { submissions: true } },
      },
    });

    const { passwordHash, examClasses, ...safeExam } = exam;
    res.json({
      exam: {
        ...safeExam,
        assignedClasses: normalizeAssignedClasses({ ...safeExam, examClasses }),
        hasPassword: Boolean(passwordHash),
      },
    });
  })
);

// PATCH /api/exams/:id
router.patch(
  '/:id',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const existing = await assertExamOwnerOrAdmin(req.params.id, req.user);
    const data = updateExamSchema.parse(req.body);

    const updatePayload = {};
    if (data.title !== undefined) updatePayload.title = data.title;
    if (data.description !== undefined) updatePayload.description = data.description;

    let shouldSyncClasses = false;
    let targetClassIds = [];
    if (data.classIds !== undefined) {
      shouldSyncClasses = true;
      targetClassIds = [...new Set(data.classIds.filter(Boolean))];
      updatePayload.classId = targetClassIds[0] || null;
    } else if (data.classId !== undefined) {
      shouldSyncClasses = true;
      targetClassIds = data.classId ? [data.classId] : [];
      updatePayload.classId = data.classId || null;
    }

    if (shouldSyncClasses && targetClassIds.length > 0) {
      const foundClasses = await prisma.class.findMany({
        where: { id: { in: targetClassIds } },
        select: { id: true, teacherId: true },
      });
      if (foundClasses.length !== targetClassIds.length) {
        throw new AppError(404, 'Một hoặc nhiều lớp học được chọn không tồn tại.');
      }
      if (req.user.role !== 'ADMIN' && foundClasses.some((c) => c.teacherId !== req.user.id)) {
        throw new AppError(403, 'Bạn chỉ có thể giao đề cho các lớp do mình quản lý.');
      }
    }
    if (data.perQuestionSeconds !== undefined) updatePayload.perQuestionSeconds = data.perQuestionSeconds;
    if (data.questionLimit !== undefined) updatePayload.questionLimit = data.questionLimit;
    if (data.freezeOnWrong !== undefined) updatePayload.freezeOnWrong = data.freezeOnWrong;
    if (data.freezeSeconds !== undefined) updatePayload.freezeSeconds = data.freezeSeconds;
    if (data.openAt !== undefined) updatePayload.openAt = data.openAt ? new Date(data.openAt) : null;
    if (data.closeAt !== undefined) updatePayload.closeAt = data.closeAt ? new Date(data.closeAt) : null;
    if (data.maxAttempts !== undefined) updatePayload.maxAttempts = data.maxAttempts;
    if (data.shuffleQuestions !== undefined) updatePayload.shuffleQuestions = data.shuffleQuestions;
    if (data.shuffleOptions !== undefined) updatePayload.shuffleOptions = data.shuffleOptions;
    if (data.antiCheatEnabled !== undefined) updatePayload.antiCheatEnabled = data.antiCheatEnabled;
    if (data.showResultMode !== undefined) updatePayload.showResultMode = data.showResultMode;
    if (data.status !== undefined) updatePayload.status = data.status;

    if (data.clearPassword) {
      updatePayload.passwordHash = null;
    } else if (typeof data.password === 'string' && data.password.trim().length > 0) {
      updatePayload.passwordHash = await bcrypt.hash(data.password.trim(), 10);
    }

    if (data.pdfStorageKey && data.pdfStorageKey !== existing.pdfStorageKey) {
      const exists = await fileExists(data.pdfStorageKey);
      if (!exists) throw new AppError(400, 'Tệp PDF mới không tồn tại trên máy chủ.');
      updatePayload.pdfStorageKey = data.pdfStorageKey;
      updatePayload.pdfOriginalName = data.pdfOriginalName || null;
      updatePayload.pdfSizeBytes = data.pdfSizeBytes || null;
    }

    await prisma.$transaction(
      async (tx) => {
        await tx.exam.update({
          where: { id: existing.id },
          data: updatePayload,
        });

        if (shouldSyncClasses) {
          await tx.examClass.deleteMany({ where: { examId: existing.id } });
          if (targetClassIds.length > 0) {
            await tx.examClass.createMany({
              data: targetClassIds.map((cid) => ({ examId: existing.id, classId: cid })),
            });
          }
        }

      if (data.questions) {
        const existingQs = await tx.question.findMany({
          where: { examId: existing.id },
        });
        const existingById = new Map(existingQs.map((q) => [q.id, q]));
        const incomingIds = new Set(
          data.questions.filter((q) => q.id && existingById.has(q.id)).map((q) => q.id)
        );

        // Xóa các câu đã bị giáo viên xóa khỏi đề
        const toDeleteIds = existingQs.map((q) => q.id).filter((qid) => !incomingIds.has(qid));
        if (toDeleteIds.length > 0) {
          await tx.question.deleteMany({ where: { id: { in: toDeleteIds } } });
        }

        // Chỉ cập nhật những câu thực sự bị thay đổi (tối ưu cực mạnh cho đề 400-500 câu!)
        const toUpdate = [];
        const toCreate = [];

        for (let idx = 0; idx < data.questions.length; idx++) {
          const q = data.questions[idx];
          const qData = {
            orderIndex: idx,
            content: q.content || `Câu ${idx + 1}`,
            optionA: existing.mode === 'PDF' ? null : q.optionA || '',
            optionB: existing.mode === 'PDF' ? null : q.optionB || '',
            optionC: existing.mode === 'PDF' ? null : q.optionC || '',
            optionD: existing.mode === 'PDF' ? null : q.optionD || '',
            correctOption: q.correctOption,
            explanation: q.explanation || null,
            points: q.points ?? 1,
          };

          const old = q.id ? existingById.get(q.id) : null;
          if (old) {
            const changed =
              old.orderIndex !== qData.orderIndex ||
              old.content !== qData.content ||
              (old.optionA ?? null) !== qData.optionA ||
              (old.optionB ?? null) !== qData.optionB ||
              (old.optionC ?? null) !== qData.optionC ||
              (old.optionD ?? null) !== qData.optionD ||
              old.correctOption !== qData.correctOption ||
              (old.explanation ?? null) !== qData.explanation ||
              old.points !== qData.points;
            if (changed) {
              toUpdate.push({ id: old.id, data: qData });
            }
          } else {
            toCreate.push({ examId: existing.id, ...qData });
          }
        }

        if (toUpdate.length > 0) {
          const orderChanged = toUpdate.some((u) => existingById.get(u.id).orderIndex !== u.data.orderIndex);
          if (orderChanged) {
            await tx.question.updateMany({
              where: { id: { in: toUpdate.map((u) => u.id) } },
              data: { orderIndex: { increment: 100000 } },
            });
          }
          for (let i = 0; i < toUpdate.length; i += 25) {
            const chunk = toUpdate.slice(i, i + 25);
            await Promise.all(chunk.map((u) => tx.question.update({ where: { id: u.id }, data: u.data })));
          }
        }

        if (toCreate.length > 0) {
          await tx.question.createMany({ data: toCreate });
        }
      }
    },
    { timeout: 30000 }
  );

    const refreshed = await prisma.exam.findUnique({
      where: { id: existing.id },
      include: {
        questions: { orderBy: { orderIndex: 'asc' } },
        class: { select: { id: true, name: true, joinCode: true } },
        examClasses: { include: { class: { select: { id: true, name: true, joinCode: true } } } },
      },
    });

    const { passwordHash, examClasses, ...safeExam } = refreshed;
    res.json({
      message: 'Cập nhật đề thi thành công.',
      exam: {
        ...safeExam,
        assignedClasses: normalizeAssignedClasses({ ...safeExam, examClasses }),
        hasPassword: Boolean(passwordHash),
      },
    });
  })
);

// DELETE /api/exams/:id
router.delete(
  '/:id',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const existing = await assertExamOwnerOrAdmin(req.params.id, req.user);
    await prisma.exam.delete({ where: { id: existing.id } });

    if (existing.pdfStorageKey) {
      await deleteStoredFile(existing.pdfStorageKey).catch(() => {});
    }

    res.json({ message: 'Đã xóa đề thi.' });
  })
);

// GET /api/exams/:id/pdf (Stream PDF bảo mật, không public /uploads)
router.get(
  '/:id/pdf',
  authenticate,
  asyncHandler(async (req, res) => {
    const exam = await prisma.exam.findUnique({ where: { id: req.params.id } });
    if (!exam || !exam.pdfStorageKey) {
      throw new AppError(404, 'Đề thi không có tệp PDF đính kèm.');
    }

    // Kiểm tra quyền xem PDF: Admin, Giáo viên sở hữu, hoặc Học sinh đang có bài làm / đề PUBLISHED
    if (req.user.role === 'TEACHER' && exam.teacherId !== req.user.id) {
      throw new AppError(403, 'Bạn không có quyền truy cập tệp PDF của đề thi này.');
    }

    if (req.user.role === 'STUDENT') {
      const hasSubmission = await prisma.submission.findFirst({
        where: { examId: exam.id, studentId: req.user.id },
        select: { id: true },
      });
      if (!hasSubmission && exam.status !== 'PUBLISHED') {
        throw new AppError(403, 'Bạn không có quyền xem tệp PDF của đề thi này.');
      }
    }

    const stream = createFileReadStream(exam.pdfStorageKey);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(exam.pdfOriginalName || 'exam.pdf')}"`);
    stream.pipe(res);
  })
);

// GET /api/exams/:id/submissions (Bảng điểm chi tiết + ViolationLogs)
router.get(
  '/:id/submissions',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const exam = await assertExamOwnerOrAdmin(req.params.id, req.user);
    await syncStaleExamSubmissions(exam.id);

    const search = (req.query.search || '').trim().toLowerCase();
    const status = req.query.status;
    const sortBy = req.query.sortBy || 'startedAt';
    const sortDir = req.query.sortDir === 'asc' ? 'asc' : 'desc';

    const orderBy =
      sortBy === 'score'
        ? { score: sortDir }
        : sortBy === 'violationCount'
          ? { violationCount: sortDir }
          : { startedAt: sortDir };

    const submissions = await prisma.submission.findMany({
      where: {
        examId: exam.id,
        ...(status && ['IN_PROGRESS', 'SUBMITTED', 'TIMED_OUT'].includes(status) ? { status } : {}),
      },
      orderBy,
      include: {
        student: { select: { id: true, fullName: true, email: true } },
        violations: { orderBy: { occurredAt: 'asc' } },
      },
    });

    const filtered = search
      ? submissions.filter(
          (s) =>
            s.student.fullName.toLowerCase().includes(search) ||
            s.student.email.toLowerCase().includes(search)
        )
      : submissions;

    const enriched = filtered.map((s) => ({
      ...s,
      totalDurationMs:
        s.submittedAt && s.startedAt
          ? Math.max(0, new Date(s.submittedAt).getTime() - new Date(s.startedAt).getTime())
          : null,
    }));

    const completed = enriched.filter((s) => s.status !== 'IN_PROGRESS' && s.score !== null);
    const avgScore =
      completed.length > 0
        ? Number((completed.reduce((sum, s) => sum + s.score, 0) / completed.length).toFixed(2))
        : null;

    res.json({
      exam: {
        id: exam.id,
        title: exam.title,
        examCode: exam.examCode,
        mode: exam.mode,
        perQuestionSeconds: exam.perQuestionSeconds,
        questionLimit: exam.questionLimit,
        freezeOnWrong: exam.freezeOnWrong,
        freezeSeconds: exam.freezeSeconds,
        status: exam.status,
      },
      summary: {
        totalSubmissions: enriched.length,
        completedCount: completed.length,
        averageScore: avgScore,
        highestScore: completed.length > 0 ? Math.max(...completed.map((s) => s.score)) : null,
        totalViolations: enriched.reduce((sum, s) => sum + s.violationCount, 0),
      },
      submissions: enriched,
    });
  })
);

// GET /api/exams/:id/export-csv (Xuất CSV có UTF-8 BOM \uFEFF)
router.get(
  '/:id/export-csv',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const exam = await assertExamOwnerOrAdmin(req.params.id, req.user);
    await syncStaleExamSubmissions(exam.id);

    const submissions = await prisma.submission.findMany({
      where: { examId: exam.id },
      orderBy: [{ score: 'desc' }, { startedAt: 'asc' }],
      include: {
        student: { select: { fullName: true, email: true } },
      },
    });

    const headers = [
      'STT',
      'Họ tên học sinh',
      'Email',
      'Lượt làm',
      'Trạng thái',
      'Điểm (thang 10)',
      'Số câu đúng',
      'Số câu sai (đóng băng)',
      'Hết giờ / Chưa làm',
      'Tổng số câu',
      'Thời gian làm (giây)',
      'Số lần vi phạm',
      'Bắt đầu lúc',
      'Nộp bài lúc',
    ];

    const rows = submissions.map((s, idx) => {
      const durationSec =
        s.submittedAt && s.startedAt
          ? Math.round((new Date(s.submittedAt).getTime() - new Date(s.startedAt).getTime()) / 1000)
          : '';
      return [
        idx + 1,
        s.student.fullName,
        s.student.email,
        s.attemptNumber,
        s.status,
        s.score ?? '',
        s.correctCount ?? 0,
        s.wrongCount ?? 0,
        s.unansweredCount ?? 0,
        s.totalQuestions,
        durationSec,
        s.violationCount,
        s.startedAt ? new Date(s.startedAt).toLocaleString('vi-VN') : '',
        s.submittedAt ? new Date(s.submittedAt).toLocaleString('vi-VN') : '',
      ];
    });

    const csv = buildCsvWithBom(headers, rows);
    const filename = `bang-diem-${exam.examCode}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(csv);
  })
);

export default router;
