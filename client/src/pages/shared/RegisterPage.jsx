import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, GraduationCap, Zap } from 'lucide-react';
import { getHomePathForRole, useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../api/axios';
import ThemeToggleButton from '../../components/common/ThemeToggleButton';

const GMAIL_REGEX = /^[a-z0-9](?:[a-z0-9._%+-]{2,62}[a-z0-9])?@gmail\.com$/;
const VIETNAMESE_NAME_REGEX = /^[\p{L}]+(?:\s+[\p{L}]+)+$/u;
const REPEATED_CHAR_REGEX = /(.)\1{2,}/iu;
const JUNK_WORDS = new Set([
  'test', 'testing', 'user', 'admin', 'guest', 'demo',
  'abc', 'abcd', 'xyz', 'asdf', 'qwer', 'qwerty', 'zxcv',
  'haha', 'hihi', 'hehe', 'huhu', 'kaka', 'noname', 'unknown', 'anonymous',
]);

function validateRegistrationInputs({ fullName, email }) {
  const cleanedName = fullName.trim().replace(/\s+/g, ' ');
  if (cleanedName.length < 5 || cleanedName.length > 80 || !VIETNAMESE_NAME_REGEX.test(cleanedName)) {
    return 'Họ và tên phải gồm ít nhất 2 từ, chỉ chứa chữ cái tiếng Việt (ví dụ: Nguyễn Văn A).';
  }
  const words = cleanedName.split(' ');
  if (words.length < 2 || words.length > 6 || words[0].length < 2) {
    return 'Họ và tên phải có đầy đủ Họ và Tên (ví dụ: Nguyễn Văn A).';
  }
  if (words[0][0] !== words[0][0].toLocaleUpperCase('vi-VN')) {
    return 'Họ và tên phải viết hoa chữ cái đầu đúng định dạng (ví dụ: Nguyễn Văn A).';
  }
  const lowerWords = words.map((w) => w.toLowerCase());
  if (
    REPEATED_CHAR_REGEX.test(cleanedName) ||
    lowerWords.some((w) => JUNK_WORDS.has(w)) ||
    (words.length === 2 && lowerWords[0] === lowerWords[1])
  ) {
    return 'Vui lòng nhập họ và tên thật đúng định dạng (ví dụ: Nguyễn Văn A), không đặt tên hời hợt.';
  }

  const cleanedEmail = email.trim().toLowerCase();
  if (!GMAIL_REGEX.test(cleanedEmail)) {
    return 'Email đăng ký phải có dạng Gmail hợp lệ (ví dụ: abcd1234@gmail.com).';
  }
  return null;
}

export default function RegisterPage() {
  const { register, publicConfig } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const clientErr = validateRegistrationInputs(form);
    if (clientErr) {
      setError(clientErr);
      return;
    }

    setSubmitting(true);
    try {
      const user = await register({
        fullName: form.fullName.trim().replace(/\s+/g, ' '),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        role: 'STUDENT',
      });
      navigate(getHomePathForRole(user.role), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Đăng ký thất bại.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex items-center justify-center p-4 relative">
      <div className="absolute top-4 right-4">
        <ThemeToggleButton />
      </div>
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-blue-600 text-white shadow-lg mb-3">
            <Zap className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-white">Đăng ký Học sinh — WinteringFlashStudy</h1>
          <p className="text-sm text-slate-300 mt-1">
            Tạo tài khoản Học sinh để tham gia lớp và làm bài thi 10s/câu
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 sm:p-7">
          {!publicConfig.allowRegistration && (
            <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
              Tính năng đăng ký mới hiện đang tạm tắt bởi Quản trị viên.
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="mb-4 rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs text-blue-800 flex items-center gap-2">
            <GraduationCap className="w-4 h-4 shrink-0 text-blue-600" />
            <span>
              Tài khoản đăng ký mới có vai trò <strong>Học sinh</strong>. Tài khoản Giáo viên do Quản trị viên cấp.
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Họ và tên thật <span className="text-xs text-slate-400">(VD: Nguyễn Văn A)</span>
              </label>
              <input
                type="text"
                required
                minLength={5}
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="Nguyễn Văn A"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Gồm ít nhất 2 từ, viết hoa chữ cái đầu, không chứa số hay ký tự lạ.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Gmail đăng ký <span className="text-xs text-slate-400">(bắt buộc @gmail.com)</span>
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="abcd1234@gmail.com"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Mật khẩu (tối thiểu 6 ký tự)</label>
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !publicConfig.allowRegistration}
              className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white font-semibold py-2.5 text-sm transition-colors shadow-sm"
            >
              {submitting ? 'Đang tạo tài khoản...' : 'Đăng ký Học sinh'}
            </button>
          </form>

          <p className="text-center text-sm text-slate-600 mt-5">
            Đã có tài khoản?{' '}
            <Link to="/login" className="text-blue-600 font-semibold hover:underline">
              Đăng nhập
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
