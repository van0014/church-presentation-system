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

  return { snap, connected, sendKey };
}

function useClock(): string {
  const fmt = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  const [t, setT] = useState(fmt);
  useEffect(() => {
    const id = setInterval(() => setT(fmt()), 1000);
    return () => clearInterval(id);
  }, []);
  return t;
}

/**
 * Audience (main) or stage-monitor window. Pure follower: it never edits data.
 * Open with ?view=main or ?view=stage (the operator's Screens panel does this).
 */
export function OutputWindow({ mode }: { mode: OutputRole }) {
  const { snap, connected, sendKey } = useLiveSnapshot();
  const clock = useClock();
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    document.title = `Church Presenter — ${mode === 'main' ? 'Main screen' : 'Stage monitor'}`;
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, [mode]);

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
        <ScaledCanvas>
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
