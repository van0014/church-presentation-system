import { useCallback, useEffect, useState } from 'react';
import { Modal } from '../dialogs/Modal';
import { listMedia, saveMediaFile, type MediaInfo } from '../../utils/media';
import { MediaThumb } from './MediaThumb';
import './MediaLibrary.css';

/** Choose a picture from the media library (or import a new one). */
export function MediaPicker({
  title = 'Choose a picture',
  onPick,
  onClose,
}: {
  title?: string;
  onPick: (mediaId: string) => void;
  onClose: () => void;
}) {
  const [items, setItems] = useState<MediaInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const reload = useCallback(() => void listMedia().then((l) => setItems(l.filter((m) => m.kind === 'image'))), []);
  useEffect(reload, [reload]);

  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const ids: string[] = [];
    for (const f of Array.from(files)) {
      if (f.type.startsWith('image/') && !/heic|heif/i.test(f.type + f.name)) ids.push(await saveMediaFile(f));
    }
    setBusy(false);
    if (ids.length === 1) onPick(ids[0]);
    else reload();
  };

  return (
    <Modal title={title} onClose={onClose} wide>
      <div className="row" style={{ marginBottom: 12 }}>
        <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
          {busy ? 'Importing…' : 'Import from this computer…'}
          <input type="file" accept="image/*" multiple hidden disabled={busy} onChange={(e) => (void importFiles(e.target.files), (e.target.value = ''))} />
        </label>
        <span className="hint">PNG, JPG, WebP, GIF, SVG. Transparent areas are kept (checkerboard = transparent).</span>
      </div>
      {items.length === 0 && <p className="hint">No pictures in the library yet — import one above.</p>}
      <div className="picker-grid">
        {items.map((m) => (
          <button key={m.id} className="picker-card" onClick={() => onPick(m.id)} title={m.name}>
            <MediaThumb id={m.id} kind="image" />
            <span className="ml-name truncate">{m.name.replace(/\.[^.]+$/, '')}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
