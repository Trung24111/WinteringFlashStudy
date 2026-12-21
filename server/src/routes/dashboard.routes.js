import express from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { asyncHandler } from '../middlewares/errorHandler.js';

const router = express.Router();

function startOfToday() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

// GET /api/dashboard/teacher
router.get(
  '/teacher',
  authenticate,
  authorize('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const teacherId = req.user.id;
    const todayStart = startOfToday();

    const [
      totalClasses,
      totalStudentsInClasses,
      publishedExams,
      totalExams,
      submissionsToday,
      recentSubmissions,
      recentExams,
    ] = await Promise.all([
      prisma.class.count({ where: { teacherId } }),
      prisma.classMember.count({
        where: { class: { teacherId } },
      }),
      prisma.exam.count({ where: { teacherId, status: 'PUBLISHED' } }),
      prisma.exam.count({ where: { teacherId } }),
      prisma.submission.count({
        where: {
          exam: { teacherId },
          startedAt: { gte: todayStart },
        },
      }),
      prisma.submission.findMany({
        where: { exam: { teacherId } },
        orderBy: { startedAt: 'desc' },
        take: 10,
        include: {
          student: { select: { id: true, fullName: true, email: true } },
          exam: { select: { id: true, title: true, examCode: true, mode: true } },
        },
      }),
      prisma.exam.findMany({
        where: { teacherId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          class: { select: { id: true, name: true } },
          _count: { select: { questions: true, submissions: true } },
        },
      }),
    ]);

    res.json({
      stats: {
        totalClasses,
        totalStudentsInClasses,
        publishedExams,
        totalExams,
        submissionsToday,
      },
      recentSubmissions,
      recentExams,
    });
  })
);

// GET /api/dashboard/student
router.get(
  '/student',
  authenticate,
  authorize('STUDENT'),
  asyncHandler(async (req, res) => {
    const studentId = req.user.id;

    const memberships = await prisma.classMember.findMany({
      where: { studentId },
      include: {
        class: {
          include: {
            teacher: { select: { id: true, fullName: true } },
            exams: { where: { status: 'PUBLISHED' }, select: { id: true } },
            examClasses: { where: { exam: { status: 'PUBLISHED' } }, select: { examId: true } },
            _count: { select: { members: true } },
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });

    const classIds = memberships.map((m) => m.classId);

    const [availableExams, recentSubmissions, scoreAgg, completedCount] = await Promise.all([
      classIds.length > 0
        ? prisma.exam.findMany({
            where: {
              status: 'PUBLISHED',
              OR: [
                { classId: { in: classIds } },
                { examClasses: { some: { classId: { in: classIds } } } },
              ],
            },
            orderBy: { createdAt: 'desc' },
            take: 20,
            include: {
              class: { select: { id: true, name: true } },
              examClasses: { include: { class: { select: { id: true, name: true } } } },
              teacher: { select: { id: true, fullName: true } },
              _count: { select: { questions: true } },
            },
          })
        : [],
      prisma.submission.findMany({
        where: { studentId },
        orderBy: { startedAt: 'desc' },
        take: 10,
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
      }),
      prisma.submission.aggregate({
        where: { studentId, status: { in: ['SUBMITTED', 'TIMED_OUT'] }, score: { not: null } },
        _avg: { score: true },
      }),
      prisma.submission.count({
        where: { studentId, status: { in: ['SUBMITTED', 'TIMED_OUT'] } },
      }),
    ]);

    res.json({
      stats: {
        joinedClasses: memberships.length,
        availableExams: availableExams.length,
        completedSubmissions: completedCount,
        averageScore: scoreAgg._avg.score != null ? Number(scoreAgg._avg.score.toFixed(2)) : null,
      },
      classes: memberships.map((m) => {
        const uniqueExamIds = new Set([
          ...(m.class.exams || []).map((e) => e.id),
          ...(m.class.examClasses || []).map((ec) => ec.examId),
        ]);
        const { exams: _e, examClasses: _ec, ...restClass } = m.class;
        return {
          ...restClass,
          _count: { ...m.class._count, exams: uniqueExamIds.size },
          joinedAt: m.joinedAt,
        };
      }),
      availableExams,
      recentSubmissions,
    });
  })
);

export default router;
