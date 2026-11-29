import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Renders children on a fixed-size canvas (default 1920×1080) and scales it to fit whatever
 * space it is given. This is what guarantees the operator preview, the Main
 * screen and the Stage screen all lay text out identically (same wrapping,
 * same fitting), regardless of resolution.
 */
export function ScaledCanvas({
  children,
  w = 1920,
  h = 1080,
}: {
  children: ReactNode;
  w?: number;
  h?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setScale(Math.min(r.width / w, r.height / h));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w, h]);

  return (
    <div ref={ref} className="scaled-outer">
      <div
        className="scaled-inner"
        style={{
          width: w,
          height: h,
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        {children}
      </div>
    </div>
  );
}
