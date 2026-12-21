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
import { recordAuditLog } from '../services/auditService.js';
import { AppError, asyncHandler } from '../middlewares/errorHandler.js';
import { normalizeFullName, validateProperFullName } from '../utils/validators.js';

const router = express.Router();

const updateProfileSchema = z.object({
  fullName: z
    .string()
    .transform(normalizeFullName)
    .superRefine((val, ctx) => {
      const err = validateProperFullName(val);
      if (err) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
      }
    }),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại.'),
  newPassword: z.string().min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự.').max(128),
});

const switchRoleSchema = z.object({
  role: z.enum(['ADMIN', 'TEACHER', 'STUDENT']),
});

// GET /api/users/me/profile
router.get(
  '/me/profile',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: {
        _count: {
          select: {
            taughtClasses: true,
            classMemberships: true,
            createdExams: true,
            submissions: true,
          },
        },
      },
    });

    if (!user) {
      throw new AppError(404, 'Không tìm thấy tài khoản.');
    }

    res.json({
      profile: {
        ...sanitizeUser(user),
        stats: user._count,
      },
    });
  })
);

// PATCH /api/users/me/profile
router.patch(
  '/me/profile',
  authenticate,
  asyncHandler(async (req, res) => {
    const data = updateProfileSchema.parse(req.body);

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: { fullName: data.fullName },
    });

    res.json({
      message: 'Cập nhật hồ sơ cá nhân thành công.',
      user: sanitizeUser(updated),
    });
  })
);

// PATCH /api/users/me/password
router.patch(
  '/me/password',
  authenticate,
  asyncHandler(async (req, res) => {
    const data = changePasswordSchema.parse(req.body);

    if (data.currentPassword === data.newPassword) {
      throw new AppError(400, 'Mật khẩu mới phải khác mật khẩu hiện tại.');
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) {
      throw new AppError(404, 'Không tìm thấy tài khoản.');
    }

    const matched = await bcrypt.compare(data.currentPassword, user.passwordHash);
    if (!matched) {
      throw new AppError(400, 'Mật khẩu hiện tại không chính xác.');
    }

    const newHash = await bcrypt.hash(data.newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    res.json({ message: 'Đổi mật khẩu thành công.' });
  })
);

// PATCH /api/users/me/role (Cho phép tài khoản Admin gốc chuyển đổi vai trò linh hoạt)
router.patch(
  '/me/role',
  authenticate,
  asyncHandler(async (req, res) => {
    if (!isMasterAdminUser(req.user)) {
      throw new AppError(403, 'Chỉ tài khoản Quản trị viên gốc mới được phép tự chuyển đổi vai trò.');
    }

    const { role } = switchRoleSchema.parse(req.body);
    const previousRole = req.user.role;

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: { role },
    });

    await recordAuditLog({
      actorId: updated.id,
      action: 'SELF_ROLE_SWITCHED',
      targetType: 'User',
      targetId: updated.id,
      metadata: { previousRole, newRole: role },
    });

    const token = signAccessToken(updated);

    res.json({
      message: `Đã chuyển sang vai trò ${role}.`,
      token,
      user: sanitizeUser(updated),
    });
  })
);

export default router;
