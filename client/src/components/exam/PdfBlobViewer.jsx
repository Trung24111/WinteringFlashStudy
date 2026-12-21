import { useEffect, useState } from 'react';
import { FileText, AlertCircle } from 'lucide-react';
import { api, getErrorMessage } from '../../api/axios';

/**
 * Hiển thị PDF an toàn bằng Axios + JWT dạng Blob URL (không public /uploads)
 * và tự động gọi URL.revokeObjectURL khi rời trang.
 */
export default function PdfBlobViewer({ examId, localFile, className = 'h-[620px]' }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let revoked = false;
    let createdUrl = null;

    if (localFile) {
      createdUrl = URL.createObjectURL(localFile);
      setBlobUrl(createdUrl);
      setError('');
      setLoading(false);
      return () => {
        if (createdUrl) URL.revokeObjectURL(createdUrl);
      };
    }

    if (!examId) {
      setBlobUrl(null);
      return undefined;
    }

    setLoading(true);
    setError('');
    api
      .get(`/exams/${examId}/pdf`, { responseType: 'blob' })
      .then((res) => {
        if (revoked) return;
        const pdfBlob = new Blob([res.data], { type: 'application/pdf' });
        createdUrl = URL.createObjectURL(pdfBlob);
        setBlobUrl(createdUrl);
      })
      .catch((err) => {
        if (!revoked) setError(getErrorMessage(err, 'Không thể tải tệp PDF.'));
      })
      .finally(() => {
        if (!revoked) setLoading(false);
      });

    return () => {
      revoked = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [examId, localFile]);

  if (loading) {
    return (
      <div className={`w-full ${className} rounded-2xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center gap-2 text-slate-500`}>
        <div className="w-7 h-7 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm">Đang tải đề PDF bảo mật...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`w-full ${className} rounded-2xl border border-red-200 bg-red-50 flex flex-col items-center justify-center gap-2 text-red-700 p-6 text-center`}>
        <AlertCircle className="w-6 h-6" />
        <p className="text-sm font-medium">{error}</p>
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div className={`w-full ${className} rounded-2xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center gap-2 text-slate-400 p-6 text-center`}>
        <FileText className="w-8 h-8 opacity-60" />
        <p className="text-sm">Chưa có tệp PDF nào được chọn.</p>
      </div>
    );
  }

  return (
    <div className={`w-full ${className} rounded-2xl border border-slate-200 overflow-hidden bg-slate-900`}>
      <iframe
        src={`${blobUrl}#toolbar=1&navpanes=0`}
        title="Đề thi PDF"
        className="w-full h-full border-0"
      />
    </div>
  );
}
