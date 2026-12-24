import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Upload,
  FileText,
  PenTool,
  Plus,
  Trash2,
  Download,
  AlertTriangle,
  Save,
  Sparkles,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import PdfBlobViewer from '../../components/exam/PdfBlobViewer';

function createEmptyQuestion(index) {
  return {
    content: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctOption: 'A',
    explanation: '',
    points: 1,
    orderIndex: index,
  };
}

export default function TeacherExamEditorPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { publicConfig } = useAuth();
  const isEdit = Boolean(id);

  // 3 chế độ tạo đề: DOC_UPLOAD | PDF | MANUAL
  const [creationTab, setCreationTab] = useState('MANUAL');
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState([]);

  const initialClassId = searchParams.get('classId');
  // Thông tin chung & Cấu hình phòng thi
  const [meta, setMeta] = useState({
    title: '',
    description: '',
    mode: 'STANDARD',
    classIds: initialClassId ? [initialClassId] : [],
    perQuestionSeconds: publicConfig.defaultPerQuestionSeconds || 10,
    questionLimit: '',
    freezeOnWrong: true,
    freezeSeconds: '',
    maxAttempts: '',
    password: '',
    hasPassword: false,
    clearPassword: false,
    shuffleQuestions: false,
    shuffleOptions: false,
    antiCheatEnabled: false,
    showResultMode: 'IMMEDIATE',
    status: 'PUBLISHED',
  });

  // PDF state
  const [pdfMeta, setPdfMeta] = useState({
    pdfStorageKey: null,
    pdfOriginalName: null,
    pdfSizeBytes: null,
  });
  const [localPdfFile, setLocalPdfFile] = useState(null);
  const [pdfQuestionCount, setPdfQuestionCount] = useState(10);
  const [quickAnswerStr, setQuickAnswerStr] = useState('');
  const [uploading, setUploading] = useState(false);

  // Danh sách câu hỏi
  const [questions, setQuestions] = useState([createEmptyQuestion(0)]);

  useEffect(() => {
    api
      .get('/classes')
      .then((res) => setClasses(res.data.classes || []))
      .catch(() => {});

    if (isEdit) {
      api
        .get(`/exams/${id}`)
        .then((res) => {
          const e = res.data.exam;
          const assignedIds = Array.isArray(e.assignedClasses) && e.assignedClasses.length > 0
            ? e.assignedClasses.map((c) => c.id)
            : e.classId
              ? [e.classId]
              : [];
          setMeta({
            title: e.title,
            description: e.description || '',
            mode: e.mode,
            classIds: assignedIds,
            perQuestionSeconds: e.perQuestionSeconds,
            questionLimit: e.questionLimit ?? '',
            freezeOnWrong: e.freezeOnWrong,
            freezeSeconds: e.freezeSeconds ?? '',
            maxAttempts: e.maxAttempts ?? '',
            password: '',
            hasPassword: Boolean(e.hasPassword),
            clearPassword: false,
            shuffleQuestions: e.shuffleQuestions,
            shuffleOptions: e.shuffleOptions,
            antiCheatEnabled: e.antiCheatEnabled,
            showResultMode: e.showResultMode,
            status: e.status,
          });
          setCreationTab(e.mode === 'PDF' ? 'PDF' : 'MANUAL');
          if (e.mode === 'PDF') {
            setPdfMeta({
              pdfStorageKey: e.pdfStorageKey,
              pdfOriginalName: e.pdfOriginalName,
              pdfSizeBytes: e.pdfSizeBytes,
            });
            setPdfQuestionCount(e.questions.length);
          }
          setQuestions(
            e.questions.map((q) => ({
              id: q.id,
              content: q.content,
              optionA: q.optionA || '',
              optionB: q.optionB || '',
              optionC: q.optionC || '',
              optionD: q.optionD || '',
              correctOption: q.correctOption,
              explanation: q.explanation || '',
              points: q.points ?? 1,
            }))
          );
        })
        .catch((err) => setError(getErrorMessage(err)))
        .finally(() => setLoading(false));
    }
  }, [id, isEdit]);

  // Chế độ 1: Tải file mẫu .txt
  const handleDownloadSample = async () => {
    try {
      const res = await api.get('/exams/sample-file', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'de-mau-azota-10s.txt';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  // Chế độ 1: Upload .docx / .txt để backend tách đề tự động
  const handleParseDocFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setWarnings([]);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post('/exams/parse-file', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMeta((m) => ({
        ...m,
        mode: 'STANDARD',
        title: m.title || file.name.replace(/\.(docx|txt)$/i, ''),
      }));
      setQuestions(res.data.questions);
      setWarnings(res.data.warnings || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  // Chế độ 2: Upload file .pdf thật
  const handleUploadPdf = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post('/exams/upload-pdf', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setLocalPdfFile(file);
      setPdfMeta({
        pdfStorageKey: res.data.pdfStorageKey,
        pdfOriginalName: res.data.pdfOriginalName,
        pdfSizeBytes: res.data.pdfSizeBytes,
      });
      setMeta((m) => ({
        ...m,
        mode: 'PDF',
        title: m.title || file.name.replace(/\.pdf$/i, ''),
      }));
      generatePdfBubbleSheet(pdfQuestionCount);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const generatePdfBubbleSheet = (count) => {
    const n = Math.min(200, Math.max(1, Number(count) || 1));
    setPdfQuestionCount(n);
    setQuestions((prev) =>
      Array.from({ length: n }, (_, idx) => ({
        content: `Câu ${idx + 1}`,
        optionA: null,
        optionB: null,
        optionC: null,
        optionD: null,
        correctOption: prev[idx]?.correctOption || 'A',
        explanation: prev[idx]?.explanation || '',
        points: prev[idx]?.points || 1,
      }))
    );
  };

  // Dán nhanh chuỗi đáp án: "1A 2B 3C 4D" hoặc "ABCDABCD"
  const applyQuickAnswerString = () => {
    const raw = quickAnswerStr.trim().toUpperCase();
    if (!raw) return;

    const mapped = new Map();
    const pairMatches = [...raw.matchAll(/(\d+)\s*[.:\-)]?\s*([A-D])/g)];
    if (pairMatches.length > 0) {
      for (const m of pairMatches) {
        mapped.set(Number(m[1]) - 1, m[2]);
      }
    } else {
      const letters = raw.replace(/[^A-D]/g, '');
      for (let i = 0; i < letters.length; i++) {
        mapped.set(i, letters[i]);
      }
    }

    if (mapped.size === 0) return;
    setQuestions((prev) =>
      prev.map((q, idx) => (mapped.has(idx) ? { ...q, correctOption: mapped.get(idx) } : q))
    );
  };

  const handleSaveExam = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const mode = creationTab === 'PDF' ? 'PDF' : 'STANDARD';
      const payload = {
        title: meta.title,
        description: meta.description || null,
        mode,
        pdfStorageKey: mode === 'PDF' ? pdfMeta.pdfStorageKey : null,
        pdfOriginalName: mode === 'PDF' ? pdfMeta.pdfOriginalName : null,
        pdfSizeBytes: mode === 'PDF' ? pdfMeta.pdfSizeBytes : null,
        classIds: meta.classIds,
        classId: meta.classIds[0] || null,
        perQuestionSeconds: Number(meta.perQuestionSeconds) || 10,
        questionLimit: meta.questionLimit ? Number(meta.questionLimit) : null,
        freezeOnWrong: Boolean(meta.freezeOnWrong),
        freezeSeconds: meta.freezeOnWrong && meta.freezeSeconds ? Number(meta.freezeSeconds) : null,
        maxAttempts: meta.maxAttempts ? Number(meta.maxAttempts) : null,
        password: meta.clearPassword ? null : meta.password.trim() || null,
        clearPassword: Boolean(meta.clearPassword),
        shuffleQuestions: mode === 'STANDARD' ? Boolean(meta.shuffleQuestions) : false,
        shuffleOptions: mode === 'STANDARD' ? Boolean(meta.shuffleOptions) : false,
        antiCheatEnabled: Boolean(meta.antiCheatEnabled),
        showResultMode: meta.showResultMode,
        status: meta.status,
        questions: questions.map((q, idx) => ({
          ...(q.id ? { id: q.id } : {}),
          orderIndex: idx,
          content: q.content || `Câu ${idx + 1}`,
          optionA: mode === 'PDF' ? null : q.optionA,
          optionB: mode === 'PDF' ? null : q.optionB,
          optionC: mode === 'PDF' ? null : q.optionC,
          optionD: mode === 'PDF' ? null : q.optionD,
          correctOption: q.correctOption,
          explanation: q.explanation || null,
          points: Number(q.points) || 1,
        })),
      };

      if (isEdit) {
        await api.patch(`/exams/${id}`, payload);
      } else {
        await api.post('/exams', payload);
      }
      navigate('/app/teacher/exams');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="py-10 text-center text-sm text-slate-500">Đang tải dữ liệu đề thi...</div>;
  }

  return (
    <form onSubmit={handleSaveExam} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/app/teacher/exams" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại kho đề
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">
            {isEdit ? 'Chỉnh sửa đề thi' : 'Tạo đề thi trắc nghiệm mới'}
          </h1>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white font-semibold px-5 py-2.5 text-sm shadow-sm"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Đang lưu...' : isEdit ? 'Lưu cập nhật' : 'Lưu & Xuất bản đề'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-sm text-red-700">{error}</div>
      )}

      {/* Chọn 1 trong 3 chế độ tạo đề */}
      {!isEdit && (
        <div className="grid sm:grid-cols-3 gap-3">
          {[
            {
              key: 'DOC_UPLOAD',
              label: 'Chế độ 1: Tải file .docx / .txt',
              sub: 'Tự động tách câu hỏi & đáp án',
              icon: Upload,
            },
            {
              key: 'PDF',
              label: 'Chế độ 2: Đề PDF + Phiếu đáp án',
              sub: 'Trải nghiệm 2 cột giống Azota',
              icon: FileText,
            },
            {
              key: 'MANUAL',
              label: 'Chế độ 3: Soạn thủ công',
              sub: 'Nhập trực tiếp câu hỏi & lời giải',
              icon: PenTool,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = creationTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setCreationTab(tab.key);
                  setMeta((m) => ({ ...m, mode: tab.key === 'PDF' ? 'PDF' : 'STANDARD' }));
                  if (tab.key === 'PDF' && questions.length <= 1) {
                    generatePdfBubbleSheet(pdfQuestionCount);
                  }
                }}
                className={`text-left rounded-2xl border p-4 transition-all ${
                  active
                    ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-100'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-slate-900">{tab.label}</p>
                    <p className="text-xs text-slate-500">{tab.sub}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Cấu hình chung & Phòng thi 10s/câu */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h2 className="font-semibold text-slate-900">Thông tin & Cài đặt phòng thi 10s/câu</h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tên đề thi *</label>
            <input
              type="text"
              required
              value={meta.title}
              onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))}
              placeholder="VD: Kiểm tra 15 phút Toán 12..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium text-slate-700">
                Giao đề cho nhiều lớp ({meta.classIds.length} lớp đã chọn)
              </label>
              {classes.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setMeta((m) => ({ ...m, classIds: classes.map((c) => c.id) }))}
                    className="text-blue-600 font-semibold hover:underline"
                  >
                    Chọn tất cả
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setMeta((m) => ({ ...m, classIds: [] }))}
                    className="text-slate-500 hover:underline"
                  >
                    Bỏ chọn
                  </button>
                </div>
              )}
            </div>
            {classes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-3.5 py-2 text-xs text-slate-500">
                Chưa có lớp học nào (đề sẽ chia sẻ qua mã đề).
              </div>
            ) : (
              <div className="max-h-28 overflow-y-auto rounded-xl border border-slate-300 p-2 flex flex-wrap gap-1.5 bg-slate-50/60">
                {classes.map((c) => {
                  const selected = meta.classIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setMeta((m) => ({
                          ...m,
                          classIds: selected
                            ? m.classIds.filter((cid) => cid !== c.id)
                            : [...m.classIds, c.id],
                        }))
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                        selected
                          ? 'bg-[#2563EB] text-white border-blue-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                      }`}
                    >
                      <span>{selected ? '✓' : '+'}</span>
                      <span>{c.name}</span>
                      <span className="opacity-75 font-mono text-[10px]">({c.joinCode})</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-sm font-medium text-blue-800 mb-1">
              Thời gian mỗi câu (giây) *
            </label>
            <input
              type="number"
              min={3}
              max={300}
              required
              value={meta.perQuestionSeconds}
              onChange={(e) => setMeta((m) => ({ ...m, perQuestionSeconds: e.target.value }))}
              className="w-full rounded-xl border-2 border-blue-200 bg-blue-50/40 px-3 py-2 text-sm font-bold text-blue-900"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-indigo-800 mb-1">
              Số câu bốc mỗi lượt thi
            </label>
            <input
              type="number"
              min={1}
              max={Math.max(1, questions.length)}
              placeholder={`Tất cả (${questions.length} câu)`}
              value={meta.questionLimit}
              onChange={(e) => setMeta((m) => ({ ...m, questionLimit: e.target.value }))}
              className="w-full rounded-xl border border-indigo-200 bg-indigo-50/30 px-3 py-2 text-sm font-semibold text-indigo-900"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Để trống: học sinh được tự chọn số câu muốn bốc.
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Giới hạn lượt làm</label>
            <input
              type="number"
              min={1}
              max={100}
              placeholder="Không giới hạn"
              value={meta.maxAttempts}
              onChange={(e) => setMeta((m) => ({ ...m, maxAttempts: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium text-slate-700">Mật khẩu phòng thi</label>
              {isEdit && meta.hasPassword && !meta.clearPassword && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  🔒 Đang có mật khẩu
                </span>
              )}
            </div>
            <input
              type="text"
              disabled={meta.clearPassword}
              placeholder={
                isEdit
                  ? meta.hasPassword
                    ? 'Nhập mật khẩu mới để đổi (để trống = giữ cũ)'
                    : 'Nhập mật khẩu mới nếu muốn đặt'
                  : 'Không đặt mật khẩu'
              }
              value={meta.password}
              onChange={(e) => setMeta((m) => ({ ...m, password: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
            />
            {isEdit && meta.hasPassword && (
              <label className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-red-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={meta.clearPassword}
                  onChange={(e) =>
                    setMeta((m) => ({
                      ...m,
                      clearPassword: e.target.checked,
                      password: e.target.checked ? '' : m.password,
                    }))
                  }
                  className="w-3.5 h-3.5 rounded"
                />
                <span>Gỡ bỏ mật khẩu phòng thi</span>
              </label>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Chế độ xem đáp án</label>
            <select
              value={meta.showResultMode}
              onChange={(e) => setMeta((m) => ({ ...m, showResultMode: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="IMMEDIATE">Hiện ngay sau khi nộp</option>
              <option value="AFTER_CLOSE">Hiện sau khi đóng đề</option>
              <option value="HIDE_ANSWERS">Ẩn đáp án đúng</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 pt-2">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-red-700 cursor-pointer">
            <input
              type="checkbox"
              checked={meta.freezeOnWrong}
              onChange={(e) => setMeta((m) => ({ ...m, freezeOnWrong: e.target.checked }))}
              className="w-4 h-4 rounded"
            />
            <span>Đóng băng khi trả lời sai</span>
          </label>

          {meta.freezeOnWrong && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50/50 px-3 py-1.5">
              <label className="text-xs font-semibold text-red-800 whitespace-nowrap">
                Số giây đóng băng:
              </label>
              <input
                type="number"
                min={1}
                max={120}
                placeholder="Hết giờ câu"
                value={meta.freezeSeconds}
                onChange={(e) => setMeta((m) => ({ ...m, freezeSeconds: e.target.value }))}
                className="w-28 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-bold text-red-900"
              />
              <span className="text-[11px] text-slate-500 hidden sm:inline">
                (để trống = chờ hết giờ câu đó)
              </span>
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={meta.antiCheatEnabled}
              onChange={(e) => setMeta((m) => ({ ...m, antiCheatEnabled: e.target.checked }))}
              className="w-4 h-4 rounded"
            />
            <span>Giám sát chống chuyển tab / mất tiêu điểm</span>
          </label>

          {creationTab !== 'PDF' && (
            <>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={meta.shuffleQuestions}
                  onChange={(e) => setMeta((m) => ({ ...m, shuffleQuestions: e.target.checked }))}
                  className="w-4 h-4 rounded"
                />
                <span>Đảo thứ tự câu hỏi</span>
              </label>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={meta.shuffleOptions}
                  onChange={(e) => setMeta((m) => ({ ...m, shuffleOptions: e.target.checked }))}
                  className="w-4 h-4 rounded"
                />
                <span>Đảo thứ tự đáp án A/B/C/D</span>
              </label>
            </>
          )}
        </div>
      </div>

      {/* CHẾ ĐỘ 1: UPLOAD .DOCX / .TXT */}
      {creationTab === 'DOC_UPLOAD' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Tải file .docx hoặc .txt tách đề tự động</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hỗ trợ cú pháp <code>Câu 1:</code>, <code>*A.</code> đánh dấu đáp án đúng hoặc khối <code>ĐÁP ÁN: 1A 2B...</code> cuối file.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadSample}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Download className="w-3.5 h-3.5" /> Tải file đề mẫu (.txt)
            </button>
          </div>

          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-8 cursor-pointer bg-slate-50/70 transition-colors">
            <Upload className="w-8 h-8 text-blue-600 mb-2" />
            <span className="text-sm font-semibold text-slate-800">
              {uploading ? 'Đang phân tích đề tại Backend...' : 'Chọn tệp .docx hoặc .txt từ máy tính'}
            </span>
            <span className="text-xs text-slate-500 mt-1">
              Giới hạn tối đa {publicConfig.maxDocSizeMb} MB
            </span>
            <input
              type="file"
              accept=".docx,.txt"
              onChange={handleParseDocFile}
              className="hidden"
            />
          </label>

          {warnings.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" /> Cảnh báo từ bộ tách đề:
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* CHẾ ĐỘ 2: ĐỀ PDF + PHIẾU ĐÁP ÁN 2 CỘT */}
      {creationTab === 'PDF' ? (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm text-slate-900">Tệp đề thi PDF</p>
                <p className="text-xs text-slate-500">
                  {pdfMeta.pdfOriginalName || `Chưa tải tệp (tối đa ${publicConfig.maxPdfSizeMb} MB)`}
                </p>
              </div>
              <label className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Đang tải...' : 'Chọn file PDF'}</span>
                <input type="file" accept=".pdf,application/pdf" onChange={handleUploadPdf} className="hidden" />
              </label>
            </div>
            <PdfBlobViewer examId={isEdit ? id : null} localFile={localPdfFile} />
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="font-semibold text-slate-900">Phiếu đáp án trắc nghiệm</h2>

            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-600 mb-1">Số câu hỏi</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={pdfQuestionCount}
                  onChange={(e) => setPdfQuestionCount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => generatePdfBubbleSheet(pdfQuestionCount)}
                className="rounded-xl bg-blue-50 text-blue-700 border border-blue-200 px-4 py-2 text-sm font-semibold hover:bg-blue-100"
              >
                Tạo phiếu
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Dán nhanh chuỗi đáp án (VD: <code>1A 2B 3C...</code> hoặc <code>ABCDAB...</code>)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={quickAnswerStr}
                  onChange={(e) => setQuickAnswerStr(e.target.value)}
                  placeholder="1A 2C 3B 4D..."
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={applyQuickAnswerString}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 text-white px-3 py-1.5 text-xs font-semibold"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Áp dụng
                </button>
              </div>
            </div>

            <div className="max-h-[430px] overflow-y-auto space-y-2 pr-1">
              {questions.map((q, idx) => (
                <div key={idx} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 bg-slate-50/50">
                  <span className="text-xs font-bold text-slate-700 w-16">Câu {idx + 1}</span>
                  <div className="flex items-center gap-1.5">
                    {['A', 'B', 'C', 'D'].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setQuestions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, correctOption: opt } : item))
                          )
                        }
                        className={`w-8 h-8 rounded-lg text-xs font-bold transition-colors ${
                          q.correctOption === opt
                            ? 'bg-[#2563EB] text-white shadow-xs'
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* PREVIEW & CHỈNH SỬA CÂU HỎI (Dùng chung cho Chế độ 1 & Chế độ 3) */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-slate-900">
              Danh sách câu hỏi ({questions.length} câu)
            </h2>
            <div className="flex items-center gap-2">
              {questions.length > 5 && (
                <button
                  type="button"
                  onClick={() => {
                    const input = window.prompt(
                      `Nhập số câu muốn bốc ngẫu nhiên để giữ lại trong đề (từ 1 đến ${questions.length - 1}):`,
                      String(Math.min(40, questions.length - 1))
                    );
                    const n = Number(input);
                    if (!Number.isInteger(n) || n < 1 || n >= questions.length) return;
                    const pool = [...questions];
                    for (let i = pool.length - 1; i > 0; i--) {
                      const j = Math.floor(Math.random() * (i + 1));
                      [pool[i], pool[j]] = [pool[j], pool[i]];
                    }
                    setQuestions(pool.slice(0, n));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 px-3.5 py-2 text-xs font-semibold"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Bốc ngẫu nhiên giữ lại N câu
                </button>
              )}
              <button
                type="button"
                onClick={() => setQuestions((prev) => [...prev, createEmptyQuestion(prev.length)])}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-semibold"
              >
                <Plus className="w-4 h-4" /> Thêm câu hỏi
              </button>
            </div>
          </div>

          {questions.map((q, idx) => (
            <div key={idx} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700">
                  Câu {idx + 1}
                </span>
                <div className="flex items-center gap-3">
                  <label className="text-xs text-slate-600 flex items-center gap-1.5">
                    Điểm:
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={q.points}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, points: Number(e.target.value) } : item))
                        )
                      }
                      className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    />
                  </label>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <textarea
                rows={2}
                required
                placeholder="Nhập nội dung câu hỏi..."
                value={q.content}
                onChange={(e) =>
                  setQuestions((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, content: e.target.value } : item))
                  )
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />

              <div className="grid sm:grid-cols-2 gap-3">
                {['A', 'B', 'C', 'D'].map((opt) => {
                  const isCorrect = q.correctOption === opt;
                  return (
                    <div
                      key={opt}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${
                        isCorrect ? 'border-emerald-400 bg-emerald-50/50' : 'border-slate-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setQuestions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, correctOption: opt } : item))
                          )
                        }
                        className={`w-7 h-7 rounded-lg text-xs font-bold shrink-0 ${
                          isCorrect ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                        title="Chọn làm đáp án đúng"
                      >
                        {opt}
                      </button>
                      <input
                        type="text"
                        required
                        placeholder={`Nội dung đáp án ${opt}...`}
                        value={q[`option${opt}`] || ''}
                        onChange={(e) =>
                          setQuestions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, [`option${opt}`]: e.target.value } : item))
                          )
                        }
                        className="flex-1 bg-transparent text-sm focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>

              <input
                type="text"
                placeholder="Lời giải / Giải thích (tùy chọn)..."
                value={q.explanation || ''}
                onChange={(e) =>
                  setQuestions((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, explanation: e.target.value } : item))
                  )
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs"
              />
            </div>
          ))}
        </div>
      )}
    </form>
  );
}
