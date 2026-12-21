import { useEffect, useState } from 'react';
import { Users, Lock, BookOpen, FileText, Activity, HardDrive, ShieldCheck } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import { formatBytes, formatDateTime } from '../../utils/format';

export default function AdminDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/overview')
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="text-sm text-slate-500 py-10 text-center">Đang tải dữ liệu tổng quan...</div>;
  }
  if (error) {
    return <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">{error}</div>;
  }

  const s = data.stats;
  const statCards = [
    {
      label: 'Tổng người dùng',
      value: s.totalUsers,
      sub: `Admin: ${s.usersByRole.ADMIN} • GV: ${s.usersByRole.TEACHER} • HS: ${s.usersByRole.STUDENT}`,
      icon: Users,
      color: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Tài khoản bị khóa',
      value: s.lockedUsersCount,
      sub: 'Bị chặn đăng nhập & API',
      icon: Lock,
      color: 'bg-red-50 text-red-600',
    },
    {
      label: 'Tổng lớp học',
      value: s.totalClasses,
      sub: 'Đang hoạt động toàn hệ thống',
      icon: BookOpen,
      color: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Đề thi đang mở',
      value: `${s.publishedExams} / ${s.totalExams}`,
      sub: 'Đang mở / Tổng số đề',
      icon: FileText,
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Lượt làm bài hôm nay',
      value: s.submissionsToday,
      sub: 'Tính từ 00:00 hôm nay',
      icon: Activity,
      color: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Dung lượng PDF lưu trữ',
      value: formatBytes(s.totalPdfBytes),
      sub: `${s.pdfFilesCount} tệp trên server/uploads`,
      icon: HardDrive,
      color: 'bg-slate-100 text-slate-700',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tổng quan hệ thống</h1>
        <p className="text-sm text-slate-500 mt-1">Thống kê thời gian thực từ cơ sở dữ liệu và nhật ký quản trị.</p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{card.label}</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1.5">{card.value}</p>
                  <p className="text-xs text-slate-500 mt-1">{card.sub}</p>
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Recent submissions */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Lượt làm bài gần đây</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-3">Học sinh</th>
                  <th className="text-left px-4 py-3">Đề thi</th>
                  <th className="text-right px-4 py-3">Điểm</th>
                  <th className="text-right px-4 py-3">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentSubmissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{sub.student.fullName}</p>
                      <p className="text-xs text-slate-500">{sub.student.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800 truncate max-w-[180px]">{sub.exam.title}</p>
                      <p className="text-xs text-slate-400">{sub.exam.examCode}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-blue-700">
                      {sub.score !== null ? sub.score.toFixed(1) : 'Đang làm'}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-500">
                      {formatDateTime(sub.startedAt)}
                    </td>
                  </tr>
                ))}
                {data.recentSubmissions.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                      Chưa có lượt làm bài nào.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Audit Logs */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <h2 className="font-semibold text-slate-900">Nhật ký quản trị gần đây</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentAuditLogs.map((log) => (
              <div key={log.id} className="px-5 py-3.5 flex items-start justify-between gap-3 text-sm">
                <div>
                  <span className="inline-block text-xs font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                    {log.action}
                  </span>
                  <p className="text-xs text-slate-600 mt-1">
                    Bởi <strong>{log.actor.fullName}</strong> • Đối tượng: {log.targetType}
                  </p>
                </div>
                <span className="text-xs text-slate-400 whitespace-nowrap">{formatDateTime(log.createdAt)}</span>
              </div>
            ))}
            {data.recentAuditLogs.length === 0 && (
              <div className="px-5 py-6 text-center text-sm text-slate-400">Chưa có nhật ký nào.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
