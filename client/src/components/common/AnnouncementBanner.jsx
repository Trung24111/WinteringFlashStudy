import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';
import { api } from '../../api/axios';

const POLL_INTERVAL_MS = 5000; // Tự động kiểm tra thông báo mới mỗi 5 giây (không cần F5)

export default function AnnouncementBanner({ floatingOnly = false }) {
  const [announcements, setAnnouncements] = useState([]);
  const [dismissedIds, setDismissedIds] = useState([]);
  const [liveWarningToast, setLiveWarningToast] = useState(null);
  const dismissedToastIdsRef = useRef(new Set());
  const knownIdsRef = useRef(new Set());
  const initializedRef = useRef(false);

  const fetchAnnouncements = useCallback(async () => {
    try {
      const res = await api.get('/announcements/active');
      const incoming = res.data.announcements || [];
      setAnnouncements(incoming);

      const activeWarnings = incoming.filter((item) => item.level === 'WARNING');

      if (floatingOnly) {
        // Trong phòng thi: luôn hiện thông báo WARNING đang bật (kể cả đã phát hành trước khi vào thi hoặc vừa phát hành mới)
        const nextWarn = activeWarnings.find((item) => !dismissedToastIdsRef.current.has(item.id));
        setLiveWarningToast(nextWarn || null);
      } else if (initializedRef.current) {
        // Ngoài phòng thi: bật popup nổi ngay lập tức khi Admin vừa phát hành thông báo WARNING mới
        const newlyPublishedWarn = activeWarnings.find(
          (item) => !knownIdsRef.current.has(item.id) && !dismissedToastIdsRef.current.has(item.id)
        );
        if (newlyPublishedWarn) {
          setLiveWarningToast(newlyPublishedWarn);
        }
      }

      knownIdsRef.current = new Set(incoming.map((a) => a.id));
      initializedRef.current = true;
    } catch {
      // Bỏ qua lỗi mạng thoáng qua khi poll nền
    }
  }, [floatingOnly]);

  useEffect(() => {
    fetchAnnouncements();

    const interval = setInterval(() => {
      if (!document.hidden) {
        fetchAnnouncements();
      }
    }, POLL_INTERVAL_MS);

    const onVisibilityOrFocus = () => {
      if (!document.hidden) {
        fetchAnnouncements();
      }
    };

    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    };
  }, [fetchAnnouncements]);

  const visible = announcements.filter((a) => !dismissedIds.includes(a.id));

  return (
    <>
      {/* Popup nổi tức thì khi Admin vừa phát hành thông báo WARNING mới */}
      {liveWarningToast && (
        <div className="fixed top-4 right-4 z-50 max-w-md w-[calc(100%-2rem)] rounded-2xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/95 text-amber-950 dark:text-amber-100 shadow-2xl p-4 animate-bounce-once">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  Thông báo khẩn mới từ Quản trị viên
                </p>
                <p className="font-bold text-sm mt-0.5">{liveWarningToast.title}</p>
                <p className="text-xs opacity-90 mt-1">{liveWarningToast.content}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                dismissedToastIdsRef.current.add(liveWarningToast.id);
                setLiveWarningToast(null);
              }}
              className="p-1 rounded-lg hover:bg-black/10 shrink-0"
              aria-label="Đóng cảnh báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Danh sách banner dưới thanh điều hướng */}
      {!floatingOnly && visible.length > 0 && (
        <div className="space-y-2 mb-5">
          {visible.map((item) => {
            const isWarn = item.level === 'WARNING';
            return (
              <div
                key={item.id}
                className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                  isWarn
                    ? 'bg-amber-50 border-amber-300 text-amber-950 shadow-xs'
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
      )}
    </>
  );
}
