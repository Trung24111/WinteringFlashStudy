import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, Check, Trash2, PlusCircle } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import { examStatusLabel, formatDateTime } from '../../utils/format';

export default function TeacherClassDetailPage() {
  const { id } = useParams();
  const [cls, setCls] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const loadClass = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/classes/${id}`);
      setCls(res.data.class);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadClass();
  }, [loadClass]);

  const handleRemoveStudent = async (studentId, fullName) => {
    if (!window.confirm(`Xóa học sinh "${fullName}" khỏi lớp?`)) return;
    try {
      await api.delete(`/classes/${id}/members/${studentId}`);
      loadClass();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (loading) return <div className="py-10 text-center text-sm text-slate-500">Đang tải chi tiết lớp...</div>;
  if (error || !cls) {
    return <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">{error || 'Không tìm thấy lớp.'}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/app/teacher/classes" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại danh sách lớp
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">{cls.name}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{cls.description || 'Không có mô tả.'}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(cls.joinCode);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-mono font-bold text-blue-800"
          >
            <span>Mã lớp: {cls.joinCode}</span>
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
          </button>

          <Link
            to={`/app/teacher/exams/new?classId=${cls.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold px-4 py-2 text-sm"
          >
            <PlusCircle className="w-4 h-4" /> Giao đề cho lớp
          </Link>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Danh sách học sinh */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">Học sinh trong lớp ({cls.members.length})</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {cls.members.map((m) => (
              <div key={m.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-slate-900 text-sm">{m.student.fullName}</p>
                  <p className="text-xs text-slate-500">
                    {m.student.email} • Vào lớp: {formatDateTime(m.joinedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveStudent(m.student.id, m.student.fullName)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                  title="Xóa khỏi lớp"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {cls.members.length === 0 && (
              <div className="px-5 py-8 text-center text-sm text-slate-400">
                Chưa có học sinh nào tham gia. Hãy gửi mã <strong>{cls.joinCode}</strong> cho học sinh.
              </div>
            )}
          </div>
        </div>

        {/* Đề thi gắn với lớp */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">Đề thi của lớp ({cls.exams.length})</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {cls.exams.map((exam) => (
              <div key={exam.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 text-sm truncate">{exam.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Mã: <span className="font-mono font-semibold text-blue-700">{exam.examCode}</span> •{' '}
                    {exam._count.questions} câu • {exam.perQuestionSeconds}s/câu •{' '}
                    <span className="font-medium">{examStatusLabel(exam.status)}</span>
                  </p>
                </div>
                <Link
                  to={`/app/teacher/exams/${exam.id}/submissions`}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 shrink-0"
                >
                  Bảng điểm ({exam._count.submissions})
                </Link>
              </div>
            ))}
            {cls.exams.length === 0 && (
              <div className="px-5 py-8 text-center text-sm text-slate-400">Chưa có đề thi nào gắn vào lớp này.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
