import { useState } from 'react';
import type React from 'react';
import { usePresentation, newId } from '../../stores/PresentationContext';
import type { PlaylistItem } from '../../types';
import { AddItemDialog } from '../dialogs/AddItemDialog';
import { NewPlaylistDialog } from '../dialogs/NewPlaylistDialog';
import { useImport } from '../media/useImport';
import './PlaylistPanel.css';

const typeIcons: Record<string, string> = {
  song: '🎵',
  scripture: '📖',
  image: '🖼️',
  video: '🎬',
  youtube: '▶',
  slideshow: '📑',
  empty: '⬜',
};

export function PlaylistPanel({ onNotice, onImported }: { onNotice: (m: string) => void; onImported: () => void }) {
  const { state, dispatch, currentPlaylist: playlist, goToItem, presentItem, liveItem } = usePresentation();
  const currentIndex = state.presentation.currentItemIndex;
  const [adding, setAdding] = useState(false);
  const [creating, setCreating] = useState(false);
  const [menu, setMenu] = useState(false);
  const [dropping, setDropping] = useState(false);
  const importFiles = useImport();

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation(); // don't also trigger the window-level "library only" drop
    setDropping(false);
    if (!e.dataTransfer.files.length) return;
    try {
      onNotice(await importFiles(e.dataTransfer.files, { addToPlaylist: !!playlist }));
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Import failed');
    }
    onImported();
  };

  const rename = () => {
    if (!playlist) return;
    const name = prompt('Playlist name', playlist.name);
    if (name?.trim()) dispatch({ type: 'UPDATE_PLAYLIST', id: playlist.id, updates: { name: name.trim() } });
    setMenu(false);
  };
  const duplicate = () => {
    if (!playlist) return;
    const now = new Date().toISOString();
    dispatch({
      type: 'ADD_PLAYLIST',
      select: true,
      playlist: {
        ...playlist,
        id: newId('pl'),
        name: `${playlist.name} copy`,
        createdAt: now,
        updatedAt: now,
        items: playlist.items.map((it) => ({ ...it, id: newId('item') })),
      },
    });
    setMenu(false);
  };
  const remove = () => {
    if (playlist && confirm(`Delete playlist “${playlist.name}”?`)) dispatch({ type: 'DELETE_PLAYLIST', id: playlist.id });
    setMenu(false);
  };

  return (
    <div
      className={`playlist-panel-inner ${dropping ? 'dropping' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDropping(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDropping(false)}
      onDrop={onDrop}
    >
      <div className="panel-header playlist-header">
        <h2>Playlist</h2>
        <div className="playlist-picker">
          <select
            value={playlist?.id ?? ''}
            onChange={(e) => dispatch({ type: 'LOAD_PLAYLIST', playlistId: e.target.value })}
            aria-label="Choose playlist"
          >
            {state.playlists.length === 0 && <option value="">(none)</option>}
            {state.playlists.map((p) => (
              <option key={p.id} value={p.id}>
                {p.isTemplate ? '★ ' : ''}
                {p.name}
              </option>
            ))}
          </select>
          <div className="menu-wrap">
            <button className="btn btn-ghost icon-btn" onClick={() => setMenu((m) => !m)} aria-label="Playlist options">
              ⋯
            </button>
            {menu && (
              <div className="menu" onMouseLeave={() => setMenu(false)}>
                <button onClick={() => (setCreating(true), setMenu(false))}>New playlist…</button>
                {playlist && <button onClick={rename}>Rename</button>}
                {playlist && <button onClick={duplicate}>Duplicate</button>}
                {playlist && (
                  <button
                    onClick={() => {
                      dispatch({ type: 'UPDATE_PLAYLIST', id: playlist.id, updates: { isTemplate: !playlist.isTemplate } });
                      setMenu(false);
                    }}
                  >
                    {playlist.isTemplate ? 'Stop being a template' : 'Use as a template'}
                  </button>
                )}
                {playlist && (
                  <button className="danger" onClick={remove}>
                    Delete
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        {playlist?.date && <div className="playlist-date text-xs text-muted">{playlist.date}</div>}
      </div>

      {!playlist ? (
        <div className="playlist-empty">
          <p>No playlist yet</p>
          <button className="btn btn-primary" onClick={() => setCreating(true)}>
            Create Sunday service
          </button>
        </div>
      ) : (
        <>
          <div className="playlist-items">
            {playlist.items.length === 0 && <p className="hint" style={{ padding: 12 }}>Empty. Use “+ Add item” below.</p>}
            {playlist.items.map((item, index) => (
              <Row
                key={item.id}
                item={item}
                index={index}
                last={index === playlist.items.length - 1}
                isActive={index === currentIndex}
                isLive={liveItem?.id === item.id}
                onSelect={() => goToItem(index)}
                onPresent={() => presentItem(index)}
                onMove={(d) => dispatch({ type: 'MOVE_ITEM', index, delta: d })}
                onRemove={() => dispatch({ type: 'REMOVE_ITEM', index })}
              />
            ))}
          </div>
          <div className="playlist-footer">
            <button className="btn btn-secondary text-sm" style={{ flex: 1 }} onClick={() => setAdding(true)}>
              + Add item
            </button>
          </div>
        </>
      )}

      {adding && <AddItemDialog onClose={() => setAdding(false)} />}
      {creating && <NewPlaylistDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

function Row({
  item,
  index,
  last,
  isActive,
  isLive,
  onSelect,
  onPresent,
  onMove,
  onRemove,
}: {
  item: PlaylistItem;
  index: number;
  last: boolean;
  isActive: boolean;
  isLive: boolean;
  onSelect: () => void;
  onPresent: () => void;
  onMove: (d: number) => void;
  onRemove: () => void;
}) {
  return (
    <div
      className={`playlist-item ${isActive ? 'active' : ''} ${isLive ? 'live' : ''}`}
      onClick={onSelect}
      onDoubleClick={onPresent}
      title="Click to select · double-click to show on screen"
    >
      <span className="item-index">{index + 1}</span>
      <span className="item-icon">{typeIcons[item.type] || '•'}</span>
      <div className="item-info">
        <div className="item-title truncate">{item.title}</div>
        <div className="item-type text-xs text-muted">
          {isLive ? <span className="live-tag">● ON SCREEN</span> : item.type}
        </div>
      </div>
      {(item.cues?.startCaptions || item.cues?.streamDeckAction || item.cues?.lightingScene) && (
        <span className="cue-badge" title="Has cues">
          ⚡
        </span>
      )}
      <span className="row-actions" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        <button disabled={index === 0} onClick={() => onMove(-1)} title="Move up (Alt+↑)">
          ▲
        </button>
        <button disabled={last} onClick={() => onMove(1)} title="Move down (Alt+↓)">
          ▼
        </button>
        <button onClick={onRemove} title="Remove from playlist">
          ✕
        </button>
      </span>
    </div>
  );
}
