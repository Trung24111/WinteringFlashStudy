import { prisma } from '../config/prisma.js';

export async function recordAuditLog({ actorId, action, targetType, targetId = null, metadata = null }) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId,
        action,
        targetType,
        targetId: targetId ? String(targetId) : null,
        metadataJson: metadata ? JSON.stringify(metadata) : null,
      },
    });
  } catch (err) {
    console.error('[AuditLog] Không thể ghi nhật ký quản trị:', err);
  }
}
