import { useState } from 'react';
import { usePresentation } from '../../stores/PresentationContext';
import { OverlayDialog } from '../dialogs/OverlayDialog';
import './ControlBar.css';

/** Buttons only — the keyboard model lives in the provider so output windows can use it too. */
export function ControlBar() {
  const { state, currentPlaylist, liveItem, nextItem, prevItem, presentCursor, setBlack, setClear, dispatch } =
    usePresentation();
  const { isBlack, isClear, currentItemIndex, cursorSlideIndex, currentSlideIndex, videoPlaying } = state.presentation;
  const [overlayDlg, setOverlayDlg] = useState(false);
  const overlaySet = !!state.settings.overlay?.mediaId;
  const overlayOn = state.presentation.overlayOn;
  const total = currentPlaylist?.items.length ?? 0;
  const liveIsVideo = liveItem?.type === 'video' || liveItem?.type === 'youtube';

  return (
    <div className="control-bar">
      <div className="control-group">
        <button className="ctrl-btn" onClick={prevItem} title="Previous playlist item (PageUp)" disabled={currentItemIndex <= 0}>
          ⏮ Item
        </button>
        <button className="ctrl-btn" onClick={nextItem} title="Next playlist item (PageDown)" disabled={total === 0 || currentItemIndex >= total - 1}>
          Item ⏭
        </button>
      </div>

      <div className="control-group">
        <button className="ctrl-btn primary" onClick={presentCursor} title="Show the highlighted slide (Space). Pressing again moves to the next slide.">
          Show on screen <span className="kbd">Space</span>
        </button>
      </div>

      <div className="control-group text-xs text-muted" style={{ gap: 8, alignItems: 'center' }}>
        <span>
          {liveItem && <span className="legend-live">● On screen {currentSlideIndex + 1}</span>}
          {(!liveItem || cursorSlideIndex !== currentSlideIndex) && <span className="legend-cursor"> ◆ Highlighted {cursorSlideIndex + 1}</span>}
        </span>
      </div>

      {liveIsVideo && (
        <div className="control-group">
          <button className="ctrl-btn" onClick={() => dispatch({ type: 'VIDEO_TOGGLE' })} title="Play / pause (P)">
            {videoPlaying ? '⏸ Pause' : '▶ Play'}
          </button>
          <button className="ctrl-btn" onClick={() => dispatch({ type: 'VIDEO_RESTART' })} title="Restart (R)">
            ⟲ Restart
          </button>
        </div>
      )}

      <div className="control-group" style={{ marginLeft: 'auto' }}>
        <button
          className={`ctrl-btn ${overlayOn ? 'active' : ''}`}
          onClick={() => (overlaySet ? dispatch({ type: 'SET_OVERLAY_ON', value: !overlayOn }) : setOverlayDlg(true))}
          title={overlaySet ? 'Show / hide the overlay picture (O)' : 'Choose an overlay picture (logo, QR code…)'}
        >
          Overlay <span className="kbd">O</span>
        </button>
        <button className="ctrl-btn" onClick={() => setOverlayDlg(true)} title="Choose overlay picture, position and size">
          ⚙
        </button>
        <button className={`ctrl-btn ${isBlack ? 'active danger' : ''}`} onClick={() => setBlack(!isBlack)} title="Black screen (B)">
          Black
        </button>
        <button className={`ctrl-btn ${isClear ? 'active' : ''}`} onClick={() => setClear(!isClear)} title="Clear text — keep background (C)">
          Clear
        </button>
      </div>
      {overlayDlg && <OverlayDialog onClose={() => setOverlayDlg(false)} />}
    </div>
  );
}
