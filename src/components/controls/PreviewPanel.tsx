import { usePresentation } from '../../stores/PresentationContext';
import { ScaledCanvas } from '../common/ScaledCanvas';
import { SlideRenderer } from '../output/SlideRenderer';
import './PreviewPanel.css';

/** Small "what the audience sees right now" monitor, rendered by the same code as the Main window. */
export function PreviewPanel() {
  const { snapshot, state } = usePresentation();
  const { isBlack, isClear } = state.presentation;
  return (
    <div className="preview-panel">
      <div className="preview-label">
        On screen now
        {isBlack && <span className="flag-black"> · BLACK</span>}
        {isClear && !isBlack && <span className="flag-clear"> · CLEAR</span>}
      </div>
      <div className="preview-stage" style={{ aspectRatio: `${snapshot.canvas.w} / ${snapshot.canvas.h}` }}>
        <ScaledCanvas w={snapshot.canvas.w} h={snapshot.canvas.h}>
          <SlideRenderer snap={snapshot} mode="preview" />
        </ScaledCanvas>
        {!snapshot.item && !isBlack && <div className="preview-empty">Nothing shown yet</div>}
      </div>
    </div>
  );
}
