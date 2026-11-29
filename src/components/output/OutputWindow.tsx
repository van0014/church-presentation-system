import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveSnapshot, OutputRole } from '../../types';
import { LIVE_CHANNEL, SNAPSHOT_KEY } from '../../utils/live';
import { ScaledCanvas } from '../common/ScaledCanvas';
import { SlideRenderer, StageView } from './SlideRenderer';
import './Output.css';

/** Keys forwarded to the operator so a focused output window never "swallows" Space. */
const FORWARD = new Set([
  'Space', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'PageUp', 'PageDown', 'KeyB', 'KeyC', 'Escape', 'KeyP', 'KeyR',
]);

function loadLast(): LiveSnapshot | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    return raw ? (JSON.parse(raw) as LiveSnapshot) : null;
  } catch {
    return null;
  }
}

function useLiveSnapshot() {
  const [snap, setSnap] = useState<LiveSnapshot | null>(loadLast);
  const [connected, setConnected] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    const ch = new BroadcastChannel(LIVE_CHANNEL);
    channel.current = ch;
    ch.onmessage = (ev) => {
      if (ev.data?.type === 'SNAPSHOT') {
        setSnap(ev.data.snapshot as LiveSnapshot);
        setConnected(true);
      }
    };
    ch.postMessage({ type: 'HELLO' });
    return () => {
      ch.close();
      channel.current = null;
    };
  }, []);

  // Keep asking until an operator answers (operator may be opened after this window)
  useEffect(() => {
    if (connected) return;
    const t = setInterval(() => channel.current?.postMessage({ type: 'HELLO' }), 2000);
    return () => clearInterval(t);
  }, [connected]);

  const sendKey = useCallback((code: string) => {
    channel.current?.postMessage({ type: 'KEY', code });
  }, []);
  const sendScreen = useCallback((role: OutputRole, w: number, h: number) => {
    channel.current?.postMessage({ type: 'SCREEN', role, w, h });
  }, []);

  return { snap, connected, sendKey, sendScreen };
}

function useClock(clock24: boolean): string {
  const [t, setT] = useState('');
  useEffect(() => {
    const fmt = () =>
      new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: !clock24 });
    setT(fmt());
    const id = setInterval(() => setT(fmt()), 1000);
    return () => clearInterval(id);
  }, [clock24]);
  return t;
}

/**
 * Audience (main) or stage-monitor window. Pure follower: it never edits data.
 * Open with ?view=main or ?view=stage (the operator's Screens panel does this).
 */
export function OutputWindow({ mode }: { mode: OutputRole }) {
  const { snap, connected, sendKey, sendScreen } = useLiveSnapshot();
  const clock = useClock(snap?.stage?.clock24 ?? true);
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    document.title = `Church Presenter — ${mode === 'main' ? 'Main screen' : 'Stage monitor'}`;
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, [mode]);

  // Each output tells the operator what screen it is on, so its shape can match the real display
  useEffect(() => {
    const report = () => sendScreen(mode, window.screen.width, window.screen.height);
    report();
    const t = setInterval(report, 3000); // also covers window moved to another screen
    document.addEventListener('fullscreenchange', report);
    return () => {
      clearInterval(t);
      document.removeEventListener('fullscreenchange', report);
    };
  }, [mode, sendScreen, connected]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => {});
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (FORWARD.has(e.code)) {
        e.preventDefault();
        sendKey(e.code);
      }
    };
    const onClick = () => {
      // A click is also the browser's "user gesture" that unlocks video sound
      if (!document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => {});
    };
    const onMove = () => {
      setIdle(false);
      window.clearTimeout(idleTimer.current);
      idleTimer.current = window.setTimeout(() => setIdle(true), 2000);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('click', onClick);
    window.addEventListener('mousemove', onMove);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('click', onClick);
      window.removeEventListener('mousemove', onMove);
    };
  }, [toggleFullscreen, sendKey]);

  return (
    <div className={`output-root ${fullscreen && idle ? 'hide-cursor' : ''}`}>
      {snap ? (
        <ScaledCanvas w={(mode === 'stage' ? snap.stageCanvas : snap.canvas)?.w ?? 1920} h={(mode === 'stage' ? snap.stageCanvas : snap.canvas)?.h ?? 1080}>
          {mode === 'stage' ? <StageView snap={snap} clock={clock} /> : <SlideRenderer snap={snap} mode="main" />}
        </ScaledCanvas>
      ) : null}
      {!connected && <div className="output-wait">Waiting for the operator window…</div>}
      {!fullscreen && (
        <div className="output-hint">Click this window (or press F) for fullscreen · F11 also works</div>
      )}
    </div>
  );
}
