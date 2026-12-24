import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Copy, Check, BarChart3, Edit2, Trash2, ShieldAlert, Clock, Lock } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import { examStatusLabel } from '../../utils/format';

export default function TeacherExamsPage() {
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const fetchExams = async () => {
    setLoading(true);
    try {
      const res = await api.get('/exams');
      setExams(res.data.exams);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExams();
  }, []);

  const handleDelete = async (exam) => {
    if (!window.confirm(`Xóa vĩnh viễn đề thi "${exam.title}"?`)) return;
    try {
      await api.delete(`/exams/${exam.id}`);
      fetchExams();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const copyExamLink = (exam) => {
    const url = `${window.location.origin}/app/exam/${exam.examCode}`;
    navigator.clipboard.writeText(url);
    setCopiedId(exam.id);
    setTimeout(() => setCopiedId(''), 1800);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Kho đề thi của tôi</h1>
          <p className="text-sm text-slate-500">Quản lý đề thi trắc nghiệm 10s/câu, chia sẻ link/mã đề và xem bảng điểm.</p>
        </div>
        <Link
          to="/app/teacher/exams/new"
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold px-4 py-2.5 text-sm shadow-xs"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Tạo đề thi mới</span>
        </Link>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">Đang tải danh sách đề thi...</div>
      ) : exams.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <p className="text-slate-600 font-medium">Bạn chưa tạo đề thi nào.</p>
          <Link
            to="/app/teacher/exams/new"
            className="inline-block mt-3 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm font-semibold"
          >
            Tạo đề ngay
          </Link>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {exams.map((exam) => (
            <div
              key={exam.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          exam.status === 'PUBLISHED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : exam.status === 'CLOSED'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {examStatusLabel(exam.status)}
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {exam.mode}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                        <Clock className="w-3 h-3" /> {exam.perQuestionSeconds}s/câu
                      </span>
                      {exam.questionLimit && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                          Bốc {exam.questionLimit}/{exam._count.questions} câu
                        </span>
                      )}
                      {exam.freezeOnWrong && exam.freezeSeconds && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-red-50 text-red-700">
                          Đóng băng {exam.freezeSeconds}s
                        </span>
                      )}
                      {exam.antiCheatEnabled && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700">
                          <ShieldAlert className="w-3 h-3" /> Chống gian lận
                        </span>
                      )}
                      {exam.hasPassword && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-purple-50 text-purple-700">
                          <Lock className="w-3 h-3" /> Có mật khẩu
                        </span>
                      )}
                    </div>
                    <h2 className="font-bold text-slate-900 text-base mt-2">{exam.title}</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Mã đề: <span className="font-mono font-bold text-blue-700">{exam.examCode}</span> •{' '}
                      {exam._count.questions} câu • {exam._count.submissions} lượt làm
                      {exam.assignedClasses?.length > 0
                        ? ` • Lớp: ${exam.assignedClasses.map((c) => c.name).join(', ')}`
                        : exam.class
                          ? ` • Lớp: ${exam.class.name}`
                          : ''}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => copyExamLink(exam)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
                >
                  {copiedId === exam.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" /> Đã chép link thi
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Chép link thi
                    </>
                  )}
                </button>

                <div className="flex items-center gap-1.5">
                  <Link
                    to={`/app/teacher/exams/${exam.id}/submissions`}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100"
                  >
                    <BarChart3 className="w-3.5 h-3.5" /> Bảng điểm
                  </Link>
                  <Link
                    to={`/app/teacher/exams/${exam.id}/edit`}
                    className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                    title="Chỉnh sửa đề"
                  >
                    <Edit2 className="w-4 h-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDelete(exam)}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                    title="Xóa đề"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
