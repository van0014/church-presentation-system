import { useState } from 'react';
import type { OverlayConfig, OverlayPosition } from '../../types';
import { usePresentation } from '../../stores/PresentationContext';
import { Modal } from './Modal';
import { MediaPicker } from '../media/MediaPicker';
import { MediaThumb } from '../media/MediaThumb';
import { ScaledCanvas } from '../common/ScaledCanvas';
import { SlideRenderer } from '../output/SlideRenderer';

const POSITIONS: { id: OverlayPosition; label: string }[] = [
  { id: 'top-left', label: 'Top left' },
  { id: 'top', label: 'Top centre' },
  { id: 'top-right', label: 'Top right' },
  { id: 'center', label: 'Centre' },
  { id: 'bottom-left', label: 'Bottom left' },
  { id: 'bottom', label: 'Bottom centre' },
  { id: 'bottom-right', label: 'Bottom right' },
  { id: 'full', label: 'Whole screen' },
];

/** Pick the overlay picture (logo, QR code, lower third…) and where it sits. Preview = real Main. */
export function OverlayDialog({ onClose }: { onClose: () => void }) {
  const { state, dispatch, snapshot } = usePresentation();
  const cfg = state.settings.overlay;
  const [picking, setPicking] = useState(!cfg?.mediaId);
  const set = (updates: Partial<OverlayConfig>) =>
    dispatch({
      type: 'SET_SETTINGS',
      updates: { overlay: { position: 'bottom-right', size: 18, opacity: 1, mediaId: '', ...cfg, ...updates } },
    });

  const preview = { ...snapshot, overlay: cfg?.mediaId ? cfg : null, isBlack: false };

  return (
    <Modal title="Overlay picture" onClose={onClose} wide>
      <div className="theme-grid">
        <div>
          <p className="hint" style={{ marginBottom: 12 }}>
            A picture shown <b>on top of</b> whatever is on screen — a logo, a QR code for translation captions, a
            lower third. Use a PNG with transparency. Turn it on and off with the <b>Overlay</b> button or the <b>O</b> key.
          </p>
          <div className="field">
            <label>Picture</label>
            <div className="row">
              {cfg?.mediaId && (
                <div style={{ width: 96, flex: 'none' }}>
                  <MediaThumb id={cfg.mediaId} kind="image" />
                </div>
              )}
              <button className="btn btn-secondary" onClick={() => setPicking(true)}>
                {cfg?.mediaId ? 'Change…' : 'Choose picture…'}
              </button>
            </div>
          </div>
          {cfg?.mediaId && (
            <>
              <div className="field">
                <label>Position</label>
                <select value={cfg.position} onChange={(e) => set({ position: e.target.value as OverlayPosition })}>
                  {POSITIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              {cfg.position !== 'full' && (
                <div className="field">
                  <label>Size: {cfg.size}% of the screen width</label>
                  <input type="range" min={4} max={100} step={1} value={cfg.size} onChange={(e) => set({ size: parseInt(e.target.value, 10) })} />
                </div>
              )}
              <div className="field">
                <label>Opacity: {Math.round(cfg.opacity * 100)}%</label>
                <input type="range" min={0.1} max={1} step={0.05} value={cfg.opacity} onChange={(e) => set({ opacity: parseFloat(e.target.value) })} />
              </div>
              <div className="footer-actions" style={{ justifyContent: 'flex-start' }}>
                <button className="btn btn-primary" onClick={() => dispatch({ type: 'SET_OVERLAY_ON', value: !state.presentation.overlayOn })}>
                  {state.presentation.overlayOn ? 'Hide on screen' : 'Show on screen'}
                </button>
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    dispatch({ type: 'SET_OVERLAY_ON', value: false });
                    dispatch({ type: 'SET_SETTINGS', updates: { overlay: undefined } });
                  }}
                >
                  Remove overlay
                </button>
              </div>
            </>
          )}
        </div>
        <div className="theme-preview-wrap">
          <div className="theme-preview" style={{ aspectRatio: `${preview.canvas.w} / ${preview.canvas.h}` }}>
            <ScaledCanvas w={preview.canvas.w} h={preview.canvas.h}>
              <SlideRenderer snap={preview} mode="preview" />
            </ScaledCanvas>
          </div>
          <p className="hint" style={{ marginTop: 8 }}>Preview over what is on screen now.</p>
        </div>
      </div>
      {picking && (
        <MediaPicker
          title="Overlay picture"
          onClose={() => setPicking(false)}
          onPick={(mediaId) => {
            set({ mediaId });
            setPicking(false);
          }}
        />
      )}
    </Modal>
  );
}
