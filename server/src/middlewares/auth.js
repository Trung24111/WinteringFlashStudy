import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { getSystemSettings } from '../services/settingsService.js';
import { findClientBan } from '../services/banService.js';
import { AppError } from './errorHandler.js';

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export function isMasterAdminUser(user) {
  return Boolean(user?.email && user.email.toLowerCase() === env.masterAdminLogin);
}

export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    status: user.status,
    canSwitchRole: isMasterAdminUser(user),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'Bạn cần đăng nhập để thực hiện thao tác này.');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError(401, 'Token xác thực không hợp lệ.');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch {
      throw new AppError(401, 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new AppError(401, 'Tài khoản không tồn tại.');
    }

    if (user.status === 'LOCKED') {
      throw new AppError(403, 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.');
    }

    // Kiểm tra BAN IP / Thiết bị (miễn trừ ADMIN và tài khoản Admin gốc)
    if (user.role !== 'ADMIN' && !isMasterAdminUser(user)) {
      const ban = await findClientBan(req);
      if (ban) {
        throw new AppError(
          403,
          `Thiết bị hoặc địa chỉ IP của bạn đã bị Quản trị viên chặn khỏi hệ thống.${ban.reason ? ` Lý do: ${ban.reason}` : ''}`,
          { banned: true, banType: ban.type }
        );
      }

      const settings = await getSystemSettings();
      if (settings.maintenanceMode) {
        throw new AppError(
          503,
          'Hệ thống đang trong chế độ bảo trì. Vui lòng quay lại sau.',
          { maintenanceMode: true }
        );
      }
    }

    req.user = sanitizeUser(user);
    next();
  } catch (err) {
    next(err);
  }
}

export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Bạn cần đăng nhập để tiếp tục.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'Bạn không có quyền truy cập tài nguyên này.'));
    }
    return next();
  };
}
