import { usePresentation } from '../../stores/PresentationContext';
import type { PlaylistItem } from '../../types';
import { saveMediaFile } from '../../utils/media';
import './ItemOptions.css';

/**
 * Options for the selected playlist item. Docked at the bottom of the window (just above the
 * control bar) so it never moves with the slides. Groups are separated and labelled.
 */
export function ItemOptions({ item }: { item: PlaylistItem }) {
  const { dispatch, state } = usePresentation();
  const cues = item.cues ?? {};
  const setCues = (c: Partial<NonNullable<PlaylistItem['cues']>>) =>
    dispatch({ type: 'UPDATE_ITEM', id: item.id, updates: { cues: { ...cues, ...c } } });
  const update = (updates: Partial<PlaylistItem>) => dispatch({ type: 'UPDATE_ITEM', id: item.id, updates });

  const canPickPicture = item.type === 'image' || item.type === 'empty';
  const pickPicture = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const mediaId = await saveMediaFile(f);
    update({ type: 'image', mediaId });
  };

  return (
    <div className="item-bar">
      <div className="opt-title">
        <span className="type-chip">{item.type === 'empty' ? 'blank' : item.type}</span>
        <span>Item options</span>
      </div>

      <div className="opt-group">
        <span className="opt-label">Name</span>
        <input type="text" className="opt-input name" value={item.title} onChange={(e) => update({ title: e.target.value })} />
      </div>

      {canPickPicture && (
        <div className="opt-group">
          <span className="opt-label">Picture</span>
          <label className="opt-btn">
            {item.mediaId ? 'Change…' : 'Choose…'}
            <input type="file" accept="image/*" hidden onChange={(e) => (void pickPicture(e.target.files), (e.target.value = ''))} />
          </label>
        </div>
      )}

      <div className="opt-group" title="Sent to the cue webhook (Settings → Stream Deck & cues) when this item goes on screen">
        <span className="opt-label">Cues</span>
        <label className={`opt-chip ${cues.startCaptions ? 'on' : ''}`}>
          <input type="checkbox" checked={!!cues.startCaptions} onChange={(e) => setCues({ startCaptions: e.target.checked })} />
          Start captions
        </label>
        <input
          type="text"
          className="opt-input cue"
          placeholder="Cue name, e.g. lights/3"
          value={cues.streamDeckAction ?? ''}
          onChange={(e) => setCues({ streamDeckAction: e.target.value })}
        />
      </div>

      {item.type === 'video' && (
        <div className="opt-group">
          <span className="opt-label">Video</span>
          <label className={`opt-chip ${item.loop ? 'on' : ''}`}>
            <input type="checkbox" checked={!!item.loop} onChange={(e) => update({ loop: e.target.checked })} />
            Loop
          </label>
        </div>
      )}

      {state.themes.length > 1 && (
        <div className="opt-group">
          <span className="opt-label">Theme</span>
          <select className="opt-input" value={item.themeOverrideId ?? ''} onChange={(e) => update({ themeOverrideId: e.target.value || undefined })}>
            <option value="">(default)</option>
            {state.themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
