const DEVICE_ID_KEY = 'wfs_device_id';

function simpleHash(str) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

export function getOrCreateDeviceId() {
  try {
    let existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `dev_${crypto.randomUUID()}`
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return null;
  }
}

export function getBrowserFingerprint() {
  try {
    const parts = [
      navigator.userAgent || '',
      navigator.language || '',
      navigator.platform || '',
      `${screen?.width || 0}x${screen?.height || 0}x${screen?.colorDepth || 0}`,
      String(navigator.hardwareConcurrency || 0),
      Intl?.DateTimeFormat?.().resolvedOptions?.().timeZone || '',
    ];
    return `fp_${simpleHash(parts.join('|'))}`;
  } catch {
    return null;
  }
}
