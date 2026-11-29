import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export const CANVAS_W = 1920;
export const CANVAS_H = 1080;

/**
 * Renders children on a fixed 1920×1080 canvas and scales it to fit whatever
 * space it is given. This is what guarantees the operator preview, the Main
 * screen and the Stage screen all lay text out identically (same wrapping,
 * same fitting), regardless of resolution.
 */
export function ScaledCanvas({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setScale(Math.min(r.width / CANVAS_W, r.height / CANVAS_H));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={ref} className="scaled-outer">
      <div
        className="scaled-inner"
        style={{
          width: CANVAS_W,
          height: CANVAS_H,
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        {children}
      </div>
    </div>
  );
}
