import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Clock,
  GraduationCap,
  KeyRound,
  Play,
  Trophy,
  CheckCircle2,
  ArrowRight,
  Zap,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import { formatDateTime, submissionStatusLabel } from '../../utils/format';

export default function StudentDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [joinCode, setJoinCode] = useState('');
  const [examCode, setExamCode] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard/student');
      setData(res.data);
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleJoinClass = async (e) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.post('/classes/join', { joinCode: joinCode.trim() });
      setJoinCode('');
      setFeedback({ type: 'success', text: res.data.message });
      loadDashboard();
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    }
  };

  const handleGoExam = (e) => {
    e.preventDefault();
    if (!examCode.trim()) return;
    navigate(`/app/exam/${examCode.trim().toUpperCase()}`);
  };

  if (loading) {
    return <div className="py-10 text-center text-sm text-slate-500">Đang tải trang học tập...</div>;
  }

  const s = data?.stats || { joinedClasses: 0, availableExams: 0, completedSubmissions: 0, averageScore: null };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Không gian học tập & Luyện đề 10s/câu</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Tham gia lớp bằng mã lớp hoặc nhập mã đề để vào phòng thi ngay.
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

      {/* Quick Actions: Tham gia lớp & Vào đề thi */}
      <div className="grid md:grid-cols-2 gap-4">
        <form onSubmit={handleJoinClass} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <BookOpen className="w-4 h-4 text-blue-600" />
            <span>Tham gia lớp học bằng mã lớp</span>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Nhập mã lớp (VD: CLS12A1)..."
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm uppercase font-mono"
            />
            <button
              type="submit"
              className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold px-4 py-2 text-sm"
            >
              Tham gia
            </button>
          </div>
        </form>

        <form onSubmit={handleGoExam} className="bg-white rounded-2xl border border-blue-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-blue-900 font-semibold text-sm">
            <KeyRound className="w-4 h-4 text-blue-600" />
            <span>Vào phòng thi bằng mã đề</span>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Nhập mã đề (VD: TOAN12-01)..."
              value={examCode}
              onChange={(e) => setExamCode(e.target.value)}
              className="flex-1 rounded-xl border border-blue-200 px-3.5 py-2 text-sm uppercase font-mono"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold px-4 py-2 text-sm"
            >
              <Play className="w-4 h-4" /> Vào thi
            </button>
          </div>
        </form>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-semibold uppercase">Lớp đã tham gia</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{s.joinedClasses}</p>
          </div>
          <GraduationCap className="w-7 h-7 text-blue-600 opacity-80" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-semibold uppercase">Đề đang mở</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{s.availableExams}</p>
          </div>
          <Zap className="w-7 h-7 text-amber-500 opacity-80" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-semibold uppercase">Bài đã hoàn thành</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{s.completedSubmissions}</p>
          </div>
          <CheckCircle2 className="w-7 h-7 text-emerald-600 opacity-80" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-semibold uppercase">Điểm trung bình</p>
            <p className="text-2xl font-bold text-blue-700 mt-1">{s.averageScore ?? '—'}</p>
          </div>
          <Trophy className="w-7 h-7 text-indigo-600 opacity-80" />
        </div>
      </div>

      {/* Đề thi đang mở trong các lớp */}
      <div className="space-y-3">
        <h2 className="font-bold text-slate-900 text-lg">Bài tập & Đề thi đang mở</h2>
        {data?.availableExams?.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            Hiện chưa có đề thi nào trong các lớp của bạn. Hãy tham gia lớp hoặc nhập mã đề trực tiếp ở trên.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.availableExams.map((exam) => (
              <div
                key={exam.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4 hover:border-blue-300 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {exam.perQuestionSeconds}s/câu
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {exam._count.questions} câu
                    </span>
                    {exam.antiCheatEnabled && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700">
                        Chống gian lận
                      </span>
                    )}
                  </div>
                  <h3 className="font-bold text-slate-900 mt-2">{exam.title}</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Lớp: {exam.class?.name || 'Tự do'} • GV: {exam.teacher.fullName}
                  </p>
                </div>
                <Link
                  to={`/app/exam/${exam.examCode}`}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold py-2.5 text-sm"
                >
                  <Play className="w-4 h-4" /> Vào phòng thi
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Lớp học đã tham gia & Lịch sử nộp bài */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">Lớp học của tôi ({data?.classes?.length || 0})</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {data?.classes?.map((cls) => (
              <Link
                key={cls.id}
                to={`/app/student/classes/${cls.id}`}
                className="px-5 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors"
              >
                <div>
                  <p className="font-semibold text-slate-900 text-sm">{cls.name}</p>
                  <p className="text-xs text-slate-500">
                    GV: {cls.teacher.fullName} • {cls._count.exams} đề thi
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </Link>
            ))}
            {(!data?.classes || data.classes.length === 0) && (
              <div className="px-5 py-8 text-center text-sm text-slate-400">Chưa tham gia lớp học nào.</div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">Lịch sử làm bài gần đây</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {data?.recentSubmissions?.map((sub) => (
              <div key={sub.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 text-sm truncate">{sub.exam.title}</p>
                  <p className="text-xs text-slate-500">
                    {formatDateTime(sub.startedAt)} • {submissionStatusLabel(sub.status)}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {sub.score !== null && (
                    <span className="font-bold text-blue-700 text-sm">{sub.score.toFixed(1)} đ</span>
                  )}
                  {sub.status === 'IN_PROGRESS' ? (
                    <Link
                      to={`/app/submissions/${sub.id}/room`}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-amber-100 text-amber-800"
                    >
                      Tiếp tục thi
                    </Link>
                  ) : (
                    <Link
                      to={`/app/submissions/${sub.id}/result`}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700"
                    >
                      Xem kết quả
                    </Link>
                  )}
                </div>
              </div>
            ))}
            {(!data?.recentSubmissions || data.recentSubmissions.length === 0) && (
              <div className="px-5 py-8 text-center text-sm text-slate-400">Bạn chưa làm bài thi nào.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
