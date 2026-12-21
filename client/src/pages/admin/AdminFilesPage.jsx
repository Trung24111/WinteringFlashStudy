import { useEffect, useState } from 'react';
import { HardDrive, Trash2, FileText, AlertTriangle } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';
import { formatBytes, formatDateTime } from '../../utils/format';

export default function AdminFilesPage() {
  const [data, setData] = useState({ files: [], summary: { totalFiles: 0, orphanCount: 0, totalSizeBytes: 0 } });
  const [loading, setLoading] = useState(true);
  const [cleaning, setCleaning] = useState(false);
  const [notice, setNotice] = useState('');

  const fetchFiles = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/files');
      setData(res.data);
    } catch (err) {
      setNotice(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFiles();
  }, []);

  const handleCleanOrphans = async () => {
    if (!window.confirm('Xóa toàn bộ các tệp PDF mồ côi không còn gắn với đề thi nào?')) return;
    setCleaning(true);
    try {
      const res = await api.delete('/admin/files/orphan');
      setNotice(`${res.data.message} Giải phóng ${formatBytes(res.data.freedBytes)}.`);
      fetchFiles();
    } catch (err) {
      setNotice(getErrorMessage(err));
    } finally {
      setCleaning(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quản lý lưu trữ PDF</h1>
          <p className="text-sm text-slate-500">
            Theo dõi các tệp trên <code>server/uploads/</code> và dọn tệp mồ côi an toàn.
          </p>
        </div>
        <button
          type="button"
          disabled={cleaning || data.summary.orphanCount === 0}
          onClick={handleCleanOrphans}
          className="inline-flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-semibold px-4 py-2.5 text-sm"
        >
          <Trash2 className="w-4 h-4" />
          <span>Dọn file mồ côi ({data.summary.orphanCount})</span>
        </button>
      </div>

      {notice && (
        <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-800">{notice}</div>
      )}

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-semibold uppercase">Tổng số tệp</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{data.summary.totalFiles}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-semibold uppercase">Tổng dung lượng</p>
          <p className="text-2xl font-bold text-blue-700 mt-1">{formatBytes(data.summary.totalSizeBytes)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-semibold uppercase">File mồ côi</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{data.summary.orphanCount}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-4 py-3">Storage Key (UUID)</th>
                <th className="text-left px-4 py-3">Đề thi liên kết</th>
                <th className="text-right px-4 py-3">Dung lượng</th>
                <th className="text-left px-4 py-3">Cập nhật</th>
                <th className="text-left px-4 py-3">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Đang quét ổ đĩa...
                  </td>
                </tr>
              ) : data.files.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                    <HardDrive className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    Thư mục <code>server/uploads/</code> hiện chưa có tệp PDF nào.
                  </td>
                </tr>
              ) : (
                data.files.map((file) => (
                  <tr key={file.storageKey}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{file.storageKey}</td>
                    <td className="px-4 py-3">
                      {file.exam ? (
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                          <div>
                            <p className="font-medium text-slate-900">{file.exam.title}</p>
                            <p className="text-xs text-slate-500">
                              {file.exam.examCode} • {file.exam.pdfOriginalName}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Không có đề thi tham chiếu</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-medium">{formatBytes(file.sizeBytes)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(file.updatedAt)}</td>
                    <td className="px-4 py-3">
                      {file.isOrphan ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                          <AlertTriangle className="w-3 h-3" /> Mồ côi
                        </span>
                      ) : (
                        <span className="inline-flex text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Đang sử dụng
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
