import { useCallback } from "react";

/** Fit the thread below its real header, including mobile keyboard resizing. */
export function useMessagePanelHeight() {
  return useCallback((panel: HTMLDivElement | null) => {
    if (!panel) return;
    let frame = 0;
    const viewport = window.visualViewport;
    const measure = () => {
      frame = 0;
      if (!panel.isConnected) return;
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const height = `${Math.max(160, Math.floor(bottom - panel.getBoundingClientRect().top - 24))}px`;
      if (panel.style.height !== height) panel.style.height = height;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    const observer = new ResizeObserver(schedule);
    if (panel.parentElement) observer.observe(panel.parentElement);
    window.addEventListener("resize", schedule);
    viewport?.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      viewport?.removeEventListener("resize", schedule);
    };
  }, []);
}
