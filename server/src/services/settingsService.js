import { prisma } from '../config/prisma.js';

// Cache cấu hình hệ thống trong bộ nhớ 30 giây để tránh query DB ở mỗi request
const CACHE_TTL_MS = 30_000;
let cachedSettings = null;
let cachedAt = 0;

export async function getSystemSettings({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cachedSettings && now - cachedAt < CACHE_TTL_MS) {
    return cachedSettings;
  }

  let settings = await prisma.systemSetting.findUnique({
    where: { key: 'default' },
  });

  if (!settings) {
    settings = await prisma.systemSetting.create({
      data: {
        key: 'default',
        allowRegistration: true,
        defaultPerQuestionSeconds: 10,
        maxPdfSizeMb: 15,
        maxDocSizeMb: 5,
        maintenanceMode: false,
      },
    });
  }

  cachedSettings = settings;
  cachedAt = now;
  return settings;
}

export async function updateSystemSettings(data) {
  await getSystemSettings();
  const updated = await prisma.systemSetting.update({
    where: { key: 'default' },
    data,
  });
  cachedSettings = updated;
  cachedAt = Date.now();
  return updated;
}
