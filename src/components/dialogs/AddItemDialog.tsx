import { useState } from 'react';
import type { PlaylistItem } from '../../types';
import { usePresentation } from '../../stores/PresentationContext';
import { Modal } from './Modal';
import { ScriptureEditor } from './ScriptureEditor';
import { extractYouTubeId, saveMediaFile } from '../../utils/media';

type Tab = 'song' | 'scripture' | 'image' | 'slideshow' | 'video' | 'youtube' | 'blank';
const TABS: { id: Tab; label: string }[] = [
  { id: 'song', label: '🎵 Song' },
  { id: 'scripture', label: '📖 Scripture' },
  { id: 'image', label: '🖼️ Picture' },
  { id: 'slideshow', label: '📑 Slideshow' },
  { id: 'video', label: '🎬 Video' },
  { id: 'youtube', label: '▶ YouTube' },
  { id: 'blank', label: '⬜ Blank' },
];

type NewItem = Omit<PlaylistItem, 'order' | 'id'>;
const stem = (n: string) => n.replace(/\.[^.]+$/, '');

export function AddItemDialog({ onClose, initialTab = 'song' }: { onClose: () => void; initialTab?: Tab }) {
  const { state, addItem } = usePresentation();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [yt, setYt] = useState('');
  const [loop, setLoop] = useState(false);

  const done = (item: NewItem) => {
    addItem(item);
    onClose();
  };

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const pickImages = (files: FileList | null) =>
    files &&
    guard(async () => {
      for (const f of Array.from(files)) {
        const mediaId = await saveMediaFile(f);
        addItem({ type: 'image', title: stem(f.name), mediaId });
      }
      onClose();
    });

  const pickSlideshow = (files: FileList | null) =>
    files &&
    guard(async () => {
      const sorted = Array.from(files).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      const ids: string[] = [];
      for (const f of sorted) ids.push(await saveMediaFile(f));
      done({ type: 'slideshow', title: title.trim() || 'Slideshow', mediaIds: ids });
    });

  const pickVideo = (files: FileList | null) =>
    files?.[0] &&
    guard(async () => {
      const f = files[0];
      const mediaId = await saveMediaFile(f);
      done({ type: 'video', title: title.trim() || stem(f.name), mediaId, loop });
    });

  const songs = state.songs.filter((s) => s.title.toLowerCase().includes(search.toLowerCase()));

  return (
    <Modal title="Add to playlist" onClose={onClose} wide={tab === 'scripture'}>
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'song' && (
        <div>
          <input
            type="text"
            autoFocus
            style={{ width: '100%' }}
            placeholder="Search your songs…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="list">
            {songs.length === 0 && <p className="hint">No songs yet — use “Import .txt” in the top bar.</p>}
            {songs.map((s) => (
              <button key={s.id} className="list-item" onClick={() => done({ type: 'song', title: s.title, songId: s.id })}>
                <span>{s.title}</span>
                <span className="hint">{s.artist}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'scripture' && (
        <ScriptureEditor saveLabel="Add to playlist" onSave={(scripture) => done({ type: 'scripture', title: scripture.reference, scripture })} />
      )}

      {tab === 'image' && (
        <div>
          <p className="hint">Choose one or more pictures. Each becomes its own playlist item. They are saved on this computer so they work offline.</p>
          <input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => pickImages(e.target.files)} />
        </div>
      )}

      {tab === 'slideshow' && (
        <div>
          <div className="field">
            <label>Slideshow name</label>
            <input type="text" value={title} placeholder="Slideshow" onChange={(e) => setTitle(e.target.value)} />
          </div>
          <p className="hint">Choose all the pictures at once; they are ordered by file name. Arrow keys step through them.</p>
          <input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => pickSlideshow(e.target.files)} />
        </div>
      )}

      {tab === 'video' && (
        <div>
          <div className="field">
            <label>Title (optional)</label>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <label className="row" style={{ marginBottom: 10 }}>
            <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
            <span>Loop (for background / countdown videos)</span>
          </label>
          <input type="file" accept="video/*" disabled={busy} onChange={(e) => pickVideo(e.target.files)} />
          <p className="hint" style={{ marginTop: 8 }}>Big videos take a moment to save. MP4 (H.264) plays everywhere.</p>
        </div>
      )}

      {tab === 'youtube' && (
        <div>
          <div className="field">
            <label>YouTube link</label>
            <input type="text" autoFocus value={yt} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => setYt(e.target.value)} />
          </div>
          <div className="field">
            <label>Title</label>
            <input type="text" value={title} placeholder="e.g. Sermon intro video" onChange={(e) => setTitle(e.target.value)} />
          </div>
          <p className="hint">
            Plays through YouTube’s own player, so it needs internet and YouTube may show its usual ads.
            For anything that must be reliable, download the video yourself and add it as a Video file instead.
          </p>
          <div className="footer-actions">
            <button
              className="btn btn-primary"
              onClick={() => {
                const id = extractYouTubeId(yt);
                if (!id) return setError('That doesn’t look like a YouTube link.');
                done({ type: 'youtube', title: title.trim() || 'YouTube video', youtubeId: id });
              }}
            >
              Add
            </button>
          </div>
        </div>
      )}

      {tab === 'blank' && (
        <div>
          <div className="field">
            <label>Name</label>
            <input type="text" autoFocus value={title} placeholder="Announcements" onChange={(e) => setTitle(e.target.value)} />
          </div>
          <p className="hint">Shows only the background — good for a pause between items. Tip: attach a Stream Deck / caption cue to it afterwards.</p>
          <div className="footer-actions">
            <button className="btn btn-primary" onClick={() => done({ type: 'empty', title: title.trim() || 'Blank' })}>
              Add
            </button>
          </div>
        </div>
      )}

      {busy && <div className="msg-warn">Saving…</div>}
      {error && <div className="msg-error">{error}</div>}
    </Modal>
  );
}
