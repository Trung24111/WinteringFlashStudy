import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Search, ShieldAlert, Eye } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import Modal from '../../components/common/Modal';
import { formatDateTime, formatDurationMs, submissionStatusLabel } from '../../utils/format';

export default function TeacherExamSubmissionsPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [filters, setFilters] = useState({ search: '', status: '', sortBy: 'score', sortDir: 'desc' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [violationModalSub, setViolationModalSub] = useState(null);

  const fetchSubmissions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/exams/${id}/submissions`, { params: filters });
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, filters]);

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  const handleExportCsv = async () => {
    try {
      const res = await api.get(`/exams/${id}/export-csv`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bang-diem-${data?.exam?.examCode || id}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (error && !data) {
    return <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">{error}</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/app/teacher/exams" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại kho đề
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">
            Bảng điểm: {data?.exam?.title || '...'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Mã đề: <span className="font-mono font-bold text-blue-700">{data?.exam?.examCode}</span> •{' '}
            {data?.exam?.perQuestionSeconds}s/câu
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-2.5 text-sm shadow-xs"
        >
          <Download className="w-4 h-4" />
          <span>Xuất CSV (UTF-8 BOM)</span>
        </button>
      </div>

      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 font-semibold uppercase">Tổng lượt nộp</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{data.summary.totalSubmissions}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 font-semibold uppercase">Điểm trung bình</p>
            <p className="text-2xl font-bold text-blue-700 mt-1">{data.summary.averageScore ?? '—'}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 font-semibold uppercase">Điểm cao nhất</p>
            <p className="text-2xl font-bold text-emerald-700 mt-1">{data.summary.highestScore ?? '—'}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 font-semibold uppercase">Tổng vi phạm tab</p>
            <p className="text-2xl font-bold text-red-600 mt-1">{data.summary.totalViolations}</p>
          </div>
        </div>
      )}

      {/* Bộ lọc */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm theo tên hoặc email học sinh..."
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="SUBMITTED">Đã nộp</option>
          <option value="TIMED_OUT">Hết giờ</option>
          <option value="IN_PROGRESS">Đang làm</option>
        </select>
        <select
          value={`${filters.sortBy}:${filters.sortDir}`}
          onChange={(e) => {
            const [sortBy, sortDir] = e.target.value.split(':');
            setFilters((f) => ({ ...f, sortBy, sortDir }));
          }}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
        >
          <option value="score:desc">Điểm cao → thấp</option>
          <option value="score:asc">Điểm thấp → cao</option>
          <option value="startedAt:desc">Mới nhất</option>
          <option value="violationCount:desc">Vi phạm nhiều nhất</option>
        </select>
      </div>

      {/* Bảng điểm */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-4 py-3">Học sinh</th>
                <th className="text-center px-4 py-3">Trạng thái</th>
                <th className="text-center px-4 py-3">Điểm (10)</th>
                <th className="text-center px-4 py-3">Đúng / Sai (đóng băng) / Hết giờ</th>
                <th className="text-center px-4 py-3">Thời gian thực tế</th>
                <th className="text-center px-4 py-3">Vi phạm</th>
                <th className="text-right px-4 py-3">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Đang tải bảng điểm...
                  </td>
                </tr>
              ) : !data || data.submissions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Chưa có bài làm nào.
                  </td>
                </tr>
              ) : (
                data.submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{sub.student.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {sub.student.email} • Lượt #{sub.attemptNumber}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {submissionStatusLabel(sub.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-blue-700 text-base">
                      {sub.score !== null ? sub.score.toFixed(1) : '—'}
                    </td>
                    <td className="px-4 py-3 text-center text-xs font-semibold">
                      <span className="text-emerald-700">{sub.correctCount ?? 0} đúng</span> •{' '}
                      <span className="text-red-600">{sub.wrongCount ?? 0} sai</span> •{' '}
                      <span className="text-amber-600">{sub.unansweredCount ?? 0} hết giờ</span>
                    </td>
                    <td className="px-4 py-3 text-center text-xs text-slate-600">
                      {formatDurationMs(sub.totalDurationMs)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {sub.violationCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => setViolationModalSub(sub)}
                          className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" /> {sub.violationCount}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {sub.status !== 'IN_PROGRESS' && (
                        <Link
                          to={`/app/submissions/${sub.id}/result`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                        >
                          <Eye className="w-3.5 h-3.5" /> Xem bài
                        </Link>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal chi tiết ViolationLog */}
      <Modal
        open={Boolean(violationModalSub)}
        onClose={() => setViolationModalSub(null)}
        title={`Nhật ký vi phạm — ${violationModalSub?.student?.fullName || ''}`}
      >
        <div className="space-y-2">
          {violationModalSub?.violations?.map((v) => (
            <div key={v.id} className="rounded-xl border border-red-100 bg-red-50/60 px-3.5 py-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-red-700">{v.type}</span>
                <span className="text-slate-500">{formatDateTime(v.occurredAt)}</span>
              </div>
              {v.note && <p className="text-slate-600 mt-1">{v.note}</p>}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
