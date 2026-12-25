import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, authorize, sanitizeUser } from '../middlewares/auth.js';
import { AppError, asyncHandler } from '../middlewares/errorHandler.js';
import { recordAuditLog } from '../services/auditService.js';
import { getSystemSettings, updateSystemSettings } from '../services/settingsService.js';
import { deleteStoredFile, listStoredFiles } from '../services/storageService.js';
import { extractClientInfo, invalidateBanCache } from '../services/banService.js';
import { generateTempPassword } from '../utils/codes.js';

const router = express.Router();

// Mọi endpoint trong /api/admin đều yêu cầu đăng nhập và vai trò ADMIN
router.use(authenticate, authorize('ADMIN'));

function parsePagination(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 15));
  return { page, limit, skip: (page - 1) * limit };
}

// ============================================================================
// 1. OVERVIEW
// ============================================================================

// GET /api/admin/overview
router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [
      roleCounts,
      lockedUsersCount,
      totalClasses,
      publishedExams,
      totalExams,
      submissionsToday,
      storedFiles,
      recentSubmissions,
      recentAuditLogs,
    ] = await Promise.all([
      prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
      prisma.user.count({ where: { status: 'LOCKED' } }),
      prisma.class.count(),
      prisma.exam.count({ where: { status: 'PUBLISHED' } }),
      prisma.exam.count(),
      prisma.submission.count({ where: { startedAt: { gte: todayStart } } }),
      listStoredFiles(),
      prisma.submission.findMany({
        orderBy: { startedAt: 'desc' },
        take: 8,
        include: {
          student: { select: { id: true, fullName: true, email: true } },
          exam: { select: { id: true, title: true, examCode: true } },
        },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: {
          actor: { select: { id: true, fullName: true, email: true } },
        },
      }),
    ]);

    const usersByRole = { ADMIN: 0, TEACHER: 0, STUDENT: 0 };
    for (const item of roleCounts) {
      usersByRole[item.role] = item._count._all;
    }
    const totalUsers = usersByRole.ADMIN + usersByRole.TEACHER + usersByRole.STUDENT;
    const totalPdfBytes = storedFiles.reduce((acc, f) => acc + f.sizeBytes, 0);

    res.json({
      stats: {
        totalUsers,
        usersByRole,
        lockedUsersCount,
        totalClasses,
        publishedExams,
        totalExams,
        submissionsToday,
        pdfFilesCount: storedFiles.length,
        totalPdfBytes,
      },
      recentSubmissions,
      recentAuditLogs,
    });
  })
);

// ============================================================================
// 2. USERS MANAGEMENT
// ============================================================================

const createUserSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự.').max(120),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ.'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự.').max(128),
  role: z.enum(['ADMIN', 'TEACHER', 'STUDENT']),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  role: z.enum(['ADMIN', 'TEACHER', 'STUDENT']).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'LOCKED']),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(6).max(128).optional(),
});

// GET /api/admin/users
router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const role = req.query.role;
    const status = req.query.status;

    const where = {
      ...(role && ['ADMIN', 'TEACHER', 'STUDENT'].includes(role) ? { role } : {}),
      ...(status && ['ACTIVE', 'LOCKED'].includes(status) ? { status } : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search } },
              { email: { contains: search } },
            ],
          }
        : {}),
    };

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          status: true,
          lastLoginIp: true,
          lastDeviceId: true,
          createdAt: true,
          lastLoginAt: true,
          _count: {
            select: {
              taughtClasses: true,
              createdExams: true,
              submissions: true,
            },
          },
        },
      }),
    ]);

    res.json({
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  })
);

// POST /api/admin/users
router.post(
  '/users',
  asyncHandler(async (req, res) => {
    const data = createUserSchema.parse(req.body);

    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      throw new AppError(409, 'Email đã tồn tại trong hệ thống.');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const created = await prisma.user.create({
      data: {
        fullName: data.fullName,
        email: data.email,
        passwordHash,
        role: data.role,
        status: 'ACTIVE',
      },
    });

    await recordAuditLog({
      actorId: req.user.id,
      action: 'USER_CREATED',
      targetType: 'User',
      targetId: created.id,
      metadata: { email: created.email, role: created.role },
    });

    res.status(201).json({
      message: 'Tạo tài khoản mới thành công.',
      user: sanitizeUser(created),
    });
  })
);

// PATCH /api/admin/users/:id
router.patch(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const targetId = req.params.id;
    const data = updateUserSchema.parse(req.body);

    const target = await prisma.user.findUnique({ where: { id: targetId } });
    if (!target) {
      throw new AppError(404, 'Không tìm thấy người dùng.');
    }

    // Chặn Admin tự hạ quyền chính mình
    if (targetId === req.user.id && data.role && data.role !== 'ADMIN') {
      throw new AppError(400, 'Bạn không thể tự hạ quyền Quản trị viên của chính mình.');
    }

    const updated = await prisma.user.update({
      where: { id: targetId },
      data,
    });

    const roleChanged = data.role && data.role !== target.role;
    await recordAuditLog({
      actorId: req.user.id,
      action: roleChanged ? 'ROLE_CHANGED' : 'USER_UPDATED',
      targetType: 'User',
      targetId: updated.id,
      metadata: {
        email: updated.email,
        previousRole: target.role,
        newRole: updated.role,
      },
    });

    res.json({
      message: 'Cập nhật thông tin người dùng thành công.',
      user: sanitizeUser(updated),
    });
  })
);

// PATCH /api/admin/users/:id/status
router.patch(
  '/users/:id/status',
  asyncHandler(async (req, res) => {
    const targetId = req.params.id;
    const { status } = updateStatusSchema.parse(req.body);

    if (targetId === req.user.id && status === 'LOCKED') {
      throw new AppError(400, 'Bạn không thể tự khóa tài khoản của chính mình.');
    }

    const target = await prisma.user.findUnique({ where: { id: targetId } });
    if (!target) {
      throw new AppError(404, 'Không tìm thấy người dùng.');
    }

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { status },
    });

    await recordAuditLog({
      actorId: req.user.id,
      action: status === 'LOCKED' ? 'USER_LOCKED' : 'USER_UNLOCKED',
      targetType: 'User',
      targetId: updated.id,
      metadata: { email: updated.email, status },
    });

    res.json({
      message: status === 'LOCKED' ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.',
      user: sanitizeUser(updated),
    });
  })
);

// POST /api/admin/users/:id/reset-password
router.post(
  '/users/:id/reset-password',
  asyncHandler(async (req, res) => {
    const targetId = req.params.id;
    const parsed = resetPasswordSchema.parse(req.body || {});

    const target = await prisma.user.findUnique({ where: { id: targetId } });
    if (!target) {
      throw new AppError(404, 'Không tìm thấy người dùng.');
    }

    const temporaryPassword = parsed.newPassword || generateTempPassword(10);
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);

    await prisma.user.update({
      where: { id: targetId },
      data: { passwordHash },
    });

    await recordAuditLog({
      actorId: req.user.id,
      action: 'PASSWORD_RESET',
      targetType: 'User',
      targetId: target.id,
      metadata: { email: target.email },
    });

    res.json({
      message: 'Đặt lại mật khẩu thành công.',
      temporaryPassword,
    });
  })
);

// DELETE /api/admin/users/:id
router.delete(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const targetId = req.params.id;

    if (targetId === req.user.id) {
      throw new AppError(400, 'Bạn không thể tự xóa tài khoản của chính mình.');
    }

    const target = await prisma.user.findUnique({ where: { id: targetId } });
    if (!target) {
      throw new AppError(404, 'Không tìm thấy người dùng.');
    }

    await prisma.user.delete({ where: { id: targetId } });

    await recordAuditLog({
      actorId: req.user.id,
      action: 'USER_DELETED',
      targetType: 'User',
      targetId,
      metadata: { email: target.email, role: target.role },
    });

    res.json({ message: 'Đã xóa tài khoản người dùng.' });
  })
);

// ============================================================================
// 3. CLASSES & EXAMS MANAGEMENT
// ============================================================================

// GET /api/admin/classes
router.get(
  '/classes',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const teacherId = req.query.teacherId || undefined;

    const where = {
      ...(teacherId ? { teacherId } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search } },
              { joinCode: { contains: search } },
            ],
          }
        : {}),
    };

    const [total, rawClasses] = await Promise.all([
      prisma.class.count({ where }),
      prisma.class.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          teacher: { select: { id: true, fullName: true, email: true } },
          exams: { select: { id: true } },
          examClasses: { select: { examId: true } },
          _count: { select: { members: true } },
        },
      }),
    ]);

    const classes = rawClasses.map((cls) => {
      const uniqueExamIds = new Set([
        ...(cls.exams || []).map((e) => e.id),
        ...(cls.examClasses || []).map((ec) => ec.examId),
      ]);
      const { exams: _e, examClasses: _ec, ...rest } = cls;
      return {
        ...rest,
        _count: { ...cls._count, exams: uniqueExamIds.size },
      };
    });

    res.json({
      classes,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  })
);

// DELETE /api/admin/classes/:id
router.delete(
  '/classes/:id',
  asyncHandler(async (req, res) => {
    const cls = await prisma.class.findUnique({ where: { id: req.params.id } });
    if (!cls) {
      throw new AppError(404, 'Không tìm thấy lớp học.');
    }

    await prisma.class.delete({ where: { id: cls.id } });

    await recordAuditLog({
      actorId: req.user.id,
      action: 'CLASS_DELETED',
      targetType: 'Class',
      targetId: cls.id,
      metadata: { name: cls.name, joinCode: cls.joinCode },
    });

    res.json({ message: 'Đã xóa lớp học.' });
  })
);

const updateExamStatusSchema = z.object({
  status: z.enum(['DRAFT', 'PUBLISHED', 'CLOSED']),
});

// GET /api/admin/exams
router.get(
  '/exams',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const teacherId = req.query.teacherId || undefined;
    const mode = req.query.mode;
    const status = req.query.status;

    const where = {
      ...(teacherId ? { teacherId } : {}),
      ...(mode && ['STANDARD', 'PDF'].includes(mode) ? { mode } : {}),
      ...(status && ['DRAFT', 'PUBLISHED', 'CLOSED'].includes(status) ? { status } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search } },
              { examCode: { contains: search } },
            ],
          }
        : {}),
    };

    const [total, exams] = await Promise.all([
      prisma.exam.count({ where }),
      prisma.exam.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          teacher: { select: { id: true, fullName: true, email: true } },
          class: { select: { id: true, name: true } },
          _count: { select: { questions: true, submissions: true } },
        },
      }),
    ]);

    res.json({
      exams,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  })
);

// PATCH /api/admin/exams/:id/status
router.patch(
  '/exams/:id/status',
  asyncHandler(async (req, res) => {
    const { status } = updateExamStatusSchema.parse(req.body);
    const exam = await prisma.exam.findUnique({ where: { id: req.params.id } });
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy đề thi.');
    }

    const updated = await prisma.exam.update({
      where: { id: exam.id },
      data: { status },
    });

    await recordAuditLog({
      actorId: req.user.id,
      action: 'EXAM_STATUS_CHANGED',
      targetType: 'Exam',
      targetId: exam.id,
      metadata: { title: exam.title, previousStatus: exam.status, newStatus: status },
    });

    res.json({
      message: 'Cập nhật trạng thái đề thi thành công.',
      exam: updated,
    });
  })
);

// DELETE /api/admin/exams/:id
router.delete(
  '/exams/:id',
  asyncHandler(async (req, res) => {
    const exam = await prisma.exam.findUnique({ where: { id: req.params.id } });
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy đề thi.');
    }

    await prisma.exam.delete({ where: { id: exam.id } });

    if (exam.pdfStorageKey) {
      await deleteStoredFile(exam.pdfStorageKey).catch(() => {});
    }

    await recordAuditLog({
      actorId: req.user.id,
      action: 'EXAM_DELETED',
      targetType: 'Exam',
      targetId: exam.id,
      metadata: { title: exam.title, examCode: exam.examCode, mode: exam.mode },
    });

    res.json({ message: 'Đã xóa đề thi.' });
  })
);

// ============================================================================
// 4. STORAGE FILES MANAGEMENT
// ============================================================================

// GET /api/admin/files
router.get(
  '/files',
  asyncHandler(async (_req, res) => {
    const [diskFiles, linkedExams] = await Promise.all([
      listStoredFiles(),
      prisma.exam.findMany({
        where: { pdfStorageKey: { not: null } },
        select: {
          id: true,
          title: true,
          examCode: true,
          pdfStorageKey: true,
          pdfOriginalName: true,
          teacher: { select: { id: true, fullName: true } },
        },
      }),
    ]);

    const examByKey = new Map(linkedExams.map((e) => [e.pdfStorageKey, e]));

    const files = diskFiles.map((file) => {
      const exam = examByKey.get(file.storageKey) || null;
      return {
        ...file,
        isOrphan: !exam,
        exam,
      };
    });

    const totalSizeBytes = files.reduce((sum, f) => sum + f.sizeBytes, 0);
    const orphanCount = files.filter((f) => f.isOrphan).length;

    res.json({
      files,
      summary: {
        totalFiles: files.length,
        orphanCount,
        totalSizeBytes,
      },
    });
  })
);

// DELETE /api/admin/files/orphan
router.delete(
  '/files/orphan',
  asyncHandler(async (req, res) => {
    const [diskFiles, linkedExams] = await Promise.all([
      listStoredFiles(),
      prisma.exam.findMany({
        where: { pdfStorageKey: { not: null } },
        select: { pdfStorageKey: true },
      }),
    ]);

    const usedKeys = new Set(linkedExams.map((e) => e.pdfStorageKey));
    const orphans = diskFiles.filter((f) => !usedKeys.has(f.storageKey));

    let deletedCount = 0;
    let freedBytes = 0;

    for (const file of orphans) {
      const ok = await deleteStoredFile(file.storageKey);
      if (ok) {
        deletedCount += 1;
        freedBytes += file.sizeBytes;
      }
    }

    await recordAuditLog({
      actorId: req.user.id,
      action: 'ORPHAN_FILES_CLEANED',
      targetType: 'Storage',
      targetId: null,
      metadata: { deletedCount, freedBytes },
    });

    res.json({
      message: `Đã dọn sạch ${deletedCount} tệp mồ côi.`,
      deletedCount,
      freedBytes,
    });
  })
);

// ============================================================================
// 5. SYSTEM SETTINGS & ANNOUNCEMENTS
// ============================================================================

const updateSettingsSchema = z.object({
  allowRegistration: z.boolean().optional(),
  defaultPerQuestionSeconds: z.number().int().min(3).max(300).optional(),
  maxPdfSizeMb: z.number().int().min(1).max(100).optional(),
  maxDocSizeMb: z.number().int().min(1).max(50).optional(),
  maintenanceMode: z.boolean().optional(),
});

// GET /api/admin/settings
router.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const settings = await getSystemSettings();
    res.json({ settings });
  })
);

// PATCH /api/admin/settings
router.patch(
  '/settings',
  asyncHandler(async (req, res) => {
    const data = updateSettingsSchema.parse(req.body);
    const updated = await updateSystemSettings(data);

    await recordAuditLog({
      actorId: req.user.id,
      action: 'SETTINGS_UPDATED',
      targetType: 'SystemSetting',
      targetId: 'default',
      metadata: data,
    });

    res.json({
      message: 'Cập nhật cấu hình hệ thống thành công.',
      settings: updated,
    });
  })
);

const createAnnouncementSchema = z.object({
  title: z.string().trim().min(2, 'Tiêu đề tối thiểu 2 ký tự.').max(200),
  content: z.string().trim().min(2, 'Nội dung tối thiểu 2 ký tự.').max(2000),
  level: z.enum(['INFO', 'WARNING']).default('INFO'),
  isActive: z.boolean().default(true),
});

const updateAnnouncementSchema = createAnnouncementSchema.partial();

// GET /api/admin/announcements
router.get(
  '/announcements',
  asyncHandler(async (_req, res) => {
    const announcements = await prisma.announcement.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
    });
    res.json({ announcements });
  })
);

// POST /api/admin/announcements
router.post(
  '/announcements',
  asyncHandler(async (req, res) => {
    const data = createAnnouncementSchema.parse(req.body);

    const created = await prisma.announcement.create({
      data: {
        ...data,
        createdById: req.user.id,
      },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    await recordAuditLog({
      actorId: req.user.id,
      action: 'ANNOUNCEMENT_CREATED',
      targetType: 'Announcement',
      targetId: created.id,
      metadata: { title: created.title, level: created.level },
    });

    res.status(201).json({
      message: 'Tạo thông báo hệ thống thành công.',
      announcement: created,
    });
  })
);

// PATCH /api/admin/announcements/:id
router.patch(
  '/announcements/:id',
  asyncHandler(async (req, res) => {
    const data = updateAnnouncementSchema.parse(req.body);
    const existing = await prisma.announcement.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError(404, 'Không tìm thấy thông báo.');
    }

    const updated = await prisma.announcement.update({
      where: { id: existing.id },
      data,
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    await recordAuditLog({
      actorId: req.user.id,
      action: 'ANNOUNCEMENT_UPDATED',
      targetType: 'Announcement',
      targetId: updated.id,
      metadata: { title: updated.title, isActive: updated.isActive },
    });

    res.json({
      message: 'Cập nhật thông báo thành công.',
      announcement: updated,
    });
  })
);

// DELETE /api/admin/announcements/:id
router.delete(
  '/announcements/:id',
  asyncHandler(async (req, res) => {
    const existing = await prisma.announcement.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError(404, 'Không tìm thấy thông báo.');
    }

    await prisma.announcement.delete({ where: { id: existing.id } });

    await recordAuditLog({
      actorId: req.user.id,
      action: 'ANNOUNCEMENT_DELETED',
      targetType: 'Announcement',
      targetId: existing.id,
      metadata: { title: existing.title },
    });

    res.json({ message: 'Đã xóa thông báo.' });
  })
);

// ============================================================================
// 6. AUDIT LOGS
// ============================================================================

// GET /api/admin/audit-logs
router.get(
  '/audit-logs',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const action = req.query.action || undefined;
    const targetType = req.query.targetType || undefined;

    const where = {
      ...(action ? { action } : {}),
      ...(targetType ? { targetType } : {}),
    };

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          actor: { select: { id: true, fullName: true, email: true } },
        },
      }),
    ]);

    res.json({
      logs,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  })
);

// ============================================================================
// 7. BAN IP & THIẾT BỊ (CHẶN NGƯỜI LẠ TẠO TÀI KHOẢN MỚI)
// ============================================================================

const createBanSchema = z.object({
  type: z.enum(['IP', 'DEVICE']),
  value: z.string().trim().min(3, 'Giá trị IP hoặc Mã thiết bị tối thiểu 3 ký tự.').max(128),
  reason: z.string().trim().max(300).optional().nullable(),
});

const banUserSchema = z.object({
  reason: z.string().trim().max(300).optional().nullable(),
  banIp: z.boolean().default(true),
  banDevice: z.boolean().default(true),
  deleteUser: z.boolean().default(false),
});

// GET /api/admin/bans
router.get(
  '/bans',
  asyncHandler(async (_req, res) => {
    const bans = await prisma.bannedClient.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        bannedBy: { select: { id: true, fullName: true, email: true } },
      },
    });
    res.json({ bans });
  })
);

// POST /api/admin/bans (Ban thủ công 1 IP hoặc 1 Mã thiết bị)
router.post(
  '/bans',
  asyncHandler(async (req, res) => {
    const data = createBanSchema.parse(req.body);
    const adminClient = extractClientInfo(req);

    if (data.type === 'IP' && adminClient.ip && data.value === adminClient.ip) {
      throw new AppError(400, 'Không thể tự chặn địa chỉ IP hiện tại của chính Admin.');
    }
    if (data.type === 'DEVICE' && adminClient.deviceId && data.value === adminClient.deviceId) {
      throw new AppError(400, 'Không thể tự chặn thiết bị hiện tại của chính Admin.');
    }

    const created = await prisma.bannedClient.upsert({
      where: { type_value: { type: data.type, value: data.value } },
      update: {
        reason: data.reason || null,
        bannedById: req.user.id,
      },
      create: {
        type: data.type,
        value: data.value,
        reason: data.reason || null,
        bannedById: req.user.id,
      },
      include: {
        bannedBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    invalidateBanCache();

    await recordAuditLog({
      actorId: req.user.id,
      action: 'CLIENT_BANNED',
      targetType: 'BannedClient',
      targetId: created.id,
      metadata: { type: created.type, value: created.value, reason: created.reason },
    });

    res.status(201).json({
      message: `Đã chặn ${created.type === 'IP' ? 'địa chỉ IP' : 'thiết bị'} ${created.value}.`,
      ban: created,
    });
  })
);

// POST /api/admin/users/:id/ban (Ban nhanh IP & Thiết bị của 1 tài khoản, tùy chọn khóa/xóa luôn tài khoản)
router.post(
  '/users/:id/ban',
  asyncHandler(async (req, res) => {
    const targetId = req.params.id;
    const opts = banUserSchema.parse(req.body || {});

    if (targetId === req.user.id) {
      throw new AppError(400, 'Bạn không thể tự Ban chính mình.');
    }

    const target = await prisma.user.findUnique({ where: { id: targetId } });
    if (!target) {
      throw new AppError(404, 'Không tìm thấy người dùng.');
    }
    if (target.role === 'ADMIN') {
      throw new AppError(400, 'Không thể Ban tài khoản Quản trị viên.');
    }

    const adminClient = extractClientInfo(req);
    const bannedItems = [];
    const skippedNotes = [];

    if (opts.banIp && target.lastLoginIp) {
      if (adminClient.ip && target.lastLoginIp === adminClient.ip) {
        skippedNotes.push('Bỏ qua IP vì trùng IP hiện tại của Admin');
      } else {
        await prisma.bannedClient.upsert({
          where: { type_value: { type: 'IP', value: target.lastLoginIp } },
          update: {
            reason: opts.reason || `Ban từ tài khoản ${target.email}`,
            sourceEmail: target.email,
            bannedById: req.user.id,
          },
          create: {
            type: 'IP',
            value: target.lastLoginIp,
            reason: opts.reason || `Ban từ tài khoản ${target.email}`,
            sourceEmail: target.email,
            bannedById: req.user.id,
          },
        });
        bannedItems.push(`IP: ${target.lastLoginIp}`);
      }
    }

    if (opts.banDevice && target.lastDeviceId) {
      if (adminClient.deviceId && target.lastDeviceId === adminClient.deviceId) {
        skippedNotes.push('Bỏ qua thiết bị vì trùng máy hiện tại của Admin');
      } else {
        await prisma.bannedClient.upsert({
          where: { type_value: { type: 'DEVICE', value: target.lastDeviceId } },
          update: {
            reason: opts.reason || `Ban từ tài khoản ${target.email}`,
            sourceEmail: target.email,
            bannedById: req.user.id,
          },
          create: {
            type: 'DEVICE',
            value: target.lastDeviceId,
            reason: opts.reason || `Ban từ tài khoản ${target.email}`,
            sourceEmail: target.email,
            bannedById: req.user.id,
          },
        });
        bannedItems.push(`Máy: ${target.lastDeviceId.slice(0, 12)}...`);
      }
    }

    if (bannedItems.length === 0) {
      throw new AppError(
        400,
        skippedNotes.length > 0
          ? skippedNotes.join('. ')
          : 'Tài khoản này chưa có dữ liệu IP hoặc mã thiết bị để chặn (chưa đăng nhập từ bản cập nhật mới).'
      );
    }

    if (opts.deleteUser) {
      await prisma.user.delete({ where: { id: target.id } });
    } else {
      await prisma.user.update({ where: { id: target.id }, data: { status: 'LOCKED' } });
    }

    invalidateBanCache();

    await recordAuditLog({
      actorId: req.user.id,
      action: 'USER_IP_DEVICE_BANNED',
      targetType: 'User',
      targetId: target.id,
      metadata: {
        email: target.email,
        bannedItems,
        deletedUser: opts.deleteUser,
        reason: opts.reason || null,
      },
    });

    res.json({
      message: `Đã Ban thành công (${bannedItems.join(', ')}) và ${
        opts.deleteUser ? 'đã xóa tài khoản' : 'đã khóa tài khoản'
      }.${skippedNotes.length ? ` (${skippedNotes.join('; ')})` : ''}`,
      bannedItems,
    });
  })
);

// DELETE /api/admin/bans/:id (Gỡ chặn IP / Thiết bị)
router.delete(
  '/bans/:id',
  asyncHandler(async (req, res) => {
    const existing = await prisma.bannedClient.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError(404, 'Không tìm thấy bản ghi chặn.');
    }

    await prisma.bannedClient.delete({ where: { id: existing.id } });
    invalidateBanCache();

    await recordAuditLog({
      actorId: req.user.id,
      action: 'CLIENT_UNBANNED',
      targetType: 'BannedClient',
      targetId: existing.id,
      metadata: { type: existing.type, value: existing.value },
    });

    res.json({ message: `Đã gỡ chặn ${existing.type}: ${existing.value}.` });
  })
);

export default router;
