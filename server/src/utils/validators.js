// Chuẩn hóa và kiểm tra Họ tên tiếng Việt + Gmail chuẩn

const GMAIL_REGEX = /^[a-z0-9](?:[a-z0-9._%+-]{2,62}[a-z0-9])?@gmail\.com$/;
const VIETNAMESE_NAME_REGEX = /^[\p{L}]+(?:\s+[\p{L}]+)+$/u;
const REPEATED_CHAR_REGEX = /(.)\1{2,}/iu;
const JUNK_WORDS = new Set([
  'test',
  'testing',
  'user',
  'admin',
  'guest',
  'demo',
  'abc',
  'abcd',
  'xyz',
  'asdf',
  'qwer',
  'qwerty',
  'zxcv',
  'haha',
  'hihi',
  'hehe',
  'huhu',
  'kaka',
  'noname',
  'unknown',
  'anonymous',
]);

export function validateGmail(email) {
  const cleaned = String(email || '').trim().toLowerCase();
  if (!GMAIL_REGEX.test(cleaned)) {
    return 'Email đăng ký phải có dạng Gmail hợp lệ (ví dụ: abcd1234@gmail.com).';
  }
  return null;
}

export function validateProperFullName(rawName) {
  const cleaned = String(rawName || '')
    .trim()
    .replace(/\s+/g, ' ');

  if (cleaned.length < 5 || cleaned.length > 80) {
    return 'Họ và tên phải có độ dài từ 5 đến 80 ký tự (ví dụ: Nguyễn Văn A).';
  }

  if (!VIETNAMESE_NAME_REGEX.test(cleaned)) {
    return 'Họ và tên phải gồm ít nhất 2 từ, chỉ chứa chữ cái tiếng Việt và khoảng trắng (không chứa số hoặc ký tự đặc biệt).';
  }

  const words = cleaned.split(' ');
  if (words.length < 2 || words.length > 6) {
    return 'Họ và tên phải gồm từ 2 đến 6 từ (ví dụ: Nguyễn Văn A).';
  }

  if (words[0].length < 2) {
    return 'Họ phải có ít nhất 2 chữ cái (ví dụ: Nguyễn Văn A).';
  }

  // Kiểm tra chữ cái đầu tiên của họ phải viết hoa
  const firstChar = words[0][0];
  if (firstChar !== firstChar.toLocaleUpperCase('vi-VN')) {
    return 'Họ và tên phải viết hoa chữ cái đầu đúng định dạng (ví dụ: Nguyễn Văn A).';
  }

  if (REPEATED_CHAR_REGEX.test(cleaned)) {
    return 'Họ và tên không hợp lệ (chứa ký tự lặp vô nghĩa).';
  }

  const lowerWords = words.map((w) => w.toLowerCase());
  if (lowerWords.some((w) => JUNK_WORDS.has(w))) {
    return 'Vui lòng nhập họ và tên thật đúng định dạng (ví dụ: Nguyễn Văn A), không đặt tên hời hợt.';
  }

  // Chặn trường hợp lặp cùng 1 từ (vd: "Anh Anh", "Nguyen Nguyen")
  if (words.length === 2 && lowerWords[0] === lowerWords[1]) {
    return 'Vui lòng nhập đầy đủ Họ và Tên thật (ví dụ: Nguyễn Văn A).';
  }

  return null;
}

export function normalizeFullName(rawName) {
  return String(rawName || '')
    .trim()
    .replace(/\s+/g, ' ');
}
