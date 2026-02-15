import { useEffect, useRef, useState } from "react";

export function useIdleReminder(params: {
  timeoutMinutes: number;
  enabled: boolean;
  onIdle?: () => void;
  onActive?: () => void;
}) {
  const [isIdle, setIsIdle] = useState(false);
  const timerRef = useRef<number | null>(null);

  const timeoutMs = Math.max(1, params.timeoutMinutes) * 60_000;

  function clearTimer() {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function schedule() {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      setIsIdle(true);
      params.onIdle?.();
    }, timeoutMs);
  }

  function markActive() {
    if (!params.enabled) return;
    const wasIdle = isIdle;
    if (wasIdle) {
      setIsIdle(false);
      params.onActive?.();
    } else {
      // Also call onActive when user is not idle but actively moving/typing
      params.onActive?.();
    }
    schedule();
  }

  useEffect(() => {
    if (!params.enabled) {
      clearTimer();
      setIsIdle(false);
      return;
    }

    const events: Array<keyof WindowEventMap> = [
      "mousemove",
      "mousedown",
      "keydown",
      "scroll",
      "touchstart",
      "wheel",
    ];

    const handler = () => markActive();

    for (const ev of events) window.addEventListener(ev, handler, { passive: true });
    schedule();

    return () => {
      clearTimer();
      for (const ev of events) window.removeEventListener(ev, handler);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.enabled, timeoutMs]);

  return { isIdle, markActive };
}
