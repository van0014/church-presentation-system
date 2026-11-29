/**
 * Multi-screen support (Chrome / Edge via the Window Management API; other
 * browsers fall back to the single current screen and still work, they just
 * can't be placed automatically — drag the window and press F11).
 *
 * Screens are recognised by label + resolution + pixel ratio + internal flag,
 * NOT by position, so swapping cables or re-arranging displays in the OS still
 * maps "Main" and "Stage" to the right physical screens.
 */
import type { OutputRole, ScreenSignature } from '../types';

export interface ScreenInfo {
  sig: ScreenSignature;
  left: number;
  top: number;
  isPrimary: boolean;
  /** True if this is the screen the operator window is currently on */
  isCurrent: boolean;
}

export type ScreenPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';

interface ScreenDetailed {
  label?: string;
  width: number;
  height: number;
  availLeft?: number;
  availTop?: number;
  left?: number;
  top?: number;
  devicePixelRatio?: number;
  isInternal?: boolean;
  isPrimary?: boolean;
}
interface ScreenDetailsLike {
  screens: ScreenDetailed[];
  currentScreen: ScreenDetailed;
  addEventListener: (t: string, cb: () => void) => void;
}
type WinWithMgmt = Window & { getScreenDetails?: () => Promise<ScreenDetailsLike> };

export function windowManagementSupported(): boolean {
  return typeof (window as WinWithMgmt).getScreenDetails === 'function';
}

export async function screenPermission(): Promise<ScreenPermission> {
  if (!windowManagementSupported()) return 'unsupported';
  try {
    const st = await navigator.permissions.query({ name: 'window-management' as PermissionName });
    return st.state as ScreenPermission;
  } catch {
    return 'prompt';
  }
}

function toInfo(s: ScreenDetailed, current: ScreenDetailed): ScreenInfo {
  return {
    sig: {
      label: s.label || 'Screen',
      width: s.width,
      height: s.height,
      dpr: Math.round((s.devicePixelRatio ?? window.devicePixelRatio ?? 1) * 100) / 100,
      isInternal: !!s.isInternal,
    },
    left: s.left ?? s.availLeft ?? 0,
    top: s.top ?? s.availTop ?? 0,
    isPrimary: !!s.isPrimary,
    isCurrent: s === current,
  };
}

/** Must be called from a click the first time so Chrome can show its permission prompt. */
export async function detectScreens(): Promise<{
  screens: ScreenInfo[];
  permission: ScreenPermission;
}> {
  const w = window as WinWithMgmt;
  if (w.getScreenDetails) {
    try {
      const d = await w.getScreenDetails();
      return {
        screens: d.screens.map((s) => toInfo(s, d.currentScreen)),
        permission: 'granted',
      };
    } catch {
      /* denied or dismissed → fall through to single screen */
      const permission = await screenPermission();
      return { screens: [single()], permission: permission === 'granted' ? 'prompt' : permission };
    }
  }
  return { screens: [single()], permission: 'unsupported' };
}

function single(): ScreenInfo {
  const s = window.screen;
  return {
    sig: {
      label: 'This screen',
      width: s.width,
      height: s.height,
      dpr: Math.round(window.devicePixelRatio * 100) / 100,
      isInternal: false,
    },
    left: (s as Screen & { availLeft?: number }).availLeft ?? 0,
    top: (s as Screen & { availTop?: number }).availTop ?? 0,
    isPrimary: true,
    isCurrent: true,
  };
}

export function subscribeScreenChanges(cb: () => void): () => void {
  let off = false;
  const w = window as WinWithMgmt;
  if (!w.getScreenDetails) return () => {};
  screenPermission().then((p) => {
    if (p !== 'granted' || off) return;
    w.getScreenDetails!().then((d) => !off && d.addEventListener('screenschange', cb)).catch(() => {});
  });
  return () => {
    off = true;
  };
}

/** How well a saved signature matches a live screen (0 = no match). */
export function matchScore(sig: ScreenSignature, s: ScreenInfo): number {
  const o = s.sig;
  if (sig.width !== o.width || sig.height !== o.height) return 0;
  let score = 2;
  if (sig.label === o.label) score += 4;
  if (sig.dpr === o.dpr) score += 1;
  if (sig.isInternal === o.isInternal) score += 1;
  return score;
}

/** Pick the live screen for a saved signature, never reusing one already taken. */
export function findScreen(
  sig: ScreenSignature | undefined,
  screens: ScreenInfo[],
  taken: ScreenInfo[] = []
): { screen?: ScreenInfo; exact: boolean } {
  if (!sig) return { exact: false };
  let best: ScreenInfo | undefined;
  let bestScore = 0;
  for (const s of screens) {
    if (taken.includes(s)) continue;
    const sc = matchScore(sig, s);
    if (sc > bestScore) {
      best = s;
      bestScore = sc;
    }
  }
  return { screen: best, exact: bestScore >= 6 };
}

export function describeScreen(sig: ScreenSignature): string {
  return `${sig.label} · ${sig.width}×${sig.height}${sig.isInternal ? ' · built-in' : ''}`;
}

// ---------- Opening output windows ----------

export function outputUrl(role: OutputRole): string {
  const u = new URL(window.location.href);
  u.search = `?view=${role}`;
  u.hash = '';
  return u.toString();
}

const openWindows: Partial<Record<OutputRole, Window | null>> = {};

export function openOutput(role: OutputRole, screen?: ScreenInfo): Window | null {
  const existing = openWindows[role];
  const features = screen
    ? `popup=yes,left=${screen.left},top=${screen.top},width=${Math.min(screen.sig.width, 1280)},height=${Math.min(screen.sig.height, 720)}`
    : 'popup=yes,width=1280,height=720';
  if (existing && !existing.closed) {
    try {
      if (screen) existing.moveTo(screen.left, screen.top);
      existing.focus();
    } catch {
      /* ignore */
    }
    return existing;
  }
  const w = window.open(outputUrl(role), `church-presenter-${role}`, features);
  openWindows[role] = w;
  return w;
}

export function isOutputOpen(role: OutputRole): boolean {
  const w = openWindows[role];
  return !!w && !w.closed;
}

export function closeOutput(role: OutputRole) {
  const w = openWindows[role];
  if (w && !w.closed) w.close();
  openWindows[role] = null;
}
