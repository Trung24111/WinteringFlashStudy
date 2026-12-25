import { useEffect, useState } from 'react';
import { Ban, Plus, Trash2, ShieldAlert, Globe, Laptop } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import { formatDateTime } from '../../utils/format';

export default function AdminBansPage() {
  const [bans, setBans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [form, setForm] = useState({ type: 'IP', value: '', reason: '' });
  const [submitting, setSubmitting] = useState(false);

  const loadBans = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/bans');
      setBans(res.data.bans || []);
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBans();
  }, []);

  const handleAddBan = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.post('/admin/bans', {
        type: form.type,
        value: form.value.trim(),
        reason: form.reason.trim() || undefined,
      });
      setForm({ type: 'IP', value: '', reason: '' });
      setFeedback({ type: 'success', text: res.data.message });
      loadBans();
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnban = async (ban) => {
    if (!window.confirm(`Gỡ chặn ${ban.type}: ${ban.value}?`)) return;
    try {
      const res = await api.delete(`/admin/bans/${ban.id}`);
      setFeedback({ type: 'success', text: res.data.message });
      loadBans();
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Chặn IP & Thiết bị (Ban List)</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Chặn địa chỉ IP hoặc mã thiết bị để ngăn người lạ đăng ký tài khoản mới hoặc đăng nhập lại sau khi bị xóa.
        </p>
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

      {/* Thêm Ban thủ công */}
      <form onSubmit={handleAddBan} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
        <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
          <ShieldAlert className="w-4 h-4 text-red-600" />
          <span>Thêm chặn IP hoặc Mã thiết bị thủ công</span>
        </div>

        <div className="grid sm:grid-cols-12 gap-3">
          <select
            value={form.type}
            onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
            className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
          >
            <option value="IP">Địa chỉ IP</option>
            <option value="DEVICE">Mã thiết bị</option>
          </select>
          <input
            type="text"
            required
            placeholder={form.type === 'IP' ? 'VD: 113.161.45.12' : 'VD: dev_... hoặc fp_...'}
            value={form.value}
            onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
            className="sm:col-span-4 rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
          />
          <input
            type="text"
            placeholder="Lý do chặn (tùy chọn)..."
            value={form.reason}
            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
            className="sm:col-span-4 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold px-4 py-2"
          >
            <Plus className="w-4 h-4" /> Chặn ngay
          </button>
        </div>
      </form>

      {/* Danh sách đã chặn */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-4 py-3">Loại</th>
                <th className="text-left px-4 py-3">IP / Mã thiết bị</th>
                <th className="text-left px-4 py-3">Tài khoản gốc</th>
                <th className="text-left px-4 py-3">Lý do</th>
                <th className="text-left px-4 py-3">Thời gian chặn</th>
                <th className="text-right px-4 py-3">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Đang tải danh sách chặn...
                  </td>
                </tr>
              ) : bans.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    <Ban className="w-7 h-7 mx-auto mb-2 opacity-40" />
                    Chưa có địa chỉ IP hay thiết bị nào bị chặn.
                  </td>
                </tr>
              ) : (
                bans.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          b.type === 'IP'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-purple-50 text-purple-700 border border-purple-200'
                        }`}
                      >
                        {b.type === 'IP' ? <Globe className="w-3 h-3" /> : <Laptop className="w-3 h-3" />}
                        {b.type === 'IP' ? 'IP' : 'Thiết bị'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">{b.value}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{b.sourceEmail || '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{b.reason || '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(b.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleUnban(b)}
                        className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Gỡ chặn
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
