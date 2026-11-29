import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { TOAST_EVENT, type ToastTone } from "../../lib/toast";

type ToastMessage = { id: number; message: string; tone: ToastTone };
type ToastDetail = { message: string; tone: ToastTone };

let nextToastId = 0;

const TONE_STYLES: Record<ToastTone, { Icon: typeof Info; className: string }> = {
  success: { Icon: CheckCircle2, className: "border-emerald-400/30 text-emerald-100" },
  error: { Icon: AlertCircle, className: "border-red-400/30 text-red-100" },
  info: { Icon: Info, className: "border-orange-400/30 text-orange-100" },
};

export function ToastViewport() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timers = useRef(new Map<number, number>());

  useEffect(() => {
    const activeTimers = timers.current;

    function receiveToast(event: Event) {
      const { message, tone } = (event as CustomEvent<ToastDetail>).detail;
      const id = ++nextToastId;
      setToasts((current) => [...current, { id, message, tone }]);
      activeTimers.set(id, window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
        activeTimers.delete(id);
      }, 3800));
    }

    window.addEventListener(TOAST_EVENT, receiveToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, receiveToast);
      activeTimers.forEach((timer) => window.clearTimeout(timer));
      activeTimers.clear();
    };
  }, []);

  function dismiss(id: number) {
    const timer = timers.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite" aria-relevant="additions">
      {toasts.map((toast) => {
        const { Icon, className } = TONE_STYLES[toast.tone];
        return (
          <div key={toast.id} role={toast.tone === "error" ? "alert" : "status"} className={`animate-rise-in pointer-events-auto flex items-start gap-3 rounded-xl border bg-[#131C2E]/95 p-3.5 text-sm shadow-2xl shadow-black/40 backdrop-blur ${className}`}>
            <Icon className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="min-w-0 flex-1 leading-relaxed">{toast.message}</p>
            <button type="button" onClick={() => dismiss(toast.id)} aria-label="Dismiss notification" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
