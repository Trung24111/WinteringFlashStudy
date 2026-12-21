import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, Play } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';

export default function StudentClassDetailPage() {
  const { id } = useParams();
  const [cls, setCls] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/classes/${id}`)
      .then((res) => setCls(res.data.class))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="py-10 text-center text-sm text-slate-500">Đang tải thông tin lớp...</div>;
  if (error || !cls) {
    return <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <Link to="/app/student/dashboard" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline mb-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Quay lại trang học tập
        </Link>
        <h1 className="text-2xl font-bold text-slate-900">{cls.name}</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Giáo viên: <strong>{cls.teacher.fullName}</strong> • {cls.description || 'Không có mô tả'}
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cls.exams.map((exam) => (
          <div key={exam.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {exam.perQuestionSeconds}s/câu
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                  {exam._count.questions} câu
                </span>
              </div>
              <h2 className="font-bold text-slate-900 mt-2">{exam.title}</h2>
              <p className="text-xs text-slate-500 mt-1 font-mono">Mã đề: {exam.examCode}</p>
            </div>
            <Link
              to={`/app/exam/${exam.examCode}`}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold py-2.5 text-sm"
            >
              <Play className="w-4 h-4" /> Vào phòng thi
            </Link>
          </div>
        ))}
        {cls.exams.length === 0 && (
          <div className="sm:col-span-2 lg:col-span-3 bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
            Lớp học này chưa có đề thi nào đang mở.
          </div>
        )}
      </div>
    </div>
  );
}
