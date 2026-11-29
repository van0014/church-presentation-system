import type { LiveSnapshot, PlaylistItem, Song, Theme, AppSettings, PresentationState, SlideShape, StageShape, Scripture } from '../types';
import { scriptureSlides } from './bible';
import { getSlideAt, totalSlides } from './songText';
import { itemSlideCount } from './slides';

export const LIVE_CHANNEL = 'church-presenter-live';
export const SNAPSHOT_KEY = 'church-presenter-last-snapshot';

export const CANVAS_H = 1080;

export const SLIDE_SHAPES: { id: SlideShape; label: string; ratio?: number }[] = [
  { id: '16:9', label: '16:9 — 1920×1080 (standard)', ratio: 16 / 9 },
  { id: '16:10', label: '16:10 — 1728×1080', ratio: 16 / 10 },
  { id: '4:3', label: '4:3 — 1440×1080 (older projectors)', ratio: 4 / 3 },
  { id: '21:9', label: '21:9 — 2520×1080 (ultrawide)', ratio: 21 / 9 },
  { id: 'main', label: 'Match the Main screen' },
];

/** The one place the slide shape is decided. Height is fixed, width follows the shape. */
export function canvasFor(settings: AppSettings): { w: number; h: number } {
  let ratio = 16 / 9;
  if (settings.slideShape === 'main') {
    const m = settings.lastMainScreen;
    if (m && m.w > 0 && m.h > 0) ratio = m.w / m.h;
  } else {
    ratio = SLIDE_SHAPES.find((s) => s.id === settings.slideShape)?.ratio ?? ratio;
  }
  return { w: Math.round(CANVAS_H * ratio), h: CANVAS_H };
}

export const STAGE_SHAPES: { id: StageShape; label: string }[] = [
  { id: 'stage', label: 'Match the Stage screen (recommended)' },
  ...SLIDE_SHAPES.filter((s) => s.id !== 'main').map((s) => ({ id: s.id as StageShape, label: s.label })),
];

function ratioOf(shape: Exclude<StageShape, 'stage'>): number {
  return SLIDE_SHAPES.find((s) => s.id === shape)?.ratio ?? 16 / 9;
}

/** Canvas for the Stage monitor. Follows the stage screen's own shape by default (often 4:3). */
export function stageCanvasFor(settings: AppSettings): { w: number; h: number } {
  let ratio = 16 / 9;
  if (settings.stageShape === 'stage') {
    const m = settings.lastStageScreen;
    if (m && m.w > 0 && m.h > 0) ratio = m.w / m.h;
  } else {
    ratio = ratioOf(settings.stageShape);
  }
  return { w: Math.round(CANVAS_H * ratio), h: CANVAS_H };
}

export function stageShapeLabel(settings: AppSettings): string {
  const c = stageCanvasFor(settings);
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
  const d = g(c.w, c.h);
  const name = settings.stageShape === 'stage' ? `${c.w / d}:${c.h / d}` : settings.stageShape;
  return `${name} · ${c.w}×${c.h}`;
}

/** Short label for the status bar, e.g. "16:9 · 1920×1080" */
export function shapeLabel(settings: AppSettings): string {
  const c = canvasFor(settings);
  const name = settings.slideShape === 'main' ? 'Main' : settings.slideShape;
  return `${name} · ${c.w}×${c.h}`;
}

/** Snapshot for showing one song slide as it would appear on Main (editor + theme previews). */
export function previewSnapshot(
  song: Song,
  slideIndex: number,
  theme: Theme,
  settings: AppSettings
): LiveSnapshot {
  return {
    seq: 0,
    canvas: canvasFor(settings),
    stageCanvas: stageCanvasFor(settings),
    stage: settings.stage,
    overlay: null,
    item: { id: 'preview', type: 'song', title: song.title, songId: song.id, order: 0 },
    song,
    slideIndex,
    isBlack: false,
    isClear: false,
    videoPlaying: false,
    videoNonce: 0,
    theme,
    showTranslation: settings.showTranslation,
    next: null,
    position: '',
  };
}

/** Snapshot of one scripture slide as Main would show it (editor previews, navigator thumbnails). */
export function scriptureSnapshot(
  scripture: Scripture,
  slideIndex: number,
  theme: Theme,
  settings: AppSettings,
  item?: Partial<PlaylistItem>
): LiveSnapshot {
  return {
    seq: 0,
    canvas: canvasFor(settings),
    stageCanvas: stageCanvasFor(settings),
    stage: settings.stage,
    overlay: null,
    item: { id: 'preview', type: 'scripture', title: scripture.reference, order: 0, ...item, scripture },
    song: null,
    slideIndex,
    isBlack: false,
    isClear: false,
    videoPlaying: false,
    videoNonce: 0,
    theme,
    showTranslation: settings.showTranslation,
    next: null,
    position: '',
  };
}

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
    canvas: canvasFor(settings),
    stageCanvas: stageCanvasFor(settings),
    stage: settings.stage,
    overlay: presentation.overlayOn && settings.overlay?.mediaId ? settings.overlay : null,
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
