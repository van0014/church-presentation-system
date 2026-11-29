import { useEffect, useState } from 'react';
import { idbDelete, idbEach, idbGet, idbHas, idbPut } from './idb';

export interface StoredMedia {
  blob: Blob;
  name: string;
  type: string;
  size: number;
  added: number;
}

/** Same file → same id, so importing a picture twice never stores it twice. */
export function mediaIdFor(name: string, size: number, lastModified: number): string {
  const str = `${name}|${size}|${lastModified}`;
  let h1 = 0x811c9dc5;
  let h2 = 5381;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = (Math.imul(h2, 33) + c) >>> 0;
  }
  return `m-${h1.toString(36)}${h2.toString(36)}-${size.toString(36)}`;
}

export type MediaKind = 'image' | 'video' | 'other';
export const mediaKind = (type: string): MediaKind =>
  type.startsWith('image/') ? 'image' : type.startsWith('video/') ? 'video' : 'other';

export interface MediaInfo {
  id: string;
  name: string;
  type: string;
  kind: MediaKind;
  size: number;
  added: number;
}

/** Save a user-chosen file into IndexedDB so it keeps working offline. */
export async function saveMediaFile(file: File): Promise<string> {
  const id = mediaIdFor(file.name, file.size, file.lastModified);
  if (await idbHas('media', id)) return id;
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

/** Everything in the media library, newest first. */
export async function listMedia(): Promise<MediaInfo[]> {
  const out: MediaInfo[] = [];
  await idbEach<StoredMedia>('media', (id, v) =>
    out.push({ id, name: v.name, type: v.type, kind: mediaKind(v.type), size: v.size, added: v.added })
  );
  return out.sort((a, b) => b.added - a.added);
}

export async function deleteMedia(id: string): Promise<void> {
  const url = urlCache.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    urlCache.delete(id);
  }
  await idbDelete('media', id);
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
