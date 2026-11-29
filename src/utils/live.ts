import type { LiveSnapshot, PlaylistItem, Song, Theme, AppSettings, PresentationState } from '../types';
import { scriptureSlides } from './bible';
import { getSlideAt, totalSlides } from './songText';
import { itemSlideCount } from './slides';

export const LIVE_CHANNEL = 'church-presenter-live';
export const SNAPSHOT_KEY = 'church-presenter-last-snapshot';

export function resolveTheme(
  themes: Theme[],
  settings: AppSettings,
  item?: PlaylistItem | null
): Theme {
  const wanted = item?.themeOverrideId ?? settings.defaultThemeId;
  return themes.find((t) => t.id === wanted) ?? themes.find((t) => t.isDefault) ?? themes[0];
}

export function buildSnapshot(args: {
  seq: number;
  liveItem: PlaylistItem | null;
  nextListItem: PlaylistItem | null;
  songs: Song[];
  themes: Theme[];
  settings: AppSettings;
  presentation: PresentationState;
}): LiveSnapshot {
  const { liveItem, nextListItem, songs, themes, settings, presentation } = args;
  const slideIndex = presentation.currentSlideIndex;
  const song =
    liveItem?.type === 'song' ? (songs.find((s) => s.id === liveItem.songId) ?? null) : null;

  let next: LiveSnapshot['next'] = null;
  let position = '';
  if (liveItem) {
    const count = itemSlideCount(liveItem, songs);
    if (song) {
      const here = getSlideAt(song.sections, slideIndex);
      position = `${here?.section.label ?? ''} · ${slideIndex + 1} / ${totalSlides(song.sections)}`;
      const nx = getSlideAt(song.sections, slideIndex + 1);
      if (nx) next = { kind: 'slide', lines: nx.slide.lines.map((l) => l.text) };
    } else if (liveItem.type === 'scripture' && liveItem.scripture) {
      const groups = scriptureSlides(liveItem.scripture);
      position = `${slideIndex + 1} / ${groups.length}`;
      const g = groups[slideIndex + 1];
      if (g) {
        next = {
          kind: 'slide',
          lines: g.map((i) => `${liveItem.scripture!.verses[i].number} ${liveItem.scripture!.verses[i].text}`),
        };
      }
    } else if (count > 1) {
      position = `${slideIndex + 1} / ${count}`;
    }
    if (!next && nextListItem) next = { kind: 'item', title: nextListItem.title };
  }

  return {
    seq: args.seq,
    item: liveItem,
    song,
    slideIndex,
    isBlack: presentation.isBlack,
    isClear: presentation.isClear,
    videoPlaying: presentation.videoPlaying,
    videoNonce: presentation.videoNonce,
    theme: resolveTheme(themes, settings, liveItem),
    showTranslation: settings.showTranslation,
    next,
    position,
  };
}
