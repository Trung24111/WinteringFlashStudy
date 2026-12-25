import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Lock, Unlock, KeyRound, Trash2, Edit2, Ban } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/common/Modal';
import { formatDateTime, roleLabel } from '../../utils/format';

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [filters, setFilters] = useState({ search: '', role: '', status: '', page: 1 });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'TEACHER',
  });

  // Edit modal
  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({ fullName: '', email: '', role: 'STUDENT' });

  // Ban IP & Device modal
  const [banUser, setBanUser] = useState(null);
  const [banForm, setBanForm] = useState({ reason: '', banIp: true, banDevice: true, deleteUser: true });

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/users', { params: filters });
      setUsers(res.data.users);
      setPagination(res.data.pagination);
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/users', createForm);
      setCreateOpen(false);
      setCreateForm({ fullName: '', email: '', password: '', role: 'TEACHER' });
      setFeedback({ type: 'success', text: 'Tạo tài khoản mới thành công.' });
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/admin/users/${editUser.id}`, editForm);
      setEditUser(null);
      setFeedback({ type: 'success', text: 'Cập nhật tài khoản thành công.' });
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    }
  };

  const handleToggleStatus = async (u) => {
    const nextStatus = u.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE';
    try {
      await api.patch(`/admin/users/${u.id}/status`, { status: nextStatus });
      setFeedback({
        type: 'success',
        text: nextStatus === 'LOCKED' ? `Đã khóa tài khoản ${u.email}.` : `Đã mở khóa ${u.email}.`,
      });
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    }
  };

  const handleResetPassword = async (u) => {
    if (!window.confirm(`Đặt lại mật khẩu tạm ngẫu nhiên cho ${u.email}?`)) return;
    try {
      const res = await api.post(`/admin/users/${u.id}/reset-password`, {});
      setFeedback({
        type: 'success',
        text: `Mật khẩu tạm mới của ${u.email}: ${res.data.temporaryPassword}`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    }
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`Xóa vĩnh viễn tài khoản ${u.email}? Thao tác này không thể hoàn tác.`)) return;
    try {
      await api.delete(`/admin/users/${u.id}`);
      setFeedback({ type: 'success', text: `Đã xóa tài khoản ${u.email}.` });
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    }
  };

  const handleConfirmBan = async (e) => {
    e.preventDefault();
    if (!banUser) return;
    try {
      const res = await api.post(`/admin/users/${banUser.id}/ban`, {
        reason: banForm.reason.trim() || undefined,
        banIp: banForm.banIp,
        banDevice: banForm.banDevice,
        deleteUser: banForm.deleteUser,
      });
      setBanUser(null);
      setBanForm({ reason: '', banIp: true, banDevice: true, deleteUser: true });
      setFeedback({ type: 'success', text: res.data.message });
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quản lý người dùng</h1>
          <p className="text-sm text-slate-500">Tổng cộng {pagination.total} tài khoản trong hệ thống.</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold px-4 py-2.5 text-sm shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo tài khoản</span>
        </button>
      </div>

      {feedback.text && (
        <div
          className={`rounded-xl px-4 py-3 text-sm border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm theo họ tên hoặc email..."
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={filters.role}
          onChange={(e) => setFilters((f) => ({ ...f, role: e.target.value, page: 1 }))}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
        >
          <option value="">Tất cả vai trò</option>
          <option value="ADMIN">Quản trị viên</option>
          <option value="TEACHER">Giáo viên</option>
          <option value="STUDENT">Học sinh</option>
        </select>
        <select
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="LOCKED">Đang bị khóa</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-4 py-3">Người dùng</th>
                <th className="text-left px-4 py-3">Vai trò</th>
                <th className="text-left px-4 py-3">Trạng thái</th>
                <th className="text-left px-4 py-3">IP / Thiết bị gần nhất</th>
                <th className="text-right px-4 py-3">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Đang tải danh sách...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Không tìm thấy người dùng phù hợp.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {u.fullName}{' '}
                          {isSelf && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 ml-1">
                              Bạn
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                            u.role === 'ADMIN'
                              ? 'bg-slate-900 text-white'
                              : u.role === 'TEACHER'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {roleLabel(u.role)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                            u.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {u.status === 'ACTIVE' ? 'Hoạt động' : 'Đã khóa'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        <p>{formatDateTime(u.lastLoginAt)}</p>
                        {u.lastLoginIp && (
                          <p className="font-mono text-[11px] text-slate-600 mt-0.5">IP: {u.lastLoginIp}</p>
                        )}
                        {u.lastDeviceId && (
                          <p className="font-mono text-[10px] text-slate-400 truncate max-w-[160px]" title={u.lastDeviceId}>
                            Máy: {u.lastDeviceId}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditUser(u);
                              setEditForm({ fullName: u.fullName, email: u.email, role: u.role });
                            }}
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                            title="Chỉnh sửa"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => handleToggleStatus(u)}
                            className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 disabled:opacity-30"
                            title={u.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa'}
                          >
                            {u.status === 'ACTIVE' ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            disabled={isSelf || u.role === 'ADMIN'}
                            onClick={() => {
                              setBanUser(u);
                              setBanForm({
                                reason: '',
                                banIp: Boolean(u.lastLoginIp),
                                banDevice: Boolean(u.lastDeviceId),
                                deleteUser: true,
                              });
                            }}
                            className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-50 disabled:opacity-30"
                            title="Ban IP & Thiết bị (chặn đăng ký lại)"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetPassword(u)}
                            className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50"
                            title="Đặt lại mật khẩu tạm"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => handleDelete(u)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-30"
                            title="Xóa tài khoản"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Trang {pagination.page} / {pagination.totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
            >
              Sau
            </button>
          </div>
        </div>
      </div>

      {/* Create User Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Tạo tài khoản mới">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Họ tên</label>
            <input
              type="text"
              required
              value={createForm.fullName}
              onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={createForm.email}
              onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Mật khẩu</label>
            <input
              type="password"
              required
              minLength={6}
              value={createForm.password}
              onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Vai trò</label>
            <select
              value={createForm.role}
              onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="STUDENT">Học sinh</option>
              <option value="TEACHER">Giáo viên</option>
              <option value="ADMIN">Quản trị viên</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
            >
              Tạo ngay
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal open={Boolean(editUser)} onClose={() => setEditUser(null)} title="Chỉnh sửa người dùng">
        <form onSubmit={handleUpdate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Họ tên</label>
            <input
              type="text"
              required
              value={editForm.fullName}
              onChange={(e) => setEditForm((f) => ({ ...f, fullName: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={editForm.email}
              onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Vai trò</label>
            <select
              value={editForm.role}
              disabled={editUser?.id === currentUser?.id}
              onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
            >
              <option value="STUDENT">Học sinh</option>
              <option value="TEACHER">Giáo viên</option>
              <option value="ADMIN">Quản trị viên</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditUser(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
            >
              Lưu thay đổi
            </button>
          </div>
        </form>
      </Modal>
      {/* Ban IP & Device Modal */}
      <Modal
        open={Boolean(banUser)}
        onClose={() => setBanUser(null)}
        title={`Ban IP & Thiết bị — ${banUser?.fullName || ''}`}
      >
        <form onSubmit={handleConfirmBan} className="space-y-4">
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800 space-y-1">
            <p className="font-semibold">Tài khoản: {banUser?.email}</p>
            <p className="font-mono">IP gần nhất: {banUser?.lastLoginIp || 'Chưa ghi nhận'}</p>
            <p className="font-mono truncate">Mã máy: {banUser?.lastDeviceId || 'Chưa ghi nhận'}</p>
          </div>

          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                disabled={!banUser?.lastLoginIp}
                checked={banForm.banIp}
                onChange={(e) => setBanForm((f) => ({ ...f, banIp: e.target.checked }))}
                className="w-4 h-4 rounded"
              />
              <span>Chặn địa chỉ IP ({banUser?.lastLoginIp || 'không có'})</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                disabled={!banUser?.lastDeviceId}
                checked={banForm.banDevice}
                onChange={(e) => setBanForm((f) => ({ ...f, banDevice: e.target.checked }))}
                className="w-4 h-4 rounded"
              />
              <span>Chặn mã thiết bị (ngăn đổi mạng vẫn đăng ký lại)</span>
            </label>
            <label className="flex items-center gap-2 text-red-700 font-medium cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={banForm.deleteUser}
                onChange={(e) => setBanForm((f) => ({ ...f, deleteUser: e.target.checked }))}
                className="w-4 h-4 rounded"
              />
              <span>Xóa luôn tài khoản này sau khi Ban (bỏ tích = chỉ Khóa)</span>
            </label>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Lý do Ban</label>
            <input
              type="text"
              placeholder="VD: Người lạ phá hoại / spam tài khoản..."
              value={banForm.reason}
              onChange={(e) => setBanForm((f) => ({ ...f, reason: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBanUser(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={!banForm.banIp && !banForm.banDevice}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-semibold"
            >
              Xác nhận Ban
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
