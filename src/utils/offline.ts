import type { Playlist, Song } from '../types';
import { hasMedia } from './media';

export interface OfflineReport {
  at: number;
  total: number;
  ready: number;
  /** Problems the operator should know about before the service starts */
  warnings: string[];
  persisted: boolean;
}

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW failed', e));
  });
}

/** Ask the browser not to evict our data when disk space is low. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* ignore */
  }
  return false;
}

/** Warm the service-worker cache with every file the page is using right now. */
async function warmAppShell(): Promise<boolean> {
  try {
    const urls = new Set<string>([window.location.pathname]);
    document
      .querySelectorAll<HTMLScriptElement | HTMLLinkElement>('script[src], link[rel="stylesheet"], link[rel="icon"]')
      .forEach((el) => {
        const u = (el as HTMLScriptElement).src || (el as HTMLLinkElement).href;
        if (u && u.startsWith(window.location.origin)) urls.add(u);
      });
    await Promise.all([...urls].map((u) => fetch(u, { cache: 'reload' })));
    return true;
  } catch {
    return false;
  }
}

/**
 * Check (and where possible prepare) everything the chosen playlist needs
 * so the service survives an internet outage. Run when a playlist is chosen
 * and whenever the output windows are opened.
 */
export async function prepareOffline(playlist: Playlist | null, songs: Song[]): Promise<OfflineReport> {
  const warnings: string[] = [];
  let total = 0;
  let ready = 0;
  const ok = () => {
    total += 1;
    ready += 1;
  };

  if (navigator.onLine) {
    const shell = await warmAppShell();
    total += 1;
    if (shell) ready += 1;
    else warnings.push('Could not cache the app itself — keep the internet on until this clears.');
  } else {
    total += 1;
    const cached = !!(await caches?.match(window.location.pathname, { ignoreSearch: true }).catch(() => null));
    if (cached) ready += 1;
    else warnings.push('App files are not cached on this computer yet.');
  }

  for (const item of playlist?.items ?? []) {
    switch (item.type) {
      case 'song': {
        total += 1;
        if (songs.some((s) => s.id === item.songId)) ready += 1;
        else warnings.push(`Song missing from library: ${item.title}`);
        break;
      }
      case 'scripture':
        if (item.scripture?.verses.length) ok();
        else {
          total += 1;
          warnings.push(`Scripture has no text: ${item.title}`);
        }
        break;
      case 'image':
      case 'video': {
        total += 1;
        if (item.mediaId && (await hasMedia(item.mediaId))) ready += 1;
        else warnings.push(`File missing from this computer: ${item.title} — re-add it.`);
        break;
      }
      case 'slideshow': {
        for (const id of item.mediaIds ?? []) {
          total += 1;
          if (await hasMedia(id)) ready += 1;
          else warnings.push(`A picture is missing from slideshow: ${item.title}`);
        }
        break;
      }
      case 'youtube':
        total += 1;
        warnings.push(`YouTube needs internet while playing: ${item.title}`);
        break;
      default:
        break;
    }
  }

  const persisted = await requestPersistence();
  return { at: Date.now(), total, ready, warnings, persisted };
}
