import { useEffect, useState } from 'react';
import { idbGet, idbHas, idbPut } from './idb';

export interface StoredMedia {
  blob: Blob;
  name: string;
  type: string;
  size: number;
  added: number;
}

function newId(): string {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Save a user-chosen file into IndexedDB so it keeps working offline. */
export async function saveMediaFile(file: File): Promise<string> {
  const id = newId();
  const rec: StoredMedia = {
    blob: file,
    name: file.name,
    type: file.type,
    size: file.size,
    added: Date.now(),
  };
  await idbPut('media', id, rec);
  return id;
}

export const getMedia = (id: string) => idbGet<StoredMedia>('media', id);
export const hasMedia = (id: string) => idbHas('media', id);

// One object URL per media id for the life of the window (cheap, avoids flicker).
const urlCache = new Map<string, string>();

export async function getMediaUrl(id: string): Promise<string | null> {
  const cached = urlCache.get(id);
  if (cached) return cached;
  const rec = await getMedia(id);
  if (!rec) return null;
  const url = URL.createObjectURL(rec.blob);
  urlCache.set(id, url);
  return url;
}

/** `media:<id>` strings are used for theme backgrounds. */
export function mediaIdFromRef(ref?: string): string | undefined {
  return ref && ref.startsWith('media:') ? ref.slice(6) : undefined;
}

export function useMediaUrl(id?: string): { url: string | null; missing: boolean } {
  const [state, setState] = useState<{ id?: string; url: string | null; missing: boolean }>({
    id,
    url: null,
    missing: false,
  });
  useEffect(() => {
    let alive = true;
    if (!id) {
      setState({ id, url: null, missing: false });
      return;
    }
    getMediaUrl(id)
      .then((url) => alive && setState({ id, url, missing: !url }))
      .catch(() => alive && setState({ id, url: null, missing: true }));
    return () => {
      alive = false;
    };
  }, [id]);
  // Don't show a previous item's url while the new one loads
  return state.id === id ? { url: state.url, missing: state.missing } : { url: null, missing: false };
}

export function extractYouTubeId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m =
    s.match(/[?&]v=([\w-]{11})/) ||
    s.match(/youtu\.be\/([\w-]{11})/) ||
    s.match(/youtube(?:-nocookie)?\.com\/(?:embed|shorts|live)\/([\w-]{11})/);
  return m ? m[1] : null;
}
