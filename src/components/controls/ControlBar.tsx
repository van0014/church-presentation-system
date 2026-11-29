import { usePresentation } from '../../stores/PresentationContext';
import './ControlBar.css';

/** Buttons only — the keyboard model lives in the provider so output windows can use it too. */
export function ControlBar() {
  const { state, currentPlaylist, liveItem, nextItem, prevItem, moveCursorSpatial, presentCursor, setBlack, setClear, dispatch } =
    usePresentation();
  const { isBlack, isClear, currentItemIndex, cursorSlideIndex, currentSlideIndex, videoPlaying } = state.presentation;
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
        <button className="ctrl-btn" onClick={() => moveCursorSpatial('left')} title="Highlight left (←)">
          ◀
        </button>
        <button className="ctrl-btn" onClick={() => moveCursorSpatial('up')} title="Highlight up (↑)">
          ▲
        </button>
        <button className="ctrl-btn primary" onClick={presentCursor} title="Show highlighted slide (Space)">
          Show on screen
        </button>
        <button className="ctrl-btn" onClick={() => moveCursorSpatial('down')} title="Highlight down (↓)">
          ▼
        </button>
        <button className="ctrl-btn" onClick={() => moveCursorSpatial('right')} title="Highlight right (→)">
          ▶
        </button>
      </div>

      <div className="control-group text-xs text-muted" style={{ gap: 8, alignItems: 'center' }}>
        <span>
          Highlight {cursorSlideIndex + 1}
          {cursorSlideIndex !== currentSlideIndex && liveItem && <span> · On screen {currentSlideIndex + 1}</span>}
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
        <button className={`ctrl-btn ${isBlack ? 'active danger' : ''}`} onClick={() => setBlack(!isBlack)} title="Black screen (B)">
          Black
        </button>
        <button className={`ctrl-btn ${isClear ? 'active' : ''}`} onClick={() => setClear(!isClear)} title="Clear text — keep background (C)">
          Clear
        </button>
      </div>
    </div>
  );
}
