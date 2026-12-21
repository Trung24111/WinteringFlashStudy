import { useEffect, useState } from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';
import { api } from '../../api/axios';

export default function AnnouncementBanner() {
  const [announcements, setAnnouncements] = useState([]);
  const [dismissedIds, setDismissedIds] = useState([]);

  useEffect(() => {
    let mounted = true;
    api
      .get('/announcements/active')
      .then((res) => {
        if (mounted) setAnnouncements(res.data.announcements || []);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const visible = announcements.filter((a) => !dismissedIds.includes(a.id));
  if (visible.length === 0) return null;

  return (
    <div className="space-y-2 mb-5">
      {visible.map((item) => {
        const isWarn = item.level === 'WARNING';
        return (
          <div
            key={item.id}
            className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
              isWarn
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {isWarn ? (
                <AlertTriangle className="w-4 h-4 mt-0.5 text-amber-600 shrink-0" />
              ) : (
                <Info className="w-4 h-4 mt-0.5 text-blue-600 shrink-0" />
              )}
              <div>
                <p className="font-semibold">{item.title}</p>
                <p className="opacity-90 mt-0.5">{item.content}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDismissedIds((prev) => [...prev, item.id])}
              className="p-1 rounded-lg hover:bg-black/5 shrink-0"
              aria-label="Ẩn thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
