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
  const [open, setOpen] = useState<Record<OutputRole, boolean>>({ main: false, stage: false });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentSong = getCurrentSong();

  // Show which output windows are currently open
  useEffect(() => {
    const t = setInterval(() => setOpen({ main: isOutputOpen('main'), stage: isOutputOpen('stage') }), 1000);
    return () => clearInterval(t);
  }, []);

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
    <div className="operator-layout">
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
          <PlaylistPanel />
        </aside>

        <main className="panel center-panel">
          <SlideNavigator />
        </main>

        <aside className="panel library-panel">
          <PreviewPanel />
          <div className="panel-header library-header">
            <h2>Songs</h2>
            <button className="btn btn-ghost text-xs" onClick={() => fileInputRef.current?.click()}>
              + Import
            </button>
          </div>
          <div style={{ padding: '8px 8px 0' }}>
            <input type="text" placeholder="Search songs…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: '100%', padding: '6px 10px', fontSize: '0.85rem' }} />
          </div>
          <div className="library-songs library-songs-full">
            {state.songs.length === 0 && (
              <p className="text-muted text-sm" style={{ padding: '12px 14px' }}>
                No songs yet. Import a SongSelect .txt file.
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
              </div>
            ))}
          </div>
        </aside>
      </div>

      <ControlBar />
      <StatusBar onOpenOffline={() => setSettings('offline')} onOpenScreens={() => setSettings('screens')} />

      {settings && <SettingsDialog initialTab={settings} onClose={() => setSettings(null)} />}
    </div>
  );
}
