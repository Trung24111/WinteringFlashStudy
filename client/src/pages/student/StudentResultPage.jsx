import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
  Lock,
  Trophy,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { formatDurationMs } from '../../utils/format';

export default function StudentResultPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/submissions/${id}/result`)
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="py-12 text-center text-sm text-slate-500">Đang tải kết quả bài thi...</div>;
  if (error || !data) {
    return <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">{error}</div>;
  }

  const { submission, exam, details, canSeeAnswers, showResultMode } = data;
  const backUrl = user?.role === 'TEACHER' ? `/app/teacher/exams/${exam.id}/submissions` : '/app/student/dashboard';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link to={backUrl} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" /> Quay lại
      </Link>

      {/* Score Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-[#2563EB] to-indigo-700 p-6 text-white flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-100">
              Kết quả bài làm • {exam.examCode}
            </p>
            <h1 className="text-2xl font-bold mt-1">{exam.title}</h1>
            <p className="text-sm text-blue-100 mt-1">
              Học sinh: <strong>{submission.student.fullName}</strong> • Lượt #{submission.attemptNumber}
            </p>
          </div>
          <div className="bg-white/15 backdrop-blur rounded-2xl px-6 py-4 text-center min-w-[140px]">
            <p className="text-xs uppercase tracking-wider text-blue-100 flex items-center justify-center gap-1">
              <Trophy className="w-3.5 h-3.5" /> Điểm số
            </p>
            <p className="text-4xl font-black mt-1">{submission.score?.toFixed(1) ?? '0.0'}</p>
            <p className="text-xs text-blue-100">Thang điểm 10</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-5 bg-slate-50 border-t border-slate-100 text-center">
          <div className="bg-white rounded-xl border border-emerald-200 p-3">
            <p className="text-[11px] font-semibold text-emerald-700 uppercase">Trả lời đúng</p>
            <p className="text-xl font-bold text-emerald-700 mt-0.5">{submission.correctCount}</p>
          </div>
          <div className="bg-white rounded-xl border border-red-200 p-3">
            <p className="text-[11px] font-semibold text-red-700 uppercase">Sai (đóng băng)</p>
            <p className="text-xl font-bold text-red-600 mt-0.5">{submission.wrongCount}</p>
          </div>
          <div className="bg-white rounded-xl border border-amber-200 p-3">
            <p className="text-[11px] font-semibold text-amber-700 uppercase">Hết giờ / Bỏ trống</p>
            <p className="text-xl font-bold text-amber-600 mt-0.5">{submission.unansweredCount}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-3">
            <p className="text-[11px] font-semibold text-slate-500 uppercase">Tổng thời gian</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{formatDurationMs(submission.totalDurationMs)}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-3">
            <p className="text-[11px] font-semibold text-slate-500 uppercase">Vi phạm tab</p>
            <p className={`text-xl font-bold mt-0.5 ${submission.violationCount > 0 ? 'text-red-600' : 'text-slate-800'}`}>
              {submission.violationCount}
            </p>
          </div>
        </div>
      </div>

      {!canSeeAnswers && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            {showResultMode === 'AFTER_CLOSE'
              ? 'Giáo viên cài đặt chỉ hiển thị đáp án đúng và lời giải sau khi đề thi đóng.'
              : 'Giáo viên đã ẩn đáp án đúng và lời giải cho đề thi này.'}
          </span>
        </div>
      )}

      {/* Chi tiết từng câu hỏi */}
      <div className="space-y-3">
        <h2 className="font-bold text-slate-900 text-lg">Chi tiết từng câu hỏi</h2>
        {details.map((item) => (
          <div key={item.questionId} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800">
                  Câu {item.index + 1}
                </span>
                {item.outcome === 'CORRECT' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Đúng
                  </span>
                ) : item.outcome === 'TIMED_OUT' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full">
                    <Clock className="w-3.5 h-3.5" /> Hết giờ không trả lời
                  </span>
                ) : item.outcome === 'WRONG_FROZEN' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700 bg-red-50 px-2.5 py-0.5 rounded-full">
                    <XCircle className="w-3.5 h-3.5" /> Sai (đã đóng băng)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                    Bỏ trống
                  </span>
                )}
              </div>
              <span className="text-xs text-slate-500">
                Thời gian trả lời: <strong>{item.timeSpentMs != null ? `${(item.timeSpentMs / 1000).toFixed(1)}s` : '—'}</strong>
              </span>
            </div>

            <p className="font-semibold text-slate-900 text-sm sm:text-base">{item.content}</p>

            <div className="grid sm:grid-cols-2 gap-2">
              {item.options.map((opt) => {
                const isSelected = item.selectedOption === opt.key;
                const isCorrectOpt = canSeeAnswers && item.correctOption === opt.key;

                let style = 'border-slate-200 bg-slate-50/50 text-slate-700';
                if (isCorrectOpt) style = 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold';
                else if (isSelected && !item.isCorrect) style = 'border-red-400 bg-red-50 text-red-900 font-semibold';

                return (
                  <div key={opt.key} className={`rounded-xl border px-3.5 py-2 text-sm flex items-center gap-2 ${style}`}>
                    <span className="font-bold">{opt.key}.</span>
                    <span className="flex-1">{opt.text}</span>
                    {isSelected && <span className="text-[10px] uppercase font-bold opacity-75">(Bạn chọn)</span>}
                  </div>
                );
              })}
            </div>

            {canSeeAnswers && item.explanation && (
              <div className="rounded-xl bg-blue-50/70 border border-blue-100 px-3.5 py-2.5 text-xs text-blue-900">
                <strong>Lời giải:</strong> {item.explanation}
              </div>
            )}
          </div>
        ))}
      </div>

      {data.violations?.length > 0 && (
        <div className="bg-white rounded-2xl border border-red-200 p-5 space-y-2">
          <h3 className="font-bold text-red-700 text-sm flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4" /> Nhật ký vi phạm ({data.violations.length})
          </h3>
          {data.violations.map((v) => (
            <p key={v.id} className="text-xs text-slate-600">
              • <strong>{v.type}</strong> — {v.note || 'Rời khỏi phòng thi'}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
