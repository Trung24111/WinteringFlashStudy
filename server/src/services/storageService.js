import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';

/**
 * Storage Service tách biệt khỏi route để dễ dàng thay thế bằng S3 / Cloudflare R2.
 * Mọi thao tác đường dẫn đều chặn path traversal tuyệt đối.
 */

export async function ensureUploadDir() {
  await fs.mkdir(env.uploadDir, { recursive: true });
}

function sanitizeStorageKey(storageKey) {
  if (!storageKey || typeof storageKey !== 'string') {
    throw new AppError(400, 'Khóa lưu trữ tệp không hợp lệ.');
  }
  const baseName = path.basename(storageKey);
  if (baseName !== storageKey || storageKey.includes('..') || storageKey.includes('/') || storageKey.includes('\\')) {
    throw new AppError(400, 'Đường dẫn tệp không hợp lệ.');
  }
  return baseName;
}

export function resolveSafeFilePath(storageKey) {
  const safeKey = sanitizeStorageKey(storageKey);
  const fullPath = path.resolve(env.uploadDir, safeKey);
  if (!fullPath.startsWith(env.uploadDir)) {
    throw new AppError(400, 'Truy cập tệp bị từ chối.');
  }
  return fullPath;
}

export async function savePdfBuffer(buffer) {
  await ensureUploadDir();
  const storageKey = `${crypto.randomUUID()}.pdf`;
  const fullPath = resolveSafeFilePath(storageKey);
  await fs.writeFile(fullPath, buffer);
  return {
    storageKey,
    sizeBytes: buffer.length,
  };
}

export async function fileExists(storageKey) {
  try {
    const fullPath = resolveSafeFilePath(storageKey);
    await fs.access(fullPath);
    return true;
  } catch {
    return false;
  }
}

export function createFileReadStream(storageKey) {
  const fullPath = resolveSafeFilePath(storageKey);
  if (!fsSync.existsSync(fullPath)) {
    throw new AppError(404, 'Không tìm thấy tệp PDF trên máy chủ.');
  }
  return fsSync.createReadStream(fullPath);
}

export async function deleteStoredFile(storageKey) {
  if (!storageKey) return false;
  try {
    const fullPath = resolveSafeFilePath(storageKey);
    await fs.unlink(fullPath);
    return true;
  } catch (err) {
    if (err?.code === 'ENOENT') return false;
    throw err;
  }
}

export async function listStoredFiles() {
  await ensureUploadDir();
  const entries = await fs.readdir(env.uploadDir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (!entry.isFile() || entry.name === '.gitkeep') continue;
    const fullPath = path.resolve(env.uploadDir, entry.name);
    const stat = await fs.stat(fullPath);
    files.push({
      storageKey: entry.name,
      sizeBytes: stat.size,
      createdAt: stat.birthtime,
      updatedAt: stat.mtime,
    });
  }

  return files.sort((a, b) => b.updatedAt - a.updatedAt);
}
