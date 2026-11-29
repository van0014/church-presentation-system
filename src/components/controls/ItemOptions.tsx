import { usePresentation } from '../../stores/PresentationContext';
import type { PlaylistItem } from '../../types';

/** Compact per-item options: rename, cues (Stream Deck / captions / lights), loop. */
export function ItemOptions({ item }: { item: PlaylistItem }) {
  const { dispatch, state } = usePresentation();
  const cues = item.cues ?? {};
  const setCues = (c: Partial<NonNullable<PlaylistItem['cues']>>) =>
    dispatch({ type: 'UPDATE_ITEM', id: item.id, updates: { cues: { ...cues, ...c } } });
  const themes = state.themes;

  return (
    <div className="item-options">
      <label>
        Name
        <input
          type="text"
          value={item.title}
          onChange={(e) => dispatch({ type: 'UPDATE_ITEM', id: item.id, updates: { title: e.target.value } })}
          style={{ width: 170 }}
        />
      </label>
      <label title="Starts CaptionKit / captions when this item goes on screen (via the cue webhook)">
        <input type="checkbox" checked={!!cues.startCaptions} onChange={(e) => setCues({ startCaptions: e.target.checked })} />
        Start captions
      </label>
      <label title="Sent to the cue webhook as {action}, e.g. lights/3">
        Cue
        <input
          type="text"
          placeholder="e.g. lights/3"
          value={cues.streamDeckAction ?? ''}
          onChange={(e) => setCues({ streamDeckAction: e.target.value })}
          style={{ width: 120 }}
        />
      </label>
      {item.type === 'video' && (
        <label>
          <input
            type="checkbox"
            checked={!!item.loop}
            onChange={(e) => dispatch({ type: 'UPDATE_ITEM', id: item.id, updates: { loop: e.target.checked } })}
          />
          Loop
        </label>
      )}
      {themes.length > 1 && (
        <label>
          Theme
          <select
            value={item.themeOverrideId ?? ''}
            onChange={(e) => dispatch({ type: 'UPDATE_ITEM', id: item.id, updates: { themeOverrideId: e.target.value || undefined } })}
            style={{ padding: '4px 6px', fontSize: '0.82rem' }}
          >
            <option value="">(default)</option>
            {themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
