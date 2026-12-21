import express from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { AppError, asyncHandler } from '../middlewares/errorHandler.js';
import { generateUniqueCode } from '../utils/codes.js';

const router = express.Router();

const createClassSchema = z.object({
  name: z.string().trim().min(2, 'Tên lớp phải có ít nhất 2 ký tự.').max(150),
  description: z.string().trim().max(500).optional().nullable(),
});

const updateClassSchema = z.object({
  name: z.string().trim().min(2, 'Tên lớp phải có ít nhất 2 ký tự.').max(150).optional(),
  description: z.string().trim().max(500).optional().nullable(),
});

const joinClassSchema = z.object({
  joinCode: z.string().trim().min(3, 'Vui lòng nhập mã lớp hợp lệ.').max(30),
});

async function assertClassOwnershipOrAdmin(classId, user) {
  const cls = await prisma.class.findUnique({ where: { id: classId } });
  if (!cls) {
    throw new AppError(404, 'Không tìm thấy lớp học.');
  }
  if (user.role !== 'ADMIN' && cls.teacherId !== user.id) {
    throw new AppError(403, 'Bạn không có quyền quản lý lớp học này.');
  }
  return cls;
}

function withAccurateExamCount(cls) {
  const uniqueIds = new Set([
    ...(cls.exams || []).map((e) => e.id),
    ...(cls.examClasses || []).map((ec) => ec.examId),
  ]);
  const { exams: _e, examClasses: _ec, ...rest } = cls;
  return {
    ...rest,
    _count: {
      ...cls._count,
      exams: uniqueIds.size,
    },
  };
}

// GET /api/classes
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.user.role === 'TEACHER') {
      const classes = await prisma.class.findMany({
        where: { teacherId: req.user.id },
        orderBy: { createdAt: 'desc' },
        include: {
          exams: { select: { id: true } },
          examClasses: { select: { examId: true } },
          _count: { select: { members: true } },
        },
      });
      return res.json({ classes: classes.map(withAccurateExamCount) });
    }

    if (req.user.role === 'STUDENT') {
      const memberships = await prisma.classMember.findMany({
        where: { studentId: req.user.id },
        orderBy: { joinedAt: 'desc' },
        include: {
          class: {
            include: {
              teacher: { select: { id: true, fullName: true, email: true } },
              exams: { where: { status: 'PUBLISHED' }, select: { id: true } },
              examClasses: { where: { exam: { status: 'PUBLISHED' } }, select: { examId: true } },
              _count: { select: { members: true } },
            },
          },
        },
      });
      return res.json({
        classes: memberships.map((m) => ({
          ...withAccurateExamCount(m.class),
          joinedAt: m.joinedAt,
        })),
      });
    }

    // ADMIN
    const classes = await prisma.class.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        teacher: { select: { id: true, fullName: true, email: true } },
        exams: { select: { id: true } },
        examClasses: { select: { examId: true } },
        _count: { select: { members: true } },
      },
    });
    return res.json({ classes: classes.map(withAccurateExamCount) });
  })
);

// POST /api/classes
router.post(
  '/',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const data = createClassSchema.parse(req.body);

    const joinCode = await generateUniqueCode(
      async (code) => Boolean(await prisma.class.findUnique({ where: { joinCode: code } })),
      6,
      'CLS'
    );

    const created = await prisma.class.create({
      data: {
        name: data.name,
        description: data.description || null,
        joinCode,
        teacherId: req.user.id,
      },
      include: {
        _count: { select: { members: true, exams: true } },
      },
    });

    res.status(201).json({
      message: 'Tạo lớp học thành công.',
      class: created,
    });
  })
);

// POST /api/classes/join
router.post(
  '/join',
  authenticate,
  authorize('STUDENT'),
  asyncHandler(async (req, res) => {
    const { joinCode } = joinClassSchema.parse(req.body);
    const normalizedCode = joinCode.toUpperCase();

    const cls = await prisma.class.findUnique({
      where: { joinCode: normalizedCode },
      include: {
        teacher: { select: { id: true, fullName: true } },
      },
    });

    if (!cls) {
      throw new AppError(404, 'Không tìm thấy lớp học với mã tham gia này.');
    }

    const existing = await prisma.classMember.findUnique({
      where: {
        classId_studentId: {
          classId: cls.id,
          studentId: req.user.id,
        },
      },
    });

    if (existing) {
      throw new AppError(409, 'Bạn đã tham gia lớp học này rồi.');
    }

    await prisma.classMember.create({
      data: {
        classId: cls.id,
        studentId: req.user.id,
      },
    });

    res.status(201).json({
      message: `Tham gia lớp "${cls.name}" thành công.`,
      class: cls,
    });
  })
);

// GET /api/classes/:id
router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const classId = req.params.id;

    const cls = await prisma.class.findUnique({
      where: { id: classId },
      include: {
        teacher: { select: { id: true, fullName: true, email: true } },
        members: {
          orderBy: { joinedAt: 'desc' },
          include: {
            student: {
              select: { id: true, fullName: true, email: true, status: true, createdAt: true },
            },
          },
        },
      },
    });

    if (!cls) {
      throw new AppError(404, 'Không tìm thấy lớp học.');
    }

    if (req.user.role === 'TEACHER' && cls.teacherId !== req.user.id) {
      throw new AppError(403, 'Bạn không có quyền xem lớp học của giáo viên khác.');
    }

    if (req.user.role === 'STUDENT') {
      const isMember = cls.members.some((m) => m.studentId === req.user.id);
      if (!isMember) {
        throw new AppError(403, 'Bạn chưa tham gia lớp học này.');
      }
    }

    // Lấy toàn bộ đề giao cho lớp này (cả classId cũ lẫn bảng nhiều-nhiều ExamClass)
    const exams = await prisma.exam.findMany({
      where: {
        ...(req.user.role === 'STUDENT' ? { status: 'PUBLISHED' } : {}),
        OR: [{ classId: cls.id }, { examClasses: { some: { classId: cls.id } } }],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { questions: true, submissions: true } },
      },
    });

    res.json({ class: { ...cls, exams } });
  })
);

// PATCH /api/classes/:id
router.patch(
  '/:id',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    await assertClassOwnershipOrAdmin(req.params.id, req.user);
    const data = updateClassSchema.parse(req.body);

    const updated = await prisma.class.update({
      where: { id: req.params.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
      },
      include: {
        _count: { select: { members: true, exams: true } },
      },
    });

    res.json({
      message: 'Cập nhật lớp học thành công.',
      class: updated,
    });
  })
);

// DELETE /api/classes/:id
router.delete(
  '/:id',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    await assertClassOwnershipOrAdmin(req.params.id, req.user);
    await prisma.class.delete({ where: { id: req.params.id } });
    res.json({ message: 'Đã xóa lớp học.' });
  })
);

// DELETE /api/classes/:id/members/:studentId
router.delete(
  '/:id/members/:studentId',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    await assertClassOwnershipOrAdmin(req.params.id, req.user);

    const deleted = await prisma.classMember.deleteMany({
      where: {
        classId: req.params.id,
        studentId: req.params.studentId,
      },
    });

    if (deleted.count === 0) {
      throw new AppError(404, 'Học sinh này không có trong lớp.');
    }

    res.json({ message: 'Đã xóa học sinh khỏi lớp học.' });
  })
);

export default router;
