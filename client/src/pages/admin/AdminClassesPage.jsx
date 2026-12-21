import { useCallback, useEffect, useState } from 'react';
import { Search, Trash2, Users, FileText } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import { formatDateTime } from '../../utils/format';

export default function AdminClassesPage() {
  const [classes, setClasses] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const fetchClasses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/classes', { params: { search } });
      setClasses(res.data.classes);
    } catch (err) {
      setMessage(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchClasses();
  }, [fetchClasses]);

  const handleDelete = async (cls) => {
    if (!window.confirm(`Xóa lớp học "${cls.name}"?`)) return;
    try {
      await api.delete(`/admin/classes/${cls.id}`);
      fetchClasses();
    } catch (err) {
      setMessage(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Quản lý lớp học toàn hệ thống</h1>
        <p className="text-sm text-slate-500">Giám sát toàn bộ lớp học, mã tham gia và giáo viên phụ trách.</p>
      </div>

      {message && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{message}</div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm theo tên lớp hoặc mã lớp..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-4 py-3">Lớp học</th>
                <th className="text-left px-4 py-3">Mã lớp</th>
                <th className="text-left px-4 py-3">Giáo viên</th>
                <th className="text-center px-4 py-3">Học sinh / Đề</th>
                <th className="text-left px-4 py-3">Ngày tạo</th>
                <th className="text-right px-4 py-3">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Đang tải...
                  </td>
                </tr>
              ) : classes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Chưa có lớp học nào.
                  </td>
                </tr>
              ) : (
                classes.map((cls) => (
                  <tr key={cls.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{cls.name}</p>
                      <p className="text-xs text-slate-500 line-clamp-1">{cls.description || '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-bold px-2 py-1 rounded bg-blue-50 text-blue-700">
                        {cls.joinCode}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{cls.teacher.fullName}</p>
                      <p className="text-xs text-slate-500">{cls.teacher.email}</p>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex items-center gap-3 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" /> {cls._count.members}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5" /> {cls._count.exams}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(cls.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(cls)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                        title="Xóa lớp"
                      >
                        <Trash2 className="w-4 h-4" />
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
