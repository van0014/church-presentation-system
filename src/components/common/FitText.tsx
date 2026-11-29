import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Preferred font size (px on the 1920×1080 canvas) */
  base: number;
  /** The block may not grow taller than this; text shrinks until it fits */
  maxHeight: number;
  /** Changes when the content changes, so fitting is recomputed */
  contentKey: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * Keeps the author's line breaks and lets long lines wrap naturally, then
 * shrinks the whole block (never below a readable minimum) until it fits.
 */
export function FitText({ children, base, maxHeight, contentKey, className, style }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(base);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let s = base;
    el.style.fontSize = `${s}px`;
    let guard = 0;
    while (el.scrollHeight > maxHeight && s > 30 && guard < 60) {
      s = Math.max(30, Math.floor(s * 0.95));
      el.style.fontSize = `${s}px`;
      guard += 1;
    }
    setSize(s);
  }, [base, maxHeight, contentKey]);

  return (
    <div ref={ref} className={className} style={{ ...style, fontSize: size }}>
      {children}
    </div>
  );
}
