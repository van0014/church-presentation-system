// Core domain types for Church Presenter

export type MediaType = 'song' | 'scripture' | 'image' | 'video' | 'youtube' | 'slideshow' | 'empty';

/**
 * A single line of lyrics text.
 * Blank lines in the source text become slide breaks (they are not stored as SongLine).
 */
export interface SongLine {
  id: string;
  text: string;
}

/**
 * One slide = a group of consecutive non-blank lines.
 * In SongSelect-style .txt, slides are separated by a blank line.
 */
export interface SongSlide {
  id: string;
  lines: SongLine[];
}

/**
 * A named section / container (e.g. [Verse 1], [Chorus], [Intro]).
 * In the thumbnail / file-manager view each section is a distinct group.
 * Inside a section, blank lines create separate slides.
 */
export interface SongSection {
  id: string;
  /** Label as it appears in the file, e.g. "Verse 1", "Chorus", "Intro" */
  label: string;
  slides: SongSlide[];
}

export interface Translation {
  language: string; // e.g. 'zh', 'es'
  languageName: string;
  /** Same section/slide structure as the primary lyrics */
  sections: SongSection[];
  /** Whole-block vs line-by-line display preference */
  displayMode: 'block' | 'interleaved';
}

export interface Song {
  id: string;
  title: string;
  artist?: string;
  ccli?: string;
  /**
   * Canonical structure:
   * - [Section] headers → SongSection (groups in thumbnail view)
   * - blank line inside a section → new SongSlide
   */
  sections: SongSection[];
  translations: Translation[];
  /** Whether line breaks / slide breaks have been human-reviewed */
  lineBreaksReviewed: boolean;
  /** Raw source text (SongSelect-style) kept for round-trip editing */
  rawSource?: string;
  tags?: string[];
  lastUsed?: string; // ISO date
  googleDriveFileId?: string;
}

export interface Scripture {
  id: string;
  reference: string; // e.g. "John 3:16-18"
  translation: string; // e.g. "NIV", "ESV", "CUV"
  verses: { number: number; text: string }[];
  /** Optional second translation for side-by-side / below */
  secondaryTranslation?: {
    code: string;
    verses: { number: number; text: string }[];
  };
}

export interface MediaItem {
  id: string;
  type: MediaType;
  title: string;
  /** For songs */
  songId?: string;
  /** For scriptures */
  scripture?: Scripture;
  /** For image / video: id of a file stored in IndexedDB (works offline) */
  mediaId?: string;
  /** For slideshow: ordered ids of images stored in IndexedDB */
  mediaIds?: string[];
  /** For youtube: the 11-char video id */
  youtubeId?: string;
  /** Legacy / free-form source (URL or label) */
  source?: string;
  thumbnail?: string;
  duration?: number; // seconds
  /** Looping video flag */
  loop?: boolean;
  /** Stream Deck / cue triggers */
  cues?: {
    /** Name sent to the cue webhook, e.g. "lights/3" */
    streamDeckAction?: string;
    lightingScene?: string;
    startCaptions?: boolean;
  };
  notes?: string;
}

export interface PlaylistItem extends MediaItem {
  order: number;
  /** Optional override theme for this item */
  themeOverrideId?: string;
}

export interface Playlist {
  id: string;
  name: string;
  date?: string; // ISO date for Sunday services
  items: PlaylistItem[];
  isTemplate?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Theme {
  id: string;
  name: string;
  isDefault?: boolean;
  // Visual
  backgroundColor: string;
  /** `media:<id>` (stored in IndexedDB) */
  backgroundImage?: string;
  textColor: string;
  secondaryTextColor: string;
  fontFamily: string;
  /** Internal px — operators only see a "fit" slider, never this number */
  fontSizeBase: number;
  /** em — letter spacing (config) */
  letterSpacing?: number;
  /** em — word spacing (config) */
  wordSpacing?: number;
  // Text backing box
  textBoxEnabled: boolean;
  textBoxColor: string;
  textBoxOpacity: number; // 0-1
  textBoxPadding: number;
  textBoxBorderRadius: number;
  /** Soft shadow behind text — helps contrast when there is no box */
  textShadow: boolean;
  // Layout
  lyricsPosition: 'center' | 'lower-third' | 'top' | 'bottom';
  scriptureLayout: 'centered' | 'side-by-side' | 'stacked';
  maxLinesPerSlide: number;
  // Opacity / transitions
  transitionMs: number;
}

/** How a physical screen is recognised. Deliberately excludes position so
 *  swapping cables / re-arranging displays still matches the same screen. */
export interface ScreenSignature {
  label: string;
  width: number;
  height: number;
  dpr: number;
  isInternal: boolean;
}

export type OutputRole = 'main' | 'stage';

export interface Venue {
  id: string;
  name: string;
  defaultThemeId: string;
  mainScreenResolution?: string;
  stageScreenResolution?: string;
  streamDeckMappings?: Record<string, string>;
  notes?: string;
}

export interface AppSettings {
  currentVenueId?: string;
  defaultThemeId: string;
  preferredBibleTranslations: string[]; // e.g. ['NIV', 'ESV', 'CUV']
  cacheMode: 'full' | 'day' | 'selective';
  offlineWarningEnabled: boolean;
  youtubeQuality: '1080p' | '720p' | 'best';
  keyboardShortcuts: Record<string, string>;
  /** Which screen each output window should open on */
  screenAssignments: Partial<Record<OutputRole, ScreenSignature>>;
  /** Optional URL called (GET, no-cors) when an item with cues goes live.
   *  Use {action} / {title} placeholders. Works with Companion's HTTP API. */
  cueWebhookUrl?: string;
  /** Secondary scripture translation used when adding new passages */
  secondaryBible?: string;
  /** Show translation under lyrics on Main */
  showTranslation: boolean;
  /** Shape of the slide canvas. Everything (previews, editor, Main, Stage) uses it. */
  slideShape: SlideShape;
  /** Last size reported by the Main window's screen (used by shape "main") */
  lastMainScreen?: { w: number; h: number };
  /** Stage monitor has its own shape and look */
  stageShape: StageShape;
  lastStageScreen?: { w: number; h: number };
  stage: StageStyle;
}

export type SlideShape = '16:9' | '16:10' | '4:3' | '21:9' | 'main';
/** Stage monitor shape: like SlideShape, but can follow the stage screen instead of Main */
export type StageShape = Exclude<SlideShape, 'main'> | 'stage';

/** The stage monitor is styled on its own (it is read at a glance, from a distance). */
export interface StageStyle {
  fontFamily: string;
  /** Preferred text size in px on the stage canvas (1080 high); text shrinks to fit */
  fontSize: number;
  wordSpacing: number; // em
  letterSpacing: number; // em
  showNext: boolean;
  clock24: boolean;
}

export interface PresentationState {
  currentPlaylistId: string | null;
  /** Item selected in the operator's playlist (NOT necessarily on screen) */
  currentItemIndex: number;
  /** Id of the item currently on the output screens (null = nothing shown) */
  liveItemId: string | null;
  /** Bumps each time a different item goes live — drives cues */
  liveSerial: number;
  /** Slide currently shown on Main / Stage (live) */
  currentSlideIndex: number;
  /**
   * Operator cursor within the selected item (highlight).
   * Arrows move this; Space commits it to currentSlideIndex (on screen).
   */
  cursorSlideIndex: number;
  isBlack: boolean;
  isClear: boolean;
  isOnline: boolean;
  /** Increments to restart the current video on outputs */
  videoNonce: number;
  videoPlaying: boolean;
}

/** Everything an output window needs — sent over BroadcastChannel. Small by design:
 *  media files are read from IndexedDB by id, never transferred. */
export interface LiveSnapshot {
  seq: number;
  /** Logical canvas size (height is always 1080) */
  canvas: { w: number; h: number };
  /** Canvas size for the Stage monitor (may differ from Main) */
  stageCanvas: { w: number; h: number };
  stage: StageStyle;
  item: PlaylistItem | null;
  song: Song | null;
  slideIndex: number;
  isBlack: boolean;
  isClear: boolean;
  videoPlaying: boolean;
  videoNonce: number;
  theme: Theme;
  showTranslation: boolean;
  /** What comes next (for the stage monitor) */
  next: { kind: 'slide'; lines: string[] } | { kind: 'item'; title: string } | null;
  /** Slide label for stage, e.g. "Chorus · 2 / 6" */
  position: string;
}
