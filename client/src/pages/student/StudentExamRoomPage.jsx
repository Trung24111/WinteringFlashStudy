import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Flag,
  Lock,
  ShieldAlert,
  Snowflake,
  Zap,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import Modal from '../../components/common/Modal';
import PdfBlobViewer from '../../components/exam/PdfBlobViewer';
import ThemeToggleButton from '../../components/common/ThemeToggleButton';
import AnnouncementBanner from '../../components/common/AnnouncementBanner';

export default function StudentExamRoomPage() {
  const { id: submissionId } = useParams();
  const navigate = useNavigate();

  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Đồng bộ đồng hồ chính xác với server (serverTime - Date.now())
  const serverOffsetRef = useRef(0);
  const [remainingMs, setRemainingMs] = useState(10000);
  const [answering, setAnswering] = useState(false);
  const [pendingOption, setPendingOption] = useState(null);
  const [flashCorrect, setFlashCorrect] = useState(false);

  // Chống gọi /advance nhiều lần cùng lúc
  const advancingRef = useRef(false);

  // Anti-cheat popup & debounce
  const [violationPopup, setViolationPopup] = useState('');
  const lastViolationAtRef = useRef(0);

  // Modal xác nhận kết thúc sớm
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const applyServerState = useCallback(
    (payload) => {
      if (payload.serverTime) {
        serverOffsetRef.current = new Date(payload.serverTime).getTime() - Date.now();
      }
      setState(payload);

      if (payload.submission?.status !== 'IN_PROGRESS') {
        navigate(`/app/submissions/${submissionId}/result`, { replace: true });
        return;
      }

      if (payload.currentQuestion?.expiresAt) {
        const serverNow = Date.now() + serverOffsetRef.current;
        const left = Math.max(0, new Date(payload.currentQuestion.expiresAt).getTime() - serverNow);
        setRemainingMs(left);
      }
    },
    [navigate, submissionId]
  );

  // Tải trạng thái ban đầu (chịu được F5 kể cả khi đang đóng băng)
  useEffect(() => {
    let mounted = true;
    setLoading(true);
    api
      .get(`/submissions/${submissionId}`)
      .then((res) => {
        if (mounted) applyServerState(res.data);
      })
      .catch((err) => {
        if (mounted) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [submissionId, applyServerState]);

  // Vòng lặp đồng hồ đếm ngược 10s/câu (50ms tick mượt mà) + tự gọi /advance khi về 0s
  useEffect(() => {
    if (!state || state.submission?.status !== 'IN_PROGRESS' || !state.currentQuestion?.expiresAt) {
      return undefined;
    }

    const expiresMs = new Date(state.currentQuestion.expiresAt).getTime();
    advancingRef.current = false;

    const timer = setInterval(async () => {
      const serverNow = Date.now() + serverOffsetRef.current;
      const left = Math.max(0, expiresMs - serverNow);
      setRemainingMs(left);

      if (left <= 0 && !advancingRef.current) {
        advancingRef.current = true;
        try {
          const res = await api.post(`/submissions/${submissionId}/advance`);
          if (res.data.state) {
            applyServerState(res.data.state);
          }
        } catch (err) {
          advancingRef.current = false;
          setError(getErrorMessage(err));
        }
      }
    }, 100);

    return () => clearInterval(timer);
  }, [state, submissionId, applyServerState]);

  // Giám sát chống gian lận (visibilitychange & window blur, debounce 1.5s)
  useEffect(() => {
    if (!state?.exam?.antiCheatEnabled || state?.submission?.status !== 'IN_PROGRESS') {
      return undefined;
    }

    const reportViolation = async (type, note) => {
      const now = Date.now();
      if (now - lastViolationAtRef.current < 1500) return;
      lastViolationAtRef.current = now;

      try {
        const res = await api.post(`/submissions/${submissionId}/violation`, { type, note });
        setState((prev) =>
          prev
            ? {
                ...prev,
                submission: { ...prev.submission, violationCount: res.data.violationCount },
              }
            : prev
        );
        setViolationPopup(
          type === 'TAB_HIDDEN'
            ? 'Cảnh báo: Hệ thống phát hiện bạn vừa chuyển sang tab khác!'
            : 'Cảnh báo: Cửa sổ phòng thi vừa bị mất tiêu điểm!'
        );
      } catch {
        // Bỏ qua lỗi mạng thoáng qua
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        reportViolation('TAB_HIDDEN', `Rời tab tại câu ${(state.currentQuestion?.index ?? 0) + 1}`);
      }
    };

    const onBlur = () => {
      reportViolation('WINDOW_BLUR', `Mất tiêu điểm cửa sổ tại câu ${(state.currentQuestion?.index ?? 0) + 1}`);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
    };
  }, [state?.exam?.antiCheatEnabled, state?.submission?.status, state?.currentQuestion?.index, submissionId]);

  // Chọn đáp án A/B/C/D
  const handleSelectOption = async (optionKey) => {
    if (!state?.currentQuestion || state.currentQuestion.isLocked || answering || remainingMs <= 0) {
      return;
    }

    setAnswering(true);
    setPendingOption(optionKey);
    setError('');
    try {
      const res = await api.post(`/submissions/${submissionId}/answer`, {
        selectedOption: optionKey,
      });

      if (res.data.isCorrect) {
        // Hiệu ứng xác nhận xanh rất ngắn (~100ms) rồi chuyển ngay sang câu mới
        setFlashCorrect(true);
        setTimeout(() => {
          setFlashCorrect(false);
          setPendingOption(null);
          if (res.data.state) applyServerState(res.data.state);
        }, 100);
      } else {
        // Trả lời sai -> đóng băng ngay lập tức, đồng hồ vẫn đếm về 0s
        setPendingOption(null);
        if (res.data.state) applyServerState(res.data.state);
      }
    } catch (err) {
      setPendingOption(null);
      // Nếu backend trả 423 Locked -> đồng bộ lại state đóng băng
      if (err?.response?.status === 423) {
        const refreshed = await api.get(`/submissions/${submissionId}`).catch(() => null);
        if (refreshed?.data) applyServerState(refreshed.data);
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setAnswering(false);
    }
  };

  const handleFinishEarly = async () => {
    setFinishing(true);
    try {
      await api.post(`/submissions/${submissionId}/finish`);
      navigate(`/app/submissions/${submissionId}/result`, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
      setFinishing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-9 h-9 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-600 font-medium">Đang đồng bộ đồng hồ phòng thi...</p>
        </div>
      </div>
    );
  }

  if (!state || !state.currentQuestion) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-red-200 p-6 text-center space-y-3">
          <p className="text-sm text-red-700 font-medium">{error || 'Không thể tải câu hỏi hiện tại.'}</p>
          <button
            type="button"
            onClick={() => navigate('/app/student/dashboard')}
            className="rounded-xl bg-blue-600 text-white px-4 py-2 text-sm font-semibold"
          >
            Về trang học tập
          </button>
        </div>
      </div>
    );
  }

  const { exam, submission, currentQuestion, progressGrid } = state;
  const totalSec = exam.perQuestionSeconds || 10;
  const isLocked = currentQuestion.isLocked;
  const barTotalSec = isLocked && exam.freezeSeconds ? exam.freezeSeconds : totalSec;
  const secondsLeft = remainingMs / 1000;
  const progressPct = Math.min(100, Math.max(0, (secondsLeft / barTotalSec) * 100));
  const isUrgent = secondsLeft <= 3;
  const isWarn = secondsLeft > 3 && secondsLeft <= 6;

  const timerColorText = isLocked
    ? 'text-red-600'
    : isUrgent
      ? 'text-red-600'
      : isWarn
        ? 'text-amber-600'
        : 'text-emerald-600';

  const timerBarColor = isLocked
    ? 'bg-red-600'
    : isUrgent
      ? 'bg-red-500'
      : isWarn
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex flex-col">
      <AnnouncementBanner floatingOnly />
      {/* Focused Exam Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="font-bold text-sm text-slate-900 truncate">{exam.title}</p>
            <p className="text-[11px] text-slate-500">
              Mã đề: {exam.examCode} • {totalSec}s / câu
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <ThemeToggleButton />
          {exam.antiCheatEnabled && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              <ShieldAlert className="w-3.5 h-3.5" /> Vi phạm: {submission.violationCount}
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" /> Đúng: {submission.correctCount}
          </span>
        </div>
      </header>

      {/* Main 2-Column Exam Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-12 gap-6 items-start">
        {/* CỘT TRÁI: Chỉ hiển thị DUY NHẤT câu hỏi hiện tại (hoặc PDF Viewer ở chế độ PDF) */}
        <div className="lg:col-span-8 space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</div>
          )}

          {submission.consecutiveTimeouts >= 2 && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs sm:text-sm text-amber-900 font-medium flex items-center justify-between gap-2">
              <span>
                ⚠️ Bạn đã bỏ qua <strong>{submission.consecutiveTimeouts}/{submission.maxConsecutiveTimeouts || 5} câu liên tiếp</strong>. Bỏ qua đủ {submission.maxConsecutiveTimeouts || 5} câu liên tiếp hệ thống sẽ tự động nộp bài và chấm điểm!
              </span>
            </div>
          )}

          {exam.mode === 'PDF' ? (
            <PdfBlobViewer examId={exam.id} className="h-[640px]" />
          ) : (
            <div
              className={`bg-white rounded-2xl border-2 p-6 sm:p-8 shadow-sm transition-all ${
                flashCorrect
                  ? 'border-emerald-500 bg-emerald-50/40'
                  : isLocked
                    ? 'border-red-500 bg-red-50/20 animate-freeze-shake'
                    : 'border-slate-200'
              }`}
            >
              {/* Banner đóng băng khi trả lời sai */}
              {isLocked && (
                <div className="mb-5 rounded-xl bg-red-600 text-white px-4 py-3.5 flex items-center justify-between gap-3 shadow-sm">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                      <Lock className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-sm flex items-center gap-1.5">
                        <Snowflake className="w-4 h-4" /> Sai rồi!{' '}
                        {currentQuestion.correctOption && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500 text-white text-xs font-extrabold">
                            Đáp án đúng: {currentQuestion.correctOption}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-red-100 mt-0.5">
                        Đang đóng băng chờ hết giờ câu hiện tại — tự động chuyển câu khi đồng hồ về 0s.
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xl font-black shrink-0">{secondsLeft.toFixed(1)}s</span>
                </div>
              )}

              {/* Banner xác nhận xanh ngắn khi trả lời đúng */}
              {flashCorrect && (
                <div className="mb-5 rounded-xl bg-emerald-600 text-white px-4 py-3 flex items-center gap-2 font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5" /> Chính xác! Đang chuyển sang câu tiếp theo...
                </div>
              )}

              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-blue-50 text-blue-700">
                  Câu {currentQuestion.index + 1} / {currentQuestion.total}
                </span>
                <span className="text-xs text-slate-500 font-medium">{currentQuestion.points} điểm</span>
              </div>

              <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-relaxed mb-6">
                {currentQuestion.content}
              </h2>

              <div className="grid gap-3">
                {currentQuestion.options.map((opt) => {
                  const isPicked = currentQuestion.selectedOption === opt.key;
                  const isPending = pendingOption === opt.key;
                  const isCorrectReveal = isLocked && currentQuestion.correctOption === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={isLocked || answering || flashCorrect}
                      onClick={() => handleSelectOption(opt.key)}
                      className={`w-full text-left rounded-xl border-2 px-4 py-3.5 flex items-center justify-between gap-3.5 transition-all ${
                        isLocked
                          ? isCorrectReveal
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900 cursor-not-allowed shadow-xs'
                            : isPicked
                              ? 'border-red-500 bg-red-50 text-red-900 cursor-not-allowed'
                              : 'border-slate-200 bg-slate-100/70 text-slate-400 cursor-not-allowed opacity-70'
                          : isPending
                            ? 'border-blue-600 bg-blue-50 text-blue-900 scale-[0.99]'
                            : 'border-slate-200 bg-white hover:border-[#2563EB] hover:bg-blue-50/60 active:scale-[0.99] cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${
                            isCorrectReveal
                              ? 'bg-emerald-600 text-white'
                              : isLocked && isPicked
                                ? 'bg-red-600 text-white'
                                : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {opt.key}
                        </span>
                        <span className="text-sm sm:text-base font-medium">{opt.text}</span>
                      </div>
                      {isCorrectReveal && (
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-600 text-white shrink-0">
                          ✓ Đáp án đúng
                        </span>
                      )}
                      {isLocked && isPicked && !isCorrectReveal && (
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-red-600 text-white shrink-0">
                          Bạn chọn
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {isLocked && currentQuestion.explanation && (
                <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm text-emerald-900">
                  <strong>Lời giải:</strong> {currentQuestion.explanation}
                </div>
              )}
            </div>
          )}
        </div>

        {/* CỘT PHẢI (STICKY): Đồng hồ 10s, Phiếu chọn cho chế độ PDF, Lưới trạng thái chỉ đọc & Kết thúc sớm */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
          {/* Đồng hồ đếm ngược 10s */}
          <div
            className={`bg-white rounded-2xl border-2 p-5 shadow-xs ${
              isLocked ? 'border-red-400 bg-red-50/30' : isUrgent ? 'border-red-300' : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4" /> Thời gian câu hiện tại
              </span>
              <span>
                Câu {currentQuestion.index + 1}/{currentQuestion.total}
              </span>
            </div>

            <div className="flex items-baseline justify-center gap-1 my-2">
              <span className={`font-mono text-5xl font-black tracking-tight ${timerColorText}`}>
                {secondsLeft.toFixed(1)}
              </span>
              <span className="text-lg font-bold text-slate-400">s</span>
            </div>

            <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden mt-3">
              <div
                className={`h-full transition-all duration-75 ${timerBarColor}`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {isLocked && (
              <p className="mt-3 text-xs font-semibold text-red-700 text-center flex items-center justify-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Đang đóng băng — chờ hết giờ để qua câu
              </p>
            )}
          </div>

          {/* Nếu là đề PDF: hiển thị khung chọn A/B/C/D cho duy nhất câu hiện tại ở cột phải */}
          {exam.mode === 'PDF' && (
            <div className={`bg-white rounded-2xl border-2 p-5 space-y-3 ${isLocked ? 'border-red-400 bg-red-50/20' : 'border-slate-200'}`}>
              <p className="font-bold text-sm text-slate-900">
                Chọn đáp án cho {currentQuestion.content}
              </p>
              {isLocked && (
                <div className="rounded-xl bg-red-600 text-white px-3 py-2 text-xs font-semibold flex items-center justify-between gap-1.5">
                  <span className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0" /> Sai rồi! Chờ hết giờ...
                  </span>
                  {currentQuestion.correctOption && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500 text-white font-bold">
                      Đúng: {currentQuestion.correctOption}
                    </span>
                  )}
                </div>
              )}
              <div className="grid grid-cols-4 gap-2">
                {['A', 'B', 'C', 'D'].map((opt) => {
                  const isPicked = currentQuestion.selectedOption === opt;
                  const isCorrectReveal = isLocked && currentQuestion.correctOption === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={isLocked || answering || flashCorrect}
                      onClick={() => handleSelectOption(opt)}
                      className={`h-12 rounded-xl border-2 font-bold text-base transition-all ${
                        isLocked
                          ? isCorrectReveal
                            ? 'border-emerald-600 bg-emerald-600 text-white cursor-not-allowed'
                            : isPicked
                              ? 'border-red-600 bg-red-600 text-white cursor-not-allowed'
                              : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                          : 'border-slate-200 hover:border-blue-600 hover:bg-blue-50 text-slate-800'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Lưới trạng thái câu hỏi CHỈ ĐỌC (không bấm nhảy câu) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm text-slate-900">Tiến độ làm bài (chỉ xem)</h3>
              <span className="text-xs text-slate-500">Không quay lại</span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {progressGrid.map((cell) => {
                let cls = 'bg-slate-100 text-slate-500 border-slate-200';
                if (cell.status === 'CORRECT') cls = 'bg-emerald-500 text-white border-emerald-600';
                else if (cell.status === 'WRONG') cls = 'bg-red-500 text-white border-red-600';
                else if (cell.status === 'TIMED_OUT') cls = 'bg-amber-500 text-white border-amber-600';
                else if (cell.status === 'FROZEN') cls = 'bg-red-600 text-white border-red-700 ring-2 ring-red-200';
                else if (cell.status === 'CURRENT') cls = 'bg-[#2563EB] text-white border-blue-700 ring-2 ring-blue-200';

                return (
                  <div
                    key={cell.index}
                    className={`h-9 rounded-lg border flex items-center justify-center text-xs font-bold select-none ${cls}`}
                  >
                    {cell.status === 'FROZEN' ? <Lock className="w-3.5 h-3.5" /> : cell.index + 1}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-emerald-500" /> Đúng
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-red-500" /> Sai / Đóng băng
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-amber-500" /> Hết giờ
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-blue-600" /> Hiện tại
              </span>
            </div>
          </div>

          {/* Nút Kết thúc sớm */}
          <button
            type="button"
            onClick={() => setFinishModalOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 font-semibold py-2.5 text-sm transition-colors"
          >
            <Flag className="w-4 h-4" /> Kết thúc sớm bài thi
          </button>
        </aside>
      </main>

      {/* Modal xác nhận kết thúc sớm */}
      <Modal
        open={finishModalOpen}
        onClose={() => setFinishModalOpen(false)}
        title="Xác nhận kết thúc sớm bài thi?"
      >
        <p className="text-sm text-slate-600">
          Các câu hỏi chưa làm sẽ được tính là bỏ trống (0 điểm). Bạn có chắc chắn muốn nộp bài ngay bây giờ?
        </p>
        <div className="flex justify-end gap-2 mt-5">
          <button
            type="button"
            onClick={() => setFinishModalOpen(false)}
            className="px-4 py-2 rounded-xl border border-slate-200 text-sm"
          >
            Tiếp tục làm bài
          </button>
          <button
            type="button"
            disabled={finishing}
            onClick={handleFinishEarly}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
          >
            {finishing ? 'Đang nộp...' : 'Nộp bài ngay'}
          </button>
        </div>
      </Modal>

      {/* Modal cảnh báo chống gian lận */}
      <Modal
        open={Boolean(violationPopup)}
        onClose={() => setViolationPopup('')}
        title="Cảnh báo giám sát phòng thi"
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{violationPopup}</p>
              <p className="text-xs mt-1">
                Hành vi này đã được ghi vào nhật ký vi phạm (Tổng vi phạm: {submission.violationCount}). Vui lòng giữ nguyên cửa sổ phòng thi.
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setViolationPopup('')}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold"
            >
              Tôi đã hiểu
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
