import { useCallback, useEffect, useState } from 'react';
import { usePresentation } from '../../stores/PresentationContext';
import { deleteMedia, listMedia, type MediaInfo } from '../../utils/media';
import { MediaThumb } from './MediaThumb';
import { useImport } from './useImport';
import './MediaLibrary.css';

const stem = (n: string) => n.replace(/\.[^.]+$/, '');

function sizeLabel(n: number): string {
  return n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Imported pictures & videos: import once, reuse in any playlist or template. */
export function MediaLibrary({ refreshKey, onNotice }: { refreshKey: number; onNotice: (m: string) => void }) {
  const { state, addItem, currentItem, dispatch } = usePresentation();
  const importFiles = useImport();
  const [items, setItems] = useState<MediaInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<'all' | 'image' | 'video'>('all');

  const reload = useCallback(() => void listMedia().then(setItems), []);
  useEffect(reload, [reload, refreshKey]);

  const usage = (id: string) =>
    state.playlists.reduce(
      (n, p) => n + p.items.filter((it) => it.mediaId === id || it.mediaIds?.includes(id)).length,
      0
    );

  const doImport = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      onNotice(await importFiles(files));
    } catch (e) {
      onNotice(e instanceof Error ? e.message : 'Import failed');
    }
    setBusy(false);
    reload();
  };

  const remove = async (m: MediaInfo) => {
    const n = usage(m.id);
    const msg = n
      ? `“${m.name}” is used by ${n} playlist item${n > 1 ? 's' : ''}. Deleting it leaves those items empty. Delete anyway?`
      : `Delete “${m.name}” from the library?`;
    if (!confirm(msg)) return;
    await deleteMedia(m.id);
    reload();
  };

  // If the selected item is a picture/blank, offer "use here" to swap in a library picture
  const canReplace = currentItem && (currentItem.type === 'image' || currentItem.type === 'empty');

  const shown = items.filter((m) => filter === 'all' || m.kind === filter);

  return (
    <div className="ml">
      <div className="ml-bar">
        <label className="btn btn-primary text-xs" style={{ cursor: 'pointer' }}>
          {busy ? 'Importing…' : '+ Import pictures & videos'}
          <input type="file" accept="image/*,video/*" multiple hidden disabled={busy} onChange={(e) => (void doImport(e.target.files), (e.target.value = ''))} />
        </label>
        <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="ml-filter">
          <option value="all">All</option>
          <option value="image">Pictures</option>
          <option value="video">Videos</option>
        </select>
      </div>
      <p className="hint ml-hint">Tip: drag files from your folder onto this window. Drop onto the playlist to add them straight in.</p>

      {shown.length === 0 && <p className="hint" style={{ padding: '10px 12px' }}>No {filter === 'all' ? 'pictures or videos' : filter + 's'} yet.</p>}
      <div className="ml-grid">
        {shown.map((m) => (
          <div key={m.id} className="ml-card" title={`${m.name} · ${sizeLabel(m.size)}`}>
            <MediaThumb id={m.id} kind={m.kind === 'video' ? 'video' : 'image'} />
            <div className="ml-name truncate">{stem(m.name)}</div>
            <div className="ml-actions">
              <button
                title="Add to the end of the playlist"
                onClick={() => addItem({ type: m.kind === 'video' ? 'video' : 'image', title: stem(m.name), mediaId: m.id })}
              >
                ＋ Add
              </button>
              {canReplace && m.kind === 'image' && (
                <button
                  title="Use this picture for the selected item"
                  onClick={() => dispatch({ type: 'UPDATE_ITEM', id: currentItem!.id, updates: { type: 'image', mediaId: m.id } })}
                >
                  Use here
                </button>
              )}
              {m.kind === 'image' && (
                <button
                  title="Use as the background picture of the current theme"
                  onClick={() => {
                    const id = state.settings.defaultThemeId;
                    dispatch({ type: 'UPDATE_THEME', id, updates: { backgroundImage: `media:${m.id}` } });
                    onNotice(`“${stem(m.name)}” is now the background picture.`);
                  }}
                >
                  Background
                </button>
              )}
              {m.kind === 'image' && (
                <button
                  title="Show on top of the slides (logo, QR code…) — toggle with the Overlay button or O"
                  onClick={() => {
                    const cur = state.settings.overlay;
                    dispatch({ type: 'SET_SETTINGS', updates: { overlay: { position: 'bottom-right', size: 18, opacity: 1, ...cur, mediaId: m.id } } });
                    dispatch({ type: 'SET_OVERLAY_ON', value: true });
                  }}
                >
                  Overlay
                </button>
              )}
              <button title="Delete from library" onClick={() => void remove(m)}>
                ✕
              </button>
            </div>
            {usage(m.id) > 0 && <span className="ml-used">in use</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
