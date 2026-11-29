import { usePresentation } from '../../stores/PresentationContext';
import { canvasFor, shapeLabel, stageCanvasFor, stageShapeLabel } from '../../utils/live';
import './StatusBar.css';

export function StatusBar({ onOpenOffline, onOpenScreens }: { onOpenOffline: () => void; onOpenScreens: () => void }) {
  const { state, liveItem } = usePresentation();
  const { isOnline } = state.presentation;
  const r = state.offlineReport;
  const warnings = r?.warnings.length ?? 0;
  const canvas = canvasFor(state.settings);
  const main = state.settings.lastMainScreen;
  // Does the real Main screen have a different shape from the slides? (bars will show)
  const mismatch = !!main && Math.abs(main.w / main.h - canvas.w / canvas.h) > 0.02;
  const stageC = stageCanvasFor(state.settings);
  const stageScreen = state.settings.lastStageScreen;
  const stageMismatch = !!stageScreen && Math.abs(stageScreen.w / stageScreen.h - stageC.w / stageC.h) > 0.02;

  return (
    <div className="status-bar">
      <div className="status-left">
        <span className={`status-dot ${isOnline ? 'online' : 'offline'}`} />
        <span className="text-xs">{isOnline ? 'Online' : 'Offline'}</span>
        {r && (
          <button className="status-link" onClick={onOpenOffline} title="Open offline check">
            {warnings === 0 ? `✓ Ready offline (${r.ready}/${r.total})` : `⚠ ${warnings} offline warning${warnings > 1 ? 's' : ''}`}
          </button>
        )}
        <button
          className={`status-link ${mismatch ? 'mismatch' : ''}`}
          onClick={onOpenScreens}
          title={
            mismatch
              ? `Main screen is ${main!.w}×${main!.h} but slides are drawn ${canvas.w}×${canvas.h} — black bars will show. Click to change the slide shape.`
              : 'Slide shape used by all previews and screens. Click to change.'
          }
        >
          ▭ Main {shapeLabel(state.settings)}
          {mismatch ? ' ⚠' : ''}
        </button>
        <button
          className={`status-link ${stageMismatch ? 'mismatch' : ''}`}
          onClick={onOpenScreens}
          title={
            stageMismatch
              ? `Stage screen is ${stageScreen!.w}×${stageScreen!.h} but the stage view is drawn ${stageC.w}×${stageC.h} — black bars will show.`
              : 'Stage monitor shape (set under Settings → Stage monitor). Click to change.'
          }
        >
          ▭ Stage {stageShapeLabel(state.settings)}
          {stageMismatch ? ' ⚠' : ''}
        </button>
        <span className="text-xs text-muted" style={{ marginLeft: 12 }}>
          On screen: {state.presentation.isBlack ? 'BLACK' : liveItem ? liveItem.title : 'nothing'}
        </span>
      </div>
      <div className="status-right text-xs text-muted">
        ←↑→↓ highlight · Space show / next · PageUp/PageDown item · B black · C clear · P/R video
      </div>
    </div>
  );
}
