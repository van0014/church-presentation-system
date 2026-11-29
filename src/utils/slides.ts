import type { PlaylistItem, Song } from '../types';
import { scriptureSlides } from './bible';
import { totalSlides } from './songText';

/** How many "slides" (arrow-key steps) an item has. */
export function itemSlideCount(item: PlaylistItem | null | undefined, songs: Song[]): number {
  if (!item) return 0;
  switch (item.type) {
    case 'song': {
      const s = songs.find((x) => x.id === item.songId);
      return s ? Math.max(1, totalSlides(s.sections)) : 1;
    }
    case 'scripture':
      return item.scripture ? Math.max(1, scriptureSlides(item.scripture).length) : 1;
    case 'slideshow':
      return Math.max(1, item.mediaIds?.length ?? 1);
    default:
      return 1;
  }
}
