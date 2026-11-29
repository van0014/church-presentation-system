import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Preferred font size (px on the canvas) */
  base: number;
  /** The block may not grow taller than this; text shrinks until it fits */
  maxHeight: number;
  /** Changes when the content changes, so fitting is recomputed */
  contentKey: string;
  /**
   * Try hard to keep every line on one line (author's line breaks): shrink the text
   * down to `minRatio × base` before allowing long lines to wrap. Needs `maxWidth`.
   */
  preferNoWrap?: boolean;
  maxWidth?: number;
  minRatio?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * Keeps the author's line breaks and lets long lines wrap naturally, then
 * shrinks the whole block (never below a readable minimum) until it fits.
 * With `preferNoWrap` it shrinks first, and only wraps if shrinking alone can't fit.
 */
export function FitText({
  children,
  base,
  maxHeight,
  contentKey,
  preferNoWrap,
  maxWidth,
  minRatio = 0.5,
  className,
  style,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ size: base, nowrap: false });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const shrink = (start: number, floor: number, nowrap: boolean) => {
      let s = start;
      el.style.whiteSpace = nowrap ? 'nowrap' : 'normal';
      el.style.fontSize = `${s}px`;
      let guard = 0;
      const overflows = () =>
        el.scrollHeight > maxHeight || (nowrap && maxWidth !== undefined && el.scrollWidth > maxWidth + 1);
      while (overflows() && s > floor && guard < 80) {
        s = Math.max(floor, Math.floor(s * 0.96));
        el.style.fontSize = `${s}px`;
        guard += 1;
      }
      return { s, ok: !overflows() };
    };

    if (preferNoWrap && maxWidth !== undefined) {
      const floor = Math.max(30, Math.floor(base * minRatio));
      const a = shrink(base, floor, true);
      if (a.ok) {
        setFit({ size: a.s, nowrap: true });
        return;
      }
    }
    const b = shrink(base, 30, false);
    setFit({ size: b.s, nowrap: false });
  }, [base, maxHeight, maxWidth, preferNoWrap, minRatio, contentKey]);

  return (
    <div
      ref={ref}
      className={className}
      style={{ ...style, fontSize: fit.size, whiteSpace: fit.nowrap ? 'nowrap' : 'normal' }}
    >
      {children}
    </div>
  );
}
