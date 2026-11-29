import { useState } from 'react';
import type { Playlist } from '../../types';
import { usePresentation, newId } from '../../stores/PresentationContext';
import { Modal } from './Modal';

function nextSunday(): string {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function labelFor(iso: string): string {
  const d = new Date(iso + 'T12:00:00');
  const day = d.toLocaleDateString('en-AU', { weekday: 'long' });
  return `${day} ${d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}`;
}

export function NewPlaylistDialog({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = usePresentation();
  const templates = state.playlists.filter((p) => p.isTemplate);
  const [date, setDate] = useState(nextSunday());
  const [name, setName] = useState(labelFor(nextSunday()));
  const [nameEdited, setNameEdited] = useState(false);
  const [source, setSource] = useState(templates[0]?.id ?? '');
  const [asTemplate, setAsTemplate] = useState(false);

  const create = () => {
    const src = state.playlists.find((p) => p.id === source);
    const now = new Date().toISOString();
    const playlist: Playlist = {
      id: newId('pl'),
      name: name.trim() || labelFor(date),
      date: asTemplate ? undefined : date,
      isTemplate: asTemplate,
      createdAt: now,
      updatedAt: now,
      // Fresh item ids so the copy never shares identity with its source
      items: (src?.items ?? []).map((it, i) => ({ ...it, id: newId('item'), order: i })),
    };
    dispatch({ type: 'ADD_PLAYLIST', playlist, select: true });
    onClose();
  };

  return (
    <Modal title="New playlist" onClose={onClose}>
      <div className="field">
        <label>Start from</label>
        <select value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">Empty playlist</option>
          {state.playlists.map((p) => (
            <option key={p.id} value={p.id}>
              {p.isTemplate ? '★ Template: ' : 'Copy of: '}
              {p.name}
            </option>
          ))}
        </select>
        <span className="hint">Templates hold the items that repeat every week (welcome slide, announcements, QR code…).</span>
      </div>
      <div className="row">
        <div className="field">
          <label>Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              if (!nameEdited && e.target.value) setName(labelFor(e.target.value));
            }}
          />
        </div>
        <div className="field" style={{ flex: 2 }}>
          <label>Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameEdited(true);
            }}
          />
        </div>
      </div>
      <label className="row">
        <input type="checkbox" checked={asTemplate} onChange={(e) => setAsTemplate(e.target.checked)} />
        <span>Save this as a template (for starting future Sundays)</span>
      </label>
      <div className="footer-actions">
        <button className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-primary" onClick={create}>
          Create
        </button>
      </div>
    </Modal>
  );
}
