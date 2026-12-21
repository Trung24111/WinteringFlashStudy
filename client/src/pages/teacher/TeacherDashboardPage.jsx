import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, FileText, Users, Activity, PlusCircle, ArrowRight } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import { formatDateTime } from '../../utils/format';

export default function TeacherDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/dashboard/teacher')
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="py-10 text-center text-sm text-slate-500">Đang tải tổng quan giáo viên...</div>;
  }
  if (error) {
    return <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">{error}</div>;
  }

  const s = data.stats;
  const cards = [
    { label: 'Lớp học đang dạy', value: s.totalClasses, icon: BookOpen, color: 'bg-blue-50 text-blue-600' },
    { label: 'Tổng lượt học sinh', value: s.totalStudentsInClasses, icon: Users, color: 'bg-indigo-50 text-indigo-600' },
    {
      label: 'Đề thi đang mở',
      value: `${s.publishedExams} / ${s.totalExams}`,
      icon: FileText,
      color: 'bg-emerald-50 text-emerald-600',
    },
    { label: 'Bài nộp hôm nay', value: s.submissionsToday, icon: Activity, color: 'bg-amber-50 text-amber-600' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bảng điều khiển Giáo viên</h1>
          <p className="text-sm text-slate-500 mt-0.5">Quản lý lớp học, ra đề trắc nghiệm 10s/câu và theo dõi kết quả.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/app/teacher/classes"
            className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2.5 text-sm"
          >
            Quản lý lớp
          </Link>
          <Link
            to="/app/teacher/exams/new"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold px-4 py-2.5 text-sm shadow-xs"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Tạo đề thi mới</span>
          </Link>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{c.label}</p>
                <p className="text-2xl font-bold text-slate-900 mt-1.5">{c.value}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${c.color}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Bài nộp gần đây */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Bài nộp gần đây</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3">Học sinh</th>
                  <th className="text-left px-4 py-3">Đề thi</th>
                  <th className="text-right px-4 py-3">Điểm</th>
                  <th className="text-right px-4 py-3">Nộp lúc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentSubmissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">{sub.student.fullName}</td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/app/teacher/exams/${sub.exam.id}/submissions`}
                        className="text-blue-600 hover:underline font-medium"
                      >
                        {sub.exam.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-blue-700">
                      {sub.score !== null ? sub.score.toFixed(1) : 'Đang làm'}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-500">
                      {formatDateTime(sub.submittedAt || sub.startedAt)}
                    </td>
                  </tr>
                ))}
                {data.recentSubmissions.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                      Chưa có học sinh nào nộp bài.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Đề thi gần đây */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Đề thi gần đây</h2>
            <Link to="/app/teacher/exams" className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1">
              Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentExams.map((exam) => (
              <div key={exam.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{exam.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Mã: <span className="font-mono font-semibold text-blue-700">{exam.examCode}</span> •{' '}
                    {exam._count.questions} câu • {exam.perQuestionSeconds}s/câu • {exam._count.submissions} lượt
                  </p>
                </div>
                <Link
                  to={`/app/teacher/exams/${exam.id}/submissions`}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 shrink-0"
                >
                  Bảng điểm
                </Link>
              </div>
            ))}
            {data.recentExams.length === 0 && (
              <div className="px-5 py-8 text-center text-sm text-slate-400">Bạn chưa tạo đề thi nào.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
