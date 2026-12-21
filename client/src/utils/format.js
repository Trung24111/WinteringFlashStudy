export function formatBytes(bytes = 0) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDurationMs(ms) {
  if (ms === null || ms === undefined) return '—';
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}p ${secs}s`;
}

export function roleLabel(role) {
  if (role === 'ADMIN') return 'Quản trị viên';
  if (role === 'TEACHER') return 'Giáo viên';
  if (role === 'STUDENT') return 'Học sinh';
  return role;
}

export function examStatusLabel(status) {
  if (status === 'PUBLISHED') return 'Đang mở';
  if (status === 'DRAFT') return 'Bản nháp';
  if (status === 'CLOSED') return 'Đã đóng';
  return status;
}

export function submissionStatusLabel(status) {
  if (status === 'IN_PROGRESS') return 'Đang làm';
  if (status === 'SUBMITTED') return 'Đã nộp';
  if (status === 'TIMED_OUT') return 'Hết giờ';
  return status;
}
