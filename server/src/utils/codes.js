import crypto from 'crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateShortCode(length = 6, prefix = '') {
  const bytes = crypto.randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return prefix ? `${prefix}${code}` : code;
}

export async function generateUniqueCode(checkExistsFn, length = 6, prefix = '') {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = generateShortCode(length, prefix);
    const exists = await checkExistsFn(code);
    if (!exists) return code;
  }
  throw new Error('Không thể sinh mã duy nhất, vui lòng thử lại.');
}

export function generateTempPassword(length = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#!';
  const bytes = crypto.randomBytes(length);
  let pwd = '';
  for (let i = 0; i < length; i++) {
    pwd += chars[bytes[i] % chars.length];
  }
  return pwd;
}
