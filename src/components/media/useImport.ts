import { usePresentation } from '../../stores/PresentationContext';
import { importSongsFromFiles } from '../../utils/importSong';
import { mediaKind, saveMediaFile } from '../../utils/media';

const stem = (n: string) => n.replace(/\.[^.]+$/, '');
/** Formats Chrome/Firefox can't show — better to say so now than show a blank screen on Sunday. */
const unplayable = (f: File) => /heic|heif/i.test(f.type) || /\.(heic|heif|avi|wmv|flv)$/i.test(f.name);

export interface ImportOptions {
  /** Also put each picture/video on the end of the current playlist */
  addToPlaylist?: boolean;
}

/**
 * One importer for the Media panel, the "Add to playlist" dialog and drag-and-drop:
 * pictures + videos go into the media library (IndexedDB, works offline),
 * .txt files become songs.
 */
export function useImport() {
  const { dispatch, addItem } = usePresentation();

  return async (files: FileList | File[], opts: ImportOptions = {}): Promise<string> => {
    const list = Array.from(files);
    let pics = 0;
    let vids = 0;
    let songs = 0;
    const skipped: string[] = [];

    const txt = list.filter((f) => /\.txt$/i.test(f.name) || f.type === 'text/plain');
    if (txt.length) {
      const parsed = await importSongsFromFiles(txt);
      parsed.forEach((song) => dispatch({ type: 'ADD_SONG', song }));
      songs = parsed.length;
    }

    // natural order so IMG_2 comes before IMG_10
    const unsupported = list.filter(unplayable).map((f) => f.name);
    const media = list
      .filter((f) => mediaKind(f.type) !== 'other' && !unplayable(f))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    for (const f of media) {
      try {
        const mediaId = await saveMediaFile(f);
        const kind = mediaKind(f.type);
        if (kind === 'image') pics += 1;
        else vids += 1;
        if (opts.addToPlaylist) addItem({ type: kind as 'image' | 'video', title: stem(f.name), mediaId });
      } catch {
        skipped.push(f.name);
      }
    }
    for (const f of list) {
      if (!txt.includes(f) && mediaKind(f.type) === 'other' && !unplayable(f)) skipped.push(f.name);
    }

    const parts: string[] = [];
    if (pics) parts.push(`${pics} picture${pics > 1 ? 's' : ''}`);
    if (vids) parts.push(`${vids} video${vids > 1 ? 's' : ''}`);
    if (songs) parts.push(`${songs} song${songs > 1 ? 's' : ''}`);
    let msg = parts.length ? `Imported ${parts.join(', ')}${opts.addToPlaylist ? ' and added to the playlist' : ''}.` : 'Nothing imported.';
    if (unsupported.length)
      msg += ` Browsers can't show ${unsupported.slice(0, 3).join(', ')}${unsupported.length > 3 ? '…' : ''} — save HEIC as JPG, AVI/WMV as MP4, then import again.`;
    if (skipped.length) msg += ` Skipped (not a picture, video or .txt): ${skipped.slice(0, 3).join(', ')}${skipped.length > 3 ? '…' : ''}.`;
    return msg;
  };
}
