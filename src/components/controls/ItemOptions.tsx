import { useState } from 'react';
import { usePresentation } from '../../stores/PresentationContext';
import type { PlaylistItem } from '../../types';
import { saveMediaFile } from '../../utils/media';
import { BIBLE_TRANSLATIONS, refetchScripture } from '../../utils/bible';
import { MediaPicker } from '../media/MediaPicker';
import { ScriptureEditDialog } from '../dialogs/ScriptureEditDialog';
import './ItemOptions.css';

/** Change translations of an existing passage, or open the full editor (text, slide layout, preview). */
function ScriptureBar({ item }: { item: PlaylistItem }) {
  const { dispatch } = usePresentation();
  const s = item.scripture!;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState(false);
  const secondary = s.secondaryTranslation?.code ?? '';

  const change = async (prim: string, sec: string) => {
    if (s.edited && !confirm('Changing translation replaces the text you edited. Continue?')) return;
    setBusy(true);
    setErr('');
    try {
      const next = await refetchScripture(s, prim, sec);
      dispatch({ type: 'UPDATE_ITEM', id: item.id, updates: { scripture: next } });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not change translation');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="opt-group" title="Look the same passage up in another translation">
      <span className="opt-label">Scripture</span>
      <select className="opt-input" disabled={busy} value={s.translation} onChange={(e) => void change(e.target.value, secondary === e.target.value ? '' : secondary)}>
        {BIBLE_TRANSLATIONS.map((t) => (
          <option key={t.code} value={t.code}>
            {t.code}
          </option>
        ))}
      </select>
      <span className="opt-label">+</span>
      <select className="opt-input" disabled={busy} value={secondary} onChange={(e) => void change(s.translation, e.target.value)}>
        <option value="">(none)</option>
        {BIBLE_TRANSLATIONS.filter((t) => t.code !== s.translation).map((t) => (
          <option key={t.code} value={t.code}>
            {t.code}
          </option>
        ))}
      </select>
      <button className="opt-btn" onClick={() => setEditing(true)}>
        Edit text &amp; layout…
      </button>
      {busy && <span className="opt-status">Looking up…</span>}
      {err && <span className="opt-status err">{err}</span>}
      {editing && (
        <ScriptureEditDialog
          scripture={s}
          onClose={() => setEditing(false)}
          onSave={(next) => {
            dispatch({
              type: 'UPDATE_ITEM',
              id: item.id,
              updates: { scripture: next, title: item.title === s.reference ? next.reference : item.title },
            });
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}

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

  const [pickBg, setPickBg] = useState(false);
  const canPickPicture = item.type === 'image' || item.type === 'empty';
  const hasBackground = item.type !== 'video' && item.type !== 'youtube';
  const bgMode = item.backgroundOverride === 'none' ? 'none' : item.backgroundOverride ? 'picture' : 'theme';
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

      {item.type === 'scripture' && item.scripture && <ScriptureBar item={item} />}

      {(item.type === 'image' || item.type === 'slideshow') && (
        <div className="opt-group" title="Fit shows the whole picture; Fill covers the screen and crops the edges">
          <span className="opt-label">Picture fit</span>
          <select className="opt-input" value={item.imageFit ?? 'contain'} onChange={(e) => update({ imageFit: e.target.value as 'contain' | 'cover' })}>
            <option value="contain">Show whole picture</option>
            <option value="cover">Fill screen (crop)</option>
          </select>
        </div>
      )}

      {hasBackground && (
        <div className="opt-group" title="Transparent pictures and the bars around a picture show this background">
          <span className="opt-label">Background</span>
          <select
            className="opt-input"
            value={bgMode}
            onChange={(e) => {
              const v = e.target.value;
              if (v === 'theme') update({ backgroundOverride: undefined });
              else if (v === 'none') update({ backgroundOverride: 'none' });
              else setPickBg(true);
            }}
          >
            <option value="theme">Theme default</option>
            <option value="picture">Own picture{bgMode === 'picture' ? ' ✓' : '…'}</option>
            <option value="none">None (plain colour)</option>
          </select>
          {bgMode === 'picture' && (
            <button className="opt-btn" onClick={() => setPickBg(true)}>
              Change…
            </button>
          )}
        </div>
      )}
      {pickBg && (
        <MediaPicker
          title="Background picture for this item"
          onClose={() => setPickBg(false)}
          onPick={(mediaId) => {
            update({ backgroundOverride: `media:${mediaId}` });
            setPickBg(false);
          }}
        />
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
