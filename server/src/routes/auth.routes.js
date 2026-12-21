import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import {
  authenticate,
  isMasterAdminUser,
  sanitizeUser,
  signAccessToken,
} from '../middlewares/auth.js';
import { AppError, asyncHandler } from '../middlewares/errorHandler.js';
import { getSystemSettings } from '../services/settingsService.js';
import {
  normalizeFullName,
  validateGmail,
  validateProperFullName,
} from '../utils/validators.js';

const router = express.Router();

const registerSchema = z.object({
  fullName: z
    .string()
    .transform(normalizeFullName)
    .superRefine((val, ctx) => {
      const err = validateProperFullName(val);
      if (err) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
      }
    }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .superRefine((val, ctx) => {
      const err = validateGmail(val);
      if (err) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
      }
    }),
  password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự.').max(128),
  // Bảo mật vai trò: Đăng ký công khai CHỈ cấp vai trò STUDENT (Giáo viên/Admin do Admin cấp)
  role: z
    .literal('STUDENT', {
      errorMap: () => ({ message: 'Đăng ký công khai chỉ dành cho Học sinh.' }),
    })
    .optional()
    .default('STUDENT'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(2, 'Vui lòng nhập tên đăng nhập hoặc email.'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
});

// POST /api/auth/register
router.post(
  '/auth/register',
  asyncHandler(async (req, res) => {
    const settings = await getSystemSettings();
    if (settings.maintenanceMode) {
      throw new AppError(503, 'Hệ thống đang bảo trì, tạm thời không thể đăng ký tài khoản.', {
        maintenanceMode: true,
      });
    }
    if (!settings.allowRegistration) {
      throw new AppError(403, 'Quản trị viên hiện đang tạm tắt tính năng đăng ký tài khoản mới.');
    }

    const data = registerSchema.parse(req.body);

    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      throw new AppError(409, 'Email này đã được sử dụng.');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);

    const user = await prisma.user.create({
      data: {
        fullName: data.fullName,
        email: data.email,
        passwordHash,
        role: 'STUDENT',
        status: 'ACTIVE',
        lastLoginAt: new Date(),
      },
    });

    const token = signAccessToken(user);

    res.status(201).json({
      message: 'Đăng ký tài khoản thành công.',
      token,
      user: sanitizeUser(user),
    });
  })
);

// POST /api/auth/login
router.post(
  '/auth/login',
  asyncHandler(async (req, res) => {
    const data = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email: data.email } });
    if (!user) {
      throw new AppError(401, 'Email hoặc mật khẩu không chính xác.');
    }

    const validPassword = await bcrypt.compare(data.password, user.passwordHash);
    if (!validPassword) {
      throw new AppError(401, 'Email hoặc mật khẩu không chính xác.');
    }

    if (user.status === 'LOCKED') {
      throw new AppError(403, 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.');
    }

    if (user.role !== 'ADMIN' && !isMasterAdminUser(user)) {
      const settings = await getSystemSettings();
      if (settings.maintenanceMode) {
        throw new AppError(503, 'Hệ thống đang bảo trì. Chỉ quản trị viên mới có thể đăng nhập lúc này.', {
          maintenanceMode: true,
        });
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = signAccessToken(updatedUser);

    res.json({
      message: 'Đăng nhập thành công.',
      token,
      user: sanitizeUser(updatedUser),
    });
  })
);

// GET /api/auth/me
router.get(
  '/auth/me',
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({ user: req.user });
  })
);

// GET /api/public/config
router.get(
  '/public/config',
  asyncHandler(async (_req, res) => {
    const settings = await getSystemSettings();
    res.json({
      allowRegistration: settings.allowRegistration,
      defaultPerQuestionSeconds: settings.defaultPerQuestionSeconds,
      maxPdfSizeMb: settings.maxPdfSizeMb,
      maxDocSizeMb: settings.maxDocSizeMb,
      maintenanceMode: settings.maintenanceMode,
    });
  })
);

// GET /api/announcements/active
router.get(
  '/announcements/active',
  asyncHandler(async (_req, res) => {
    const announcements = await prisma.announcement.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        content: true,
        level: true,
        createdAt: true,
      },
    });
    res.json({ announcements });
  })
);

export default router;
