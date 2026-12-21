import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  KeyRound,
  User,
  AlertCircle,
  Repeat,
  ShieldCheck,
  BookOpen,
  GraduationCap,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import { getHomePathForRole, useAuth } from '../../context/AuthContext';
import { formatDateTime, roleLabel } from '../../utils/format';

export default function ProfilePage() {
  const { user, refreshUser, switchRole } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const [switchingRole, setSwitchingRole] = useState(false);
  const [roleMsg, setRoleMsg] = useState({ type: '', text: '' });

  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwdMsg, setPwdMsg] = useState({ type: '', text: '' });
  const [savingPwd, setSavingPwd] = useState(false);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setProfileMsg({ type: '', text: '' });
    setSavingProfile(true);
    try {
      await api.patch('/users/me/profile', { fullName });
      await refreshUser();
      setProfileMsg({ type: 'success', text: 'Đã cập nhật họ tên thành công.' });
    } catch (err) {
      setProfileMsg({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSwitchRole = async (nextRole) => {
    if (nextRole === user?.role) return;
    setRoleMsg({ type: '', text: '' });
    setSwitchingRole(true);
    try {
      const updatedUser = await switchRole(nextRole);
      window.location.replace(getHomePathForRole(updatedUser.role));
    } catch (err) {
      setRoleMsg({ type: 'error', text: getErrorMessage(err) });
      setSwitchingRole(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdMsg({ type: '', text: '' });

    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setPwdMsg({ type: 'error', text: 'Mật khẩu xác nhận không khớp.' });
      return;
    }

    setSavingPwd(true);
    try {
      await api.patch('/users/me/password', {
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword,
      });
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwdMsg({ type: 'success', text: 'Đổi mật khẩu thành công.' });
    } catch (err) {
      setPwdMsg({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Hồ sơ cá nhân</h1>
        <p className="text-sm text-slate-500 mt-1">
          Quản lý thông tin tài khoản, chuyển đổi vai trò (nếu là Admin gốc) và bảo mật mật khẩu.
        </p>
      </div>

      {/* Chuyển đổi vai trò cho tài khoản Admin gốc */}
      {user?.canSwitchRole && (
        <div className="bg-white rounded-2xl border-2 border-blue-200 dark:border-blue-800 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <Repeat className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Chuyển đổi vai trò (Tài khoản Admin gốc)</h2>
              <p className="text-xs text-slate-500">
                Vai trò hiện tại: <strong className="text-blue-600">{roleLabel(user.role)}</strong>. Bạn có thể chuyển qua lại giữa Admin, Giáo viên và Học sinh bất cứ lúc nào.
              </p>
            </div>
          </div>

          {roleMsg.text && (
            <div className="rounded-xl px-4 py-3 text-sm bg-red-50 text-red-700 border border-red-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{roleMsg.text}</span>
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-3">
            {[
              { role: 'ADMIN', label: 'Quản trị viên', sub: 'Giao diện /admin/*', icon: ShieldCheck },
              { role: 'TEACHER', label: 'Giáo viên', sub: 'Tạo lớp, ra đề, chấm điểm', icon: BookOpen },
              { role: 'STUDENT', label: 'Học sinh', sub: 'Vào lớp & thi 10s/câu', icon: GraduationCap },
            ].map((item) => {
              const Icon = item.icon;
              const isCurrent = user.role === item.role;
              return (
                <button
                  key={item.role}
                  type="button"
                  disabled={switchingRole || isCurrent}
                  onClick={() => handleSwitchRole(item.role)}
                  className={`text-left rounded-xl border-2 p-3.5 transition-all ${
                    isCurrent
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 cursor-default'
                      : 'border-slate-200 hover:border-blue-400 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                    <Icon className="w-4 h-4 text-blue-600" />
                    <span>{item.label}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{item.sub}</p>
                  {isCurrent && (
                    <span className="inline-block mt-2 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-blue-600 text-white">
                      Đang dùng
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Thông tin cơ bản */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-semibold text-slate-900">Thông tin tài khoản</h2>
            <p className="text-xs text-slate-500">
              Vai trò: <strong className="text-blue-700">{roleLabel(user?.role)}</strong> • Đăng nhập gần nhất:{' '}
              {formatDateTime(user?.lastLoginAt)}
            </p>
          </div>
        </div>

        {profileMsg.text && (
          <div
            className={`mb-4 rounded-xl px-4 py-3 text-sm flex items-center gap-2 ${
              profileMsg.type === 'success'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {profileMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{profileMsg.text}</span>
          </div>
        )}

        <form onSubmit={handleUpdateProfile} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tên đăng nhập / Email</label>
              <input
                type="text"
                disabled
                value={user?.email || ''}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Họ và tên</label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white font-semibold px-5 py-2.5 text-sm"
          >
            {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </form>
      </div>

      {/* Đổi mật khẩu */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-semibold text-slate-900">Đổi mật khẩu</h2>
            <p className="text-xs text-slate-500">Bắt buộc nhập đúng mật khẩu hiện tại để xác minh.</p>
          </div>
        </div>

        {pwdMsg.text && (
          <div
            className={`mb-4 rounded-xl px-4 py-3 text-sm flex items-center gap-2 ${
              pwdMsg.type === 'success'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {pwdMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{pwdMsg.text}</span>
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Mật khẩu hiện tại</label>
            <input
              type="password"
              required
              value={pwdForm.currentPassword}
              onChange={(e) => setPwdForm((p) => ({ ...p, currentPassword: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Mật khẩu mới</label>
              <input
                type="password"
                required
                minLength={6}
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm((p) => ({ ...p, newPassword: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nhập lại mật khẩu mới</label>
              <input
                type="password"
                required
                minLength={6}
                value={pwdForm.confirmPassword}
                onChange={(e) => setPwdForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPwd}
            className="rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold px-5 py-2.5 text-sm"
          >
            {savingPwd ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
          </button>
        </form>
      </div>
    </div>
  );
}
