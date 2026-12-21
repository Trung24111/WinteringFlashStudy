import { prisma } from '../config/prisma.js';

export async function getSystemSettings() {
  return prisma.systemSetting.upsert({
    where: { key: 'default' },
    update: {},
    create: {
      key: 'default',
      allowRegistration: true,
      defaultPerQuestionSeconds: 10,
      maxPdfSizeMb: 15,
      maxDocSizeMb: 5,
      maintenanceMode: false,
    },
  });
}

export async function updateSystemSettings(data) {
  await getSystemSettings();
  return prisma.systemSetting.update({
    where: { key: 'default' },
    data,
  });
}
