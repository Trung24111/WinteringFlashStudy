import { useEffect, useState } from 'react';
import { Bell, Plus, Save, Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [newAnn, setNewAnn] = useState({ title: '', content: '', level: 'INFO', isActive: true });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const loadAll = async () => {
    const [sRes, aRes] = await Promise.all([api.get('/admin/settings'), api.get('/admin/announcements')]);
    setSettings(sRes.data.settings);
    setAnnouncements(aRes.data.announcements);
  };

  useEffect(() => {
    loadAll().catch((err) => setMessage(getErrorMessage(err)));
  }, []);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const res = await api.patch('/admin/settings', {
        allowRegistration: settings.allowRegistration,
        defaultPerQuestionSeconds: Number(settings.defaultPerQuestionSeconds),
        maxPdfSizeMb: Number(settings.maxPdfSizeMb),
        maxDocSizeMb: Number(settings.maxDocSizeMb),
        maintenanceMode: settings.maintenanceMode,
      });
      setSettings(res.data.settings);
      setMessage('Đã lưu cấu hình hệ thống.');
    } catch (err) {
      setMessage(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAnn = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/announcements', newAnn);
      setNewAnn({ title: '', content: '', level: 'INFO', isActive: true });
      loadAll();
    } catch (err) {
      setMessage(getErrorMessage(err));
    }
  };

  const handleToggleAnn = async (ann) => {
    try {
      await api.patch(`/admin/announcements/${ann.id}`, { isActive: !ann.isActive });
      loadAll();
    } catch (err) {
      setMessage(getErrorMessage(err));
    }
  };

  const handleDeleteAnn = async (ann) => {
    if (!window.confirm('Xóa thông báo này?')) return;
    try {
      await api.delete(`/admin/announcements/${ann.id}`);
      loadAll();
    } catch (err) {
      setMessage(getErrorMessage(err));
    }
  };

  if (!settings) {
    return <div className="text-sm text-slate-500 py-8 text-center">Đang tải cấu hình...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Thông báo & Cấu hình hệ thống</h1>
        <p className="text-sm text-slate-500">Điều chỉnh thông số toàn cục và banner hiển thị cho người dùng.</p>
      </div>

      {message && (
        <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-800">{message}</div>
      )}

      {/* System Settings */}
      <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <h2 className="font-semibold text-slate-900">Cấu hình vận hành</h2>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Thời gian mặc định / câu (giây)
            </label>
            <input
              type="number"
              min={3}
              max={300}
              value={settings.defaultPerQuestionSeconds}
              onChange={(e) => setSettings((s) => ({ ...s, defaultPerQuestionSeconds: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Giới hạn PDF (MB)</label>
            <input
              type="number"
              min={1}
              max={100}
              value={settings.maxPdfSizeMb}
              onChange={(e) => setSettings((s) => ({ ...s, maxPdfSizeMb: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Giới hạn DOCX/TXT (MB)</label>
            <input
              type="number"
              min={1}
              max={50}
              value={settings.maxDocSizeMb}
              onChange={(e) => setSettings((s) => ({ ...s, maxDocSizeMb: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-2">
          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.allowRegistration}
              onChange={(e) => setSettings((s) => ({ ...s, allowRegistration: e.target.checked }))}
              className="w-4 h-4 rounded text-blue-600"
            />
            <span>Cho phép đăng ký tài khoản công khai</span>
          </label>

          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-red-700 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.maintenanceMode}
              onChange={(e) => setSettings((s) => ({ ...s, maintenanceMode: e.target.checked }))}
              className="w-4 h-4 rounded text-red-600"
            />
            <span>Bật chế độ bảo trì (chỉ Admin được truy cập)</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold px-5 py-2.5 text-sm"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
        </button>
      </form>

      {/* Announcements */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-blue-600" />
          <h2 className="font-semibold text-slate-900">Banner thông báo hệ thống</h2>
        </div>

        <form onSubmit={handleCreateAnn} className="grid sm:grid-cols-12 gap-3 bg-slate-50 p-4 rounded-xl">
          <input
            type="text"
            required
            placeholder="Tiêu đề thông báo..."
            value={newAnn.title}
            onChange={(e) => setNewAnn((a) => ({ ...a, title: e.target.value }))}
            className="sm:col-span-4 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Nội dung chi tiết..."
            value={newAnn.content}
            onChange={(e) => setNewAnn((a) => ({ ...a, content: e.target.value }))}
            className="sm:col-span-5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          />
          <select
            value={newAnn.level}
            onChange={(e) => setNewAnn((a) => ({ ...a, level: e.target.value }))}
            className="sm:col-span-1 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs"
          >
            <option value="INFO">INFO</option>
            <option value="WARNING">WARN</option>
          </select>
          <button
            type="submit"
            className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold px-3 py-2"
          >
            <Plus className="w-4 h-4" /> Thêm
          </button>
        </form>

        <div className="divide-y divide-slate-100">
          {announcements.map((ann) => (
            <div key={ann.id} className="py-3.5 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                      ann.level === 'WARNING' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {ann.level}
                  </span>
                  <p className="font-semibold text-slate-900 text-sm">{ann.title}</p>
                </div>
                <p className="text-xs text-slate-600 mt-1">{ann.content}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleAnn(ann)}
                  className={`text-xs font-semibold px-3 py-1 rounded-lg border ${
                    ann.isActive
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-slate-100 border-slate-200 text-slate-500'
                  }`}
                >
                  {ann.isActive ? 'Đang bật' : 'Đang ẩn'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteAnn(ann)}
                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
