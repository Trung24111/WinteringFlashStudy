import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Lock,
  Play,
  ShieldAlert,
  Snowflake,
  Zap,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';

export default function StudentExamLobbyPage() {
  const { examCode } = useParams();
  const navigate = useNavigate();

  const [exam, setExam] = useState(null);
  const [password, setPassword] = useState('');
  const [selectedCount, setSelectedCount] = useState('');
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    api
      .get(`/exams/lookup/${examCode}`)
      .then((res) => {
        const loaded = res.data.exam;
        setExam(loaded);
        if (loaded.questionLimit) {
          setSelectedCount(String(Math.min(loaded.questionLimit, loaded.totalQuestions)));
        } else {
          setSelectedCount(String(loaded.totalQuestions));
        }
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [examCode]);

  const handleStart = async (e) => {
    e.preventDefault();
    if (!exam) return;
    setError('');
    setStarting(true);
    try {
      const parsedCount =
        !exam.questionLimit && selectedCount
          ? Math.min(exam.totalQuestions, Math.max(1, Number(selectedCount) || exam.totalQuestions))
          : undefined;
      const res = await api.post(`/exams/${exam.id}/start`, {
        password: password || undefined,
        questionCount: parsedCount,
      });
      navigate(`/app/submissions/${res.data.submission.id}/room`, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">Đang kiểm tra thông tin phòng thi...</div>;
  }

  if (!exam) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-2xl border border-red-200 p-6 text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
        <p className="font-semibold text-slate-900">{error || 'Không tìm thấy đề thi.'}</p>
        <Link to="/app/student/dashboard" className="inline-block text-sm font-semibold text-blue-600 hover:underline">
          Quay lại trang học tập
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <Link to="/app/student/dashboard" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" /> Quay lại
      </Link>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-[#2563EB] to-indigo-700 p-6 text-white">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-100">
            <span>Mã đề: {exam.examCode}</span>
            <span>•</span>
            <span>{exam.mode === 'PDF' ? 'Đề PDF' : 'Trắc nghiệm chuẩn'}</span>
          </div>
          <h1 className="text-2xl font-bold mt-2">{exam.title}</h1>
          {exam.description && <p className="text-sm text-blue-100 mt-1.5">{exam.description}</p>}
        </div>

        <div className="p-6 space-y-5">
          {/* Thông số đề thi */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
              <p className="text-xs text-slate-500">Số câu làm bài</p>
              <p className="text-lg font-bold text-slate-900">
                {exam.questionLimit
                  ? `${Math.min(exam.questionLimit, exam.totalQuestions)} / ${exam.totalQuestions} câu`
                  : `${exam.totalQuestions} câu`}
              </p>
            </div>
            <div className="rounded-xl bg-blue-50 border border-blue-100 p-3">
              <p className="text-xs text-blue-700">Thời gian / câu</p>
              <p className="text-lg font-bold text-blue-800">{exam.perQuestionSeconds} giây</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
              <p className="text-xs text-slate-500">Lượt đã làm</p>
              <p className="text-lg font-bold text-slate-900">
                {exam.attemptsUsed} / {exam.maxAttempts ?? '∞'}
              </p>
            </div>
          </div>

          {/* Luật chơi 10s/câu */}
          <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 space-y-2.5 text-sm text-slate-800">
            <p className="font-bold text-blue-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" />
              Luật phòng thi tuần tự {exam.perQuestionSeconds} giây / câu
            </p>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
              <li className="flex items-start gap-2">
                <Zap className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-emerald-700">Trả lời ĐÚNG:</strong> Chuyển ngay lập tức sang câu hỏi tiếp theo với đồng hồ {exam.perQuestionSeconds}s mới.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Snowflake className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-red-700">Trả lời SAI:</strong>{' '}
                  {exam.freezeOnWrong
                    ? exam.freezeSeconds
                      ? `Hiển thị ngay đáp án đúng để bạn ghi nhớ và đóng băng đúng ${exam.freezeSeconds} giây trước khi chuyển câu (không được chọn lại).`
                      : `Hiển thị ngay đáp án đúng để bạn ghi nhớ, nhưng vẫn bị đóng băng đến hết ${exam.perQuestionSeconds} giây của câu đó (không được chọn lại).`
                    : 'Ghi nhận sai và chuyển ngay câu tiếp theo.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-amber-700">Tự động nộp bài:</strong> Nếu bỏ qua <strong>5 câu liên tiếp</strong> không chọn đáp án (hoặc thoát web không nộp), hệ thống sẽ tự động nộp bài và chấm điểm.
                </span>
              </li>
              {exam.antiCheatEnabled && (
                <li className="flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-amber-700">Giám sát chống gian lận đang BẬT:</strong> Rời tab hoặc mất tiêu điểm cửa sổ sẽ bị ghi vào nhật ký vi phạm.
                  </span>
                </li>
              )}
            </ul>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleStart} className="space-y-4">
            {/* Bốc ngẫu nhiên theo số câu đã chọn (nếu giáo viên không khóa cứng questionLimit) */}
            {!exam.questionLimit && !exam.activeSubmissionId && exam.totalQuestions > 1 && (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-bold text-indigo-900">
                    Bốc ngẫu nhiên theo số câu để tạo bài thi
                  </label>
                  <span className="text-xs font-semibold text-indigo-700">
                    Ngân hàng: {exam.totalQuestions} câu
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[10, 20, 30, 40, 50, 100]
                    .filter((n) => n < exam.totalQuestions)
                    .map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSelectedCount(String(preset))}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                          Number(selectedCount) === preset
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-400'
                        }`}
                      >
                        {preset} câu
                      </button>
                    ))}
                  <button
                    type="button"
                    onClick={() => setSelectedCount(String(exam.totalQuestions))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                      Number(selectedCount) === exam.totalQuestions
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-400'
                    }`}
                  >
                    Tất cả ({exam.totalQuestions} câu)
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600">Hoặc nhập số câu tùy chọn:</span>
                  <input
                    type="number"
                    min={1}
                    max={exam.totalQuestions}
                    required
                    value={selectedCount}
                    onChange={(e) => setSelectedCount(e.target.value)}
                    className="w-24 rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-sm font-bold text-indigo-900 text-center"
                  />
                  <span className="text-xs text-slate-500">/ {exam.totalQuestions} câu</span>
                </div>
              </div>
            )}

            {exam.hasPassword && !exam.activeSubmissionId && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-slate-500" /> Mật khẩu phòng thi
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu giáo viên đã cung cấp..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={starting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-3 text-base shadow-sm transition-colors"
            >
              <Play className="w-5 h-5" />
              <span>
                {starting
                  ? 'Đang vào phòng thi...'
                  : exam.activeSubmissionId
                    ? 'Tiếp tục bài làm đang dở'
                    : 'Bắt đầu làm bài ngay'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
