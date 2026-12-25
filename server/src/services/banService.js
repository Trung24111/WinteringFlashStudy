import { prisma } from '../config/prisma.js';

const BAN_CACHE_TTL_MS = 15_000;
let cachedBanSets = null;
let cachedAt = 0;

export function invalidateBanCache() {
  cachedBanSets = null;
  cachedAt = 0;
}

export function extractClientInfo(req) {
  const xff = req.headers['x-forwarded-for'];
  let rawIp = '';
  if (typeof xff === 'string' && xff.trim()) {
    rawIp = xff.split(',')[0].trim();
  } else if (Array.isArray(xff) && xff.length > 0) {
    rawIp = String(xff[0]).split(',')[0].trim();
  } else if (typeof req.headers['x-real-ip'] === 'string') {
    rawIp = req.headers['x-real-ip'].trim();
  } else {
    rawIp = req.ip || req.socket?.remoteAddress || '';
  }

  // Chuẩn hóa IPv6-mapped IPv4 (::ffff:1.2.3.4 -> 1.2.3.4)
  const ip = rawIp.replace(/^::ffff:/i, '').trim() || null;

  const rawDeviceId = req.headers['x-device-id'];
  const deviceId =
    typeof rawDeviceId === 'string' && rawDeviceId.trim()
      ? rawDeviceId.trim().slice(0, 128)
      : null;

  const rawFp = req.headers['x-device-fp'];
  const fingerprint =
    typeof rawFp === 'string' && rawFp.trim()
      ? rawFp.trim().slice(0, 128)
      : null;

  return { ip, deviceId, fingerprint };
}

async function getActiveBanSets() {
  const now = Date.now();
  if (cachedBanSets && now - cachedAt < BAN_CACHE_TTL_MS) {
    return cachedBanSets;
  }

  const rows = await prisma.bannedClient.findMany({
    select: { type: true, value: true, reason: true },
  });

  const ipMap = new Map();
  const deviceMap = new Map();
  for (const row of rows) {
    if (row.type === 'IP') ipMap.set(row.value, row.reason || null);
    else if (row.type === 'DEVICE') deviceMap.set(row.value, row.reason || null);
  }

  cachedBanSets = { ipMap, deviceMap };
  cachedAt = now;
  return cachedBanSets;
}

export async function findClientBan(req) {
  const { ip, deviceId, fingerprint } = extractClientInfo(req);
  if (!ip && !deviceId && !fingerprint) return null;

  const { ipMap, deviceMap } = await getActiveBanSets();

  if (ip && ipMap.has(ip)) {
    return { type: 'IP', value: ip, reason: ipMap.get(ip) };
  }
  if (deviceId && deviceMap.has(deviceId)) {
    return { type: 'DEVICE', value: deviceId, reason: deviceMap.get(deviceId) };
  }
  if (fingerprint && deviceMap.has(fingerprint)) {
    return { type: 'DEVICE', value: fingerprint, reason: deviceMap.get(fingerprint) };
  }

  return null;
}
