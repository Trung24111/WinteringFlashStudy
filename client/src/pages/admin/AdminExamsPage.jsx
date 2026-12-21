import { useCallback, useEffect, useState } from 'react';
import { Search, Trash2, BarChart3, Lock, PlayCircle } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import Modal from '../../components/common/Modal';
import { examStatusLabel, formatDateTime, formatDurationMs } from '../../utils/format';

export default function AdminExamsPage() {
  const [exams, setExams] = useState([]);
  const [filters, setFilters] = useState({ search: '', mode: '', status: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal xem bảng điểm & ViolationLog của bất kỳ đề nào
  const [scoreModalData, setScoreModalData] = useState(null);

  const fetchExams = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/exams', { params: filters });
      setExams(res.data.exams);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchExams();
  }, [fetchExams]);

  const handleStatusChange = async (exam, status) => {
    try {
      await api.patch(`/admin/exams/${exam.id}/status`, { status });
      fetchExams();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleDelete = async (exam) => {
    if (!window.confirm(`Xóa vĩnh viễn đề thi "${exam.title}"?`)) return;
    try {
      await api.delete(`/admin/exams/${exam.id}`);
      fetchExams();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const openSubmissions = async (examId) => {
    try {
      const res = await api.get(`/exams/${examId}/submissions`);
      setScoreModalData(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Quản lý đề thi toàn hệ thống</h1>
        <p className="text-sm text-slate-500">Lọc, ép đóng đề, xóa đề vi phạm và kiểm tra bảng điểm / vi phạm.</p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm theo tên đề hoặc mã đề..."
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={filters.mode}
          onChange={(e) => setFilters((f) => ({ ...f, mode: e.target.value }))}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
        >
          <option value="">Tất cả chế độ</option>
          <option value="STANDARD">STANDARD</option>
          <option value="PDF">PDF</option>
        </select>
        <select
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="PUBLISHED">Đang mở</option>
          <option value="DRAFT">Bản nháp</option>
          <option value="CLOSED">Đã đóng</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-4 py-3">Đề thi</th>
                <th className="text-left px-4 py-3">Giáo viên</th>
                <th className="text-left px-4 py-3">Chế độ / Timer</th>
                <th className="text-left px-4 py-3">Trạng thái</th>
                <th className="text-center px-4 py-3">Câu / Bài nộp</th>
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
              ) : exams.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Không có đề thi nào.
                  </td>
                </tr>
              ) : (
                exams.map((exam) => (
                  <tr key={exam.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{exam.title}</p>
                      <p className="text-xs text-slate-500 font-mono">{exam.examCode}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{exam.teacher.fullName}</p>
                      <p className="text-xs text-slate-500">{exam.class?.name || 'Công khai mã đề'}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 mr-1.5">
                        {exam.mode}
                      </span>
                      <span className="text-blue-700 font-semibold">{exam.perQuestionSeconds}s/câu</span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          exam.status === 'PUBLISHED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : exam.status === 'CLOSED'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {examStatusLabel(exam.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center text-xs text-slate-600">
                      {exam._count.questions} câu • {exam._count.submissions} lượt
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openSubmissions(exam.id)}
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50"
                          title="Xem bảng điểm & ViolationLog"
                        >
                          <BarChart3 className="w-4 h-4" />
                        </button>
                        {exam.status !== 'CLOSED' ? (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(exam, 'CLOSED')}
                            className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50"
                            title="Ép đóng đề"
                          >
                            <Lock className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(exam, 'PUBLISHED')}
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                            title="Mở lại đề"
                          >
                            <PlayCircle className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(exam)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                          title="Xóa đề thi"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Bảng điểm & Vi phạm */}
      <Modal
        open={Boolean(scoreModalData)}
        onClose={() => setScoreModalData(null)}
        title={`Bảng điểm: ${scoreModalData?.exam?.title || ''}`}
        maxWidth="max-w-4xl"
      >
        {scoreModalData && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Tổng lượt làm</p>
                <p className="text-lg font-bold text-slate-900">{scoreModalData.summary.totalSubmissions}</p>
              </div>
              <div className="rounded-xl bg-blue-50 p-3">
                <p className="text-xs text-blue-700">Điểm trung bình</p>
                <p className="text-lg font-bold text-blue-800">
                  {scoreModalData.summary.averageScore ?? '—'}
                </p>
              </div>
              <div className="rounded-xl bg-red-50 p-3">
                <p className="text-xs text-red-700">Tổng vi phạm tab</p>
                <p className="text-lg font-bold text-red-700">{scoreModalData.summary.totalViolations}</p>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase">
                  <tr>
                    <th className="text-left px-3 py-2.5">Học sinh</th>
                    <th className="text-center px-3 py-2.5">Điểm</th>
                    <th className="text-center px-3 py-2.5">Đúng / Sai / Hết giờ</th>
                    <th className="text-center px-3 py-2.5">Thời gian</th>
                    <th className="text-left px-3 py-2.5">Vi phạm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scoreModalData.submissions.map((sub) => (
                    <tr key={sub.id}>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-900">{sub.student.fullName}</p>
                        <p className="text-slate-500">{sub.student.email}</p>
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold text-blue-700">
                        {sub.score !== null ? sub.score.toFixed(1) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="text-emerald-700 font-semibold">{sub.correctCount ?? 0}</span> /{' '}
                        <span className="text-red-600 font-semibold">{sub.wrongCount ?? 0}</span> /{' '}
                        <span className="text-amber-600 font-semibold">{sub.unansweredCount ?? 0}</span>
                      </td>
                      <td className="px-3 py-2.5 text-center">{formatDurationMs(sub.totalDurationMs)}</td>
                      <td className="px-3 py-2.5">
                        {sub.violations.length === 0 ? (
                          <span className="text-slate-400">0</span>
                        ) : (
                          <div className="space-y-1">
                            {sub.violations.map((v) => (
                              <div key={v.id} className="text-red-700">
                                <strong>{v.type}</strong> ({formatDateTime(v.occurredAt)})
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {scoreModalData.submissions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                        Chưa có bài nộp nào.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
