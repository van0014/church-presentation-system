import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { usePresentation } from '../../stores/PresentationContext';
import { PlaylistPanel } from '../playlist/PlaylistPanel';
import { ControlBar } from '../controls/ControlBar';
import { StatusBar } from '../controls/StatusBar';
import { PreviewPanel } from '../controls/PreviewPanel';
import { SlideNavigator } from '../lyrics/SlideNavigator';
import { LineBreakEditor } from '../lyrics/LineBreakEditor';
import { SettingsDialog, type SettingsTab } from '../dialogs/SettingsDialog';
import { ItemOptions } from '../controls/ItemOptions';
import { MediaLibrary } from '../media/MediaLibrary';
import { useImport } from '../media/useImport';
import { openOutputs } from '../dialogs/outputs';
import { importSongsFromFiles } from '../../utils/importSong';
import { isOutputOpen } from '../../utils/screens';
import type { OutputRole, Song } from '../../types';
import './OperatorLayout.css';

export function OperatorLayout() {
  const { state, dispatch, currentItem: item, getCurrentSong, addItem, runOfflineCheck } = usePresentation();
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [settings, setSettings] = useState<SettingsTab | null>(null);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'songs' | 'media'>('songs');
  const [mediaKey, setMediaKey] = useState(0);
  const [dragging, setDragging] = useState(false);
  const importFiles = useImport();
  const [open, setOpen] = useState<Record<OutputRole, boolean>>({ main: false, stage: false });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentSong = getCurrentSong();

  // Show which output windows are currently open
  useEffect(() => {
    const t = setInterval(() => setOpen({ main: isOutputOpen('main'), stage: isOutputOpen('stage') }), 1000);
    return () => clearInterval(t);
  }, []);

  const onWindowDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!e.dataTransfer.files.length) return;
    try {
      setNotice(await importFiles(e.dataTransfer.files));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Import failed');
    }
    setTab('media');
    setMediaKey((k) => k + 1);
  };

  const removeSong = (song: Song) => {
    const used = state.playlists.reduce((n, p) => n + p.items.filter((i) => i.songId === song.id).length, 0);
    const msg = used
      ? `“${song.title}” is used in ${used} playlist item${used > 1 ? 's' : ''}. Delete it from the library anyway?`
      : `Delete “${song.title}” from the library?`;
    if (confirm(msg)) dispatch({ type: 'DELETE_SONG', id: song.id });
  };

  const handleSaveSong = (updated: Song) => {
    dispatch({ type: 'UPDATE_SONG', id: updated.id, updates: updated });
    setEditingSong(null);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const songs = await importSongsFromFiles(files);
      songs.forEach((song) => dispatch({ type: 'ADD_SONG', song }));
      if (songs.length > 0) setEditingSong(songs[0]);
    } catch (err) {
      console.error('Import failed', err);
      setNotice('Could not import that file.');
    }
    e.target.value = '';
  };

  const openScreens = async (roles: OutputRole[]) => {
    const r = await openOutputs(state.settings, roles);
    const msgs = [...r.warnings];
    if (r.blocked.length) msgs.push(`Pop-up blocked for ${r.blocked.join(' & ')} — click its button again.`);
    setNotice(msgs.join(' '));
    void runOfflineCheck(); // key moment: make sure the service is cached
  };

  if (editingSong) {
    return (
      <div className="operator-layout" data-modal="true">
        <LineBreakEditor song={editingSong} onSave={handleSaveSong} onCancel={() => setEditingSong(null)} />
      </div>
    );
  }

  const songs = state.songs.filter((s) => s.title.toLowerCase().includes(search.toLowerCase()));

  return (
    <div
      className="operator-layout"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={onWindowDrop}
    >
      {dragging && <div className="drop-hint">Drop pictures, videos or song .txt files to import</div>}
      {!state.presentation.isOnline && (
        <div className="offline-banner">
          ⚠ No internet — running from this computer’s saved copy. YouTube and new scripture lookups are unavailable.
        </div>
      )}
      {state.saveError && (
        <div className="offline-banner error-banner">
          ⚠ Changes could not be saved in this browser ({state.saveError}). Download a backup (Settings → Backup).
        </div>
      )}
      {notice && (
        <div className="offline-banner notice-banner" onClick={() => setNotice('')}>
          {notice} <span style={{ opacity: 0.7 }}>(click to dismiss)</span>
        </div>
      )}

      <header className="operator-header">
        <div className="logo">
          <span className="logo-mark">✝</span>
          <span className="logo-text">Church Presenter</span>
        </div>
        <div className="header-actions">
          {item?.type === 'song' && currentSong && (
            <button className="btn btn-secondary" onClick={() => setEditingSong(currentSong)} title="Edit line breaks">
              {currentSong.lineBreaksReviewed ? 'Edit breaks' : 'Review breaks'}
            </button>
          )}
          <button className="btn btn-ghost" onClick={() => fileInputRef.current?.click()} title="Import SongSelect .txt">
            Import .txt
          </button>
          <input ref={fileInputRef} type="file" accept=".txt,text/plain" multiple style={{ display: 'none' }} onChange={handleFilesSelected} />
          <button className="btn btn-ghost" title="Settings" onClick={() => setSettings('screens')}>
            ⚙ Settings
          </button>
          <button className={`btn ${open.main ? 'btn-secondary' : 'btn-primary'}`} onClick={() => openScreens(['main'])} title="Open / focus the Main (audience) window">
            {open.main ? '● ' : ''}Main
          </button>
          <button className={`btn ${open.stage ? 'btn-secondary' : 'btn-primary'}`} onClick={() => openScreens(['stage'])} title="Open / focus the Stage monitor">
            {open.stage ? '● ' : ''}Stage
          </button>
        </div>
      </header>

      <div className="operator-body">
        <aside className="panel playlist-panel">
          <PlaylistPanel onNotice={setNotice} onImported={() => setMediaKey((k) => k + 1)} />
        </aside>

        <main className="panel center-panel">
          <SlideNavigator />
        </main>

        <aside className="panel library-panel">
          <PreviewPanel />
          <div className="lib-tabs">
            <button className={`lib-tab ${tab === 'songs' ? 'active' : ''}`} onClick={() => setTab('songs')}>
              Songs
            </button>
            <button className={`lib-tab ${tab === 'media' ? 'active' : ''}`} onClick={() => setTab('media')}>
              Pictures &amp; videos
            </button>
          </div>

          {tab === 'media' ? (
            <MediaLibrary refreshKey={mediaKey} onNotice={setNotice} />
          ) : (
            <>
              <div style={{ padding: '8px 8px 0', display: 'flex', gap: 6 }}>
                <input type="text" placeholder="Search songs…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1, minWidth: 0, padding: '6px 10px', fontSize: '0.85rem' }} />
                <button className="btn btn-secondary text-xs" onClick={() => fileInputRef.current?.click()}>
                  + Import
                </button>
              </div>
              <div className="library-songs library-songs-full">
                {state.songs.length === 0 && (
                  <p className="text-muted text-sm" style={{ padding: '12px 14px' }}>
                    No songs yet. Import a SongSelect .txt file (or drop it on this window).
                  </p>
                )}
                {songs.map((song) => (
                  <div key={song.id} className={`library-song-item ${currentSong?.id === song.id ? 'active' : ''}`}>
                    <div className="library-song-main">
                      <div className="library-song-title truncate">{song.title}</div>
                      <div className="library-song-meta text-xs text-muted">
                        {song.sections.reduce((n, s) => n + s.slides.length, 0)} slides
                        {!song.lineBreaksReviewed && <span className="needs-review"> · needs review</span>}
                      </div>
                    </div>
                    <button className="mini-btn" title="Add to playlist" onClick={() => addItem({ type: 'song', title: song.title, songId: song.id })}>
                      ＋
                    </button>
                    <button className="mini-btn" title="Edit line breaks" onClick={() => setEditingSong(song)}>
                      ✎
                    </button>
                    <button className="mini-btn" title="Delete song" onClick={() => removeSong(song)}>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </aside>
      </div>

      {item && <ItemOptions item={item} />}
      <ControlBar />
      <StatusBar onOpenOffline={() => setSettings('offline')} onOpenScreens={() => setSettings('screens')} />

      {settings && <SettingsDialog initialTab={settings} onClose={() => setSettings(null)} />}
    </div>
  );
}
