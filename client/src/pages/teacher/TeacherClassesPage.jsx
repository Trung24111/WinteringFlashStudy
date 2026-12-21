import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Copy, Check, Users, FileText, Trash2, ArrowRight } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import Modal from '../../components/common/Modal';

export default function TeacherClassesPage() {
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });

  const fetchClasses = async () => {
    setLoading(true);
    try {
      const res = await api.get('/classes');
      setClasses(res.data.classes);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClasses();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/classes', form);
      setCreateOpen(false);
      setForm({ name: '', description: '' });
      fetchClasses();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleDelete = async (cls) => {
    if (!window.confirm(`Xóa lớp "${cls.name}"?`)) return;
    try {
      await api.delete(`/classes/${cls.id}`);
      fetchClasses();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const copyCode = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(''), 1800);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Lớp học của tôi</h1>
          <p className="text-sm text-slate-500">Tạo lớp, chia sẻ mã tham gia và quản lý danh sách học sinh.</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold px-4 py-2.5 text-sm shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo lớp mới</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">Đang tải danh sách lớp...</div>
      ) : classes.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <p className="text-slate-600 font-medium">Bạn chưa có lớp học nào.</p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-3 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm font-semibold"
          >
            Tạo lớp đầu tiên
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {classes.map((cls) => (
            <div
              key={cls.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4 hover:border-blue-300 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-bold text-slate-900 text-base">{cls.name}</h2>
                  <button
                    type="button"
                    onClick={() => handleDelete(cls)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                    title="Xóa lớp"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2">{cls.description || 'Không có mô tả.'}</p>

                <div className="mt-4 flex items-center justify-between rounded-xl bg-blue-50/70 border border-blue-100 px-3 py-2">
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-blue-600">Mã tham gia lớp</p>
                    <p className="font-mono text-sm font-bold text-blue-900">{cls.joinCode}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyCode(cls.joinCode)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-blue-200 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    {copiedCode === cls.joinCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" /> Đã chép
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Sao chép
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-slate-400" /> {cls._count.members} HS
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-slate-400" /> {cls._count.exams} đề
                  </span>
                </div>
                <Link
                  to={`/app/teacher/classes/${cls.id}`}
                  className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                >
                  Chi tiết <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Tạo lớp học mới">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tên lớp học</label>
            <input
              type="text"
              required
              minLength={2}
              placeholder="VD: Toán 12A2 — Luyện đề tốc độ"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Mô tả (tùy chọn)</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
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
              Tạo lớp
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
