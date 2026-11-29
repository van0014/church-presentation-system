import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type Dispatch,
  type ReactNode,
} from 'react';
import type {
  AppSettings,
  LiveSnapshot,
  Playlist,
  PlaylistItem,
  PresentationState,
  Song,
  Theme,
} from '../types';
import { spatialNeighbour, type SpatialDir } from '../utils/spatialNav';
import { itemSlideCount } from '../utils/slides';
import { buildSnapshot, LIVE_CHANNEL, resolveTheme, SNAPSHOT_KEY } from '../utils/live';
import { fireCues } from '../utils/cues';
import { prepareOffline, type OfflineReport } from '../utils/offline';
import {
  defaultSettings,
  defaultTheme,
  samplePlaylist,
  sampleSongs,
  templatePlaylist,
} from '../data/samples';

const STORAGE_KEY = 'church-presenter-v2';

// ---------- State ----------

export interface AppState {
  playlists: Playlist[];
  songs: Song[];
  themes: Theme[];
  settings: AppSettings;
  presentation: PresentationState;
  offlineReport: OfflineReport | null;
  saveError: string | null;
}

export type Action =
  | { type: 'LOAD_PLAYLIST'; playlistId: string }
  | { type: 'GO_TO_ITEM'; index: number }
  | { type: 'MOVE_CURSOR'; index: number }
  | { type: 'STEP_CURSOR'; delta: number }
  | { type: 'PRESENT_CURSOR' }
  | { type: 'PRESENT_AT'; index: number }
  | { type: 'PRESENT_ITEM'; index: number }
  | { type: 'SET_BLACK'; value: boolean }
  | { type: 'SET_CLEAR'; value: boolean }
  | { type: 'SET_ONLINE'; value: boolean }
  | { type: 'VIDEO_TOGGLE' }
  | { type: 'VIDEO_RESTART' }
  | { type: 'SET_OVERLAY_ON'; value: boolean }
  | { type: 'ADD_SONG'; song: Song }
  | { type: 'UPDATE_SONG'; id: string; updates: Partial<Song> }
  | { type: 'DELETE_SONG'; id: string }
  | { type: 'ADD_PLAYLIST'; playlist: Playlist; select?: boolean }
  | { type: 'UPDATE_PLAYLIST'; id: string; updates: Partial<Playlist> }
  | { type: 'DELETE_PLAYLIST'; id: string }
  | { type: 'ADD_ITEM'; item: PlaylistItem; atIndex?: number }
  | { type: 'REMOVE_ITEM'; index: number }
  | { type: 'MOVE_ITEM'; index: number; delta: number }
  | { type: 'UPDATE_ITEM'; id: string; updates: Partial<PlaylistItem> }
  | { type: 'SET_SETTINGS'; updates: Partial<AppSettings> }
  | { type: 'ADD_THEME'; theme: Theme }
  | { type: 'UPDATE_THEME'; id: string; updates: Partial<Theme> }
  | { type: 'DELETE_THEME'; id: string }
  | { type: 'SET_OFFLINE_REPORT'; report: OfflineReport | null }
  | { type: 'SET_SAVE_ERROR'; error: string | null }
  | { type: 'IMPORT_DATA'; data: { playlists: Playlist[]; songs: Song[]; themes: Theme[]; settings: AppSettings } };

const freshPresentation = (playlistId: string | null, index = 0): PresentationState => ({
  currentPlaylistId: playlistId,
  currentItemIndex: index,
  liveItemId: null,
  liveSerial: 0,
  currentSlideIndex: 0,
  cursorSlideIndex: 0,
  isBlack: false,
  isClear: false,
  isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
  videoNonce: 0,
  videoPlaying: true,
  overlayOn: false,
});

export function loadInitialState(): AppState {
  const base: AppState = {
    playlists: [templatePlaylist, samplePlaylist],
    songs: sampleSongs,
    themes: [defaultTheme],
    settings: defaultSettings,
    presentation: freshPresentation(samplePlaylist.id),
    offlineReport: null,
    saveError: null,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw);
    const playlists: Playlist[] = Array.isArray(p.playlists) ? p.playlists : base.playlists;
    const themes: Theme[] =
      Array.isArray(p.themes) && p.themes.length
        ? p.themes.map((t: Theme) => ({ ...defaultTheme, ...t }))
        : base.themes;
    const settings: AppSettings = { ...defaultSettings, ...p.settings };
    const songs: Song[] = Array.isArray(p.songs) ? p.songs : base.songs;
    const pid =
      playlists.find((x) => x.id === p.currentPlaylistId)?.id ??
      playlists.find((x) => !x.isTemplate)?.id ??
      playlists[0]?.id ??
      null;
    const pl = playlists.find((x) => x.id === pid);
    const idx = Math.max(0, Math.min(Number(p.currentItemIndex) || 0, (pl?.items.length ?? 1) - 1));
    return { ...base, playlists, songs, themes, settings, presentation: freshPresentation(pid, idx) };
  } catch {
    return base;
  }
}

const curPlaylist = (s: AppState) =>
  s.playlists.find((p) => p.id === s.presentation.currentPlaylistId) ?? null;

const renumber = (items: PlaylistItem[]): PlaylistItem[] =>
  items.map((it, i) => ({ ...it, order: i }));

const touch = (p: Playlist, items: PlaylistItem[]): Playlist => ({
  ...p,
  items: renumber(items),
  updatedAt: new Date().toISOString(),
});

function replacePlaylist(state: AppState, p: Playlist): AppState {
  return { ...state, playlists: state.playlists.map((x) => (x.id === p.id ? p : x)) };
}

/** Put `slide` of `item` on the output screens. */
function present(state: AppState, item: PlaylistItem, slide: number): AppState {
  const p = state.presentation;
  const changed = p.liveItemId !== item.id;
  return {
    ...state,
    presentation: {
      ...p,
      liveItemId: item.id,
      liveSerial: changed ? p.liveSerial + 1 : p.liveSerial,
      currentSlideIndex: slide,
      cursorSlideIndex: slide,
      isBlack: false,
      isClear: false,
      videoPlaying: changed ? true : p.videoPlaying,
      videoNonce: changed ? p.videoNonce + 1 : p.videoNonce,
    },
  };
}

export function reducer(state: AppState, action: Action): AppState {
  const p = state.presentation;
  const pl = curPlaylist(state);
  const sel = pl?.items[p.currentItemIndex] ?? null;

  switch (action.type) {
    case 'LOAD_PLAYLIST': {
      if (!state.playlists.some((x) => x.id === action.playlistId)) return state;
      return {
        ...state,
        presentation: {
          ...p,
          currentPlaylistId: action.playlistId,
          currentItemIndex: 0,
          cursorSlideIndex: 0,
        },
      };
    }
    case 'GO_TO_ITEM': {
      if (!pl || action.index < 0 || action.index >= pl.items.length) return state;
      const item = pl.items[action.index];
      return {
        ...state,
        presentation: {
          ...p,
          currentItemIndex: action.index,
          cursorSlideIndex: p.liveItemId === item.id ? p.currentSlideIndex : 0,
        },
      };
    }
    case 'MOVE_CURSOR': {
      const count = itemSlideCount(sel, state.songs);
      return {
        ...state,
        presentation: {
          ...p,
          cursorSlideIndex: Math.max(0, Math.min(action.index, Math.max(0, count - 1))),
        },
      };
    }
    case 'STEP_CURSOR':
      return reducer(state, { type: 'MOVE_CURSOR', index: p.cursorSlideIndex + action.delta });
    case 'PRESENT_CURSOR': {
      if (!pl || !sel) return state;
      const count = itemSlideCount(sel, state.songs);
      const cursor = Math.min(p.cursorSlideIndex, count - 1);
      const liveHere = p.liveItemId === sel.id && !p.isBlack && !p.isClear;
      if (liveHere && cursor === p.currentSlideIndex) {
        // Already showing this slide → Space means "next"
        if (cursor + 1 < count) return present(state, sel, cursor + 1);
        // End of item: line up the next item, but don't put it on screen yet
        if (p.currentItemIndex + 1 < pl.items.length) {
          return {
            ...state,
            presentation: { ...p, currentItemIndex: p.currentItemIndex + 1, cursorSlideIndex: 0 },
          };
        }
        return state;
      }
      return present(state, sel, cursor);
    }
    case 'PRESENT_AT': {
      if (!sel) return state;
      const count = itemSlideCount(sel, state.songs);
      return present(state, sel, Math.max(0, Math.min(action.index, count - 1)));
    }
    case 'PRESENT_ITEM': {
      if (!pl || action.index < 0 || action.index >= pl.items.length) return state;
      const next = { ...state, presentation: { ...p, currentItemIndex: action.index } };
      return present(next, pl.items[action.index], 0);
    }
    case 'SET_BLACK':
      return { ...state, presentation: { ...p, isBlack: action.value } };
    case 'SET_CLEAR':
      return { ...state, presentation: { ...p, isClear: action.value } };
    case 'SET_ONLINE':
      return { ...state, presentation: { ...p, isOnline: action.value } };
    case 'VIDEO_TOGGLE':
      return { ...state, presentation: { ...p, videoPlaying: !p.videoPlaying } };
    case 'SET_OVERLAY_ON':
      return { ...state, presentation: { ...p, overlayOn: action.value } };
    case 'VIDEO_RESTART':
      return { ...state, presentation: { ...p, videoPlaying: true, videoNonce: p.videoNonce + 1 } };

    case 'ADD_SONG':
      return { ...state, songs: [...state.songs, action.song] };
    case 'UPDATE_SONG':
      return {
        ...state,
        songs: state.songs.map((s) => (s.id === action.id ? { ...s, ...action.updates } : s)),
      };
    case 'DELETE_SONG':
      return { ...state, songs: state.songs.filter((s) => s.id !== action.id) };

    case 'ADD_PLAYLIST': {
      const next = { ...state, playlists: [...state.playlists, action.playlist] };
      return action.select
        ? {
            ...next,
            presentation: {
              ...p,
              currentPlaylistId: action.playlist.id,
              currentItemIndex: 0,
              cursorSlideIndex: 0,
            },
          }
        : next;
    }
    case 'UPDATE_PLAYLIST':
      return {
        ...state,
        playlists: state.playlists.map((x) =>
          x.id === action.id ? { ...x, ...action.updates, updatedAt: new Date().toISOString() } : x
        ),
      };
    case 'DELETE_PLAYLIST': {
      const playlists = state.playlists.filter((x) => x.id !== action.id);
      if (p.currentPlaylistId !== action.id) return { ...state, playlists };
      const nextPl = playlists.find((x) => !x.isTemplate) ?? playlists[0] ?? null;
      return {
        ...state,
        playlists,
        presentation: { ...p, currentPlaylistId: nextPl?.id ?? null, currentItemIndex: 0, cursorSlideIndex: 0 },
      };
    }

    case 'ADD_ITEM': {
      if (!pl) return state;
      const at = action.atIndex ?? pl.items.length;
      const items = [...pl.items.slice(0, at), action.item, ...pl.items.slice(at)];
      return {
        ...replacePlaylist(state, touch(pl, items)),
        presentation: { ...p, currentItemIndex: at, cursorSlideIndex: 0 },
      };
    }
    case 'REMOVE_ITEM': {
      if (!pl || action.index < 0 || action.index >= pl.items.length) return state;
      const items = pl.items.filter((_, i) => i !== action.index);
      const idx = Math.max(0, Math.min(p.currentItemIndex > action.index ? p.currentItemIndex - 1 : p.currentItemIndex, items.length - 1));
      return {
        ...replacePlaylist(state, touch(pl, items)),
        presentation: { ...p, currentItemIndex: idx, cursorSlideIndex: 0 },
      };
    }
    case 'MOVE_ITEM': {
      if (!pl) return state;
      const from = action.index;
      const to = from + action.delta;
      if (from < 0 || to < 0 || from >= pl.items.length || to >= pl.items.length) return state;
      const items = [...pl.items];
      const [moved] = items.splice(from, 1);
      items.splice(to, 0, moved);
      let idx = p.currentItemIndex;
      if (idx === from) idx = to;
      else if (from < idx && to >= idx) idx -= 1;
      else if (from > idx && to <= idx) idx += 1;
      return {
        ...replacePlaylist(state, touch(pl, items)),
        presentation: { ...p, currentItemIndex: idx },
      };
    }
    case 'UPDATE_ITEM': {
      if (!pl) return state;
      return replacePlaylist(
        state,
        touch(pl, pl.items.map((it) => (it.id === action.id ? { ...it, ...action.updates } : it)))
      );
    }

    case 'SET_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.updates } };
    case 'ADD_THEME':
      return { ...state, themes: [...state.themes, action.theme] };
    case 'UPDATE_THEME':
      return {
        ...state,
        themes: state.themes.map((t) => (t.id === action.id ? { ...t, ...action.updates } : t)),
      };
    case 'DELETE_THEME': {
      const target = state.themes.find((t) => t.id === action.id);
      if (!target || target.isDefault || state.themes.length <= 1) return state;
      const themes = state.themes.filter((t) => t.id !== action.id);
      const fallback = themes.find((t) => t.isDefault) ?? themes[0];
      return {
        ...state,
        themes,
        settings:
          state.settings.defaultThemeId === action.id
            ? { ...state.settings, defaultThemeId: fallback.id }
            : state.settings,
      };
    }
    case 'SET_OFFLINE_REPORT':
      return { ...state, offlineReport: action.report };
    case 'SET_SAVE_ERROR':
      return { ...state, saveError: action.error };
    case 'IMPORT_DATA': {
      const { data } = action;
      const themes = data.themes.length ? data.themes.map((t) => ({ ...defaultTheme, ...t })) : state.themes;
      const first = data.playlists.find((x) => !x.isTemplate) ?? data.playlists[0] ?? null;
      return {
        ...state,
        playlists: data.playlists,
        songs: data.songs,
        themes,
        settings: { ...defaultSettings, ...data.settings },
        presentation: { ...freshPresentation(first?.id ?? null), isOnline: state.presentation.isOnline },
      };
    }
    default:
      return state;
  }
}

// ---------- Context ----------

interface PresentationContextValue {
  state: AppState;
  dispatch: Dispatch<Action>;
  currentPlaylist: Playlist | null;
  /** Item selected in the playlist (operator view) */
  currentItem: PlaylistItem | null;
  /** Item on the output screens right now */
  liveItem: PlaylistItem | null;
  snapshot: LiveSnapshot;
  loadPlaylist: (id: string) => void;
  goToItem: (index: number) => void;
  nextItem: () => void;
  prevItem: () => void;
  presentCursor: () => void;
  presentAt: (index: number) => void;
  presentItem: (index: number) => void;
  registerSpatialCards: (getter: (() => Element[]) | null) => void;
  moveCursorSpatial: (dir: SpatialDir) => void;
  setBlack: (v: boolean) => void;
  setClear: (v: boolean) => void;
  getCurrentSong: () => Song | null;
  getCurrentTheme: () => Theme;
  updateTheme: (id: string, updates: Partial<Theme>) => void;
  addItem: (item: Omit<PlaylistItem, 'order' | 'id'> & { id?: string }) => void;
  runOfflineCheck: () => Promise<OfflineReport>;
}

const PresentationContext = createContext<PresentationContextValue | null>(null);

export function newId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function PresentationProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadInitialState);
  const spatialCardsGetter = useRef<(() => Element[]) | null>(null);
  const cursorRef = useRef(state.presentation.cursorSlideIndex);
  cursorRef.current = state.presentation.cursorSlideIndex;

  const currentPlaylist = useMemo(
    () => state.playlists.find((x) => x.id === state.presentation.currentPlaylistId) ?? null,
    [state.playlists, state.presentation.currentPlaylistId]
  );
  const currentItem = currentPlaylist?.items[state.presentation.currentItemIndex] ?? null;

  const liveItem = useMemo(() => {
    const id = state.presentation.liveItemId;
    if (!id) return null;
    for (const pl of currentPlaylist ? [currentPlaylist, ...state.playlists] : state.playlists) {
      const it = pl.items.find((i) => i.id === id);
      if (it) return it;
    }
    return null;
  }, [state.presentation.liveItemId, state.playlists, currentPlaylist]);

  const liveNext = useMemo(() => {
    if (!liveItem || !currentPlaylist) return null;
    const i = currentPlaylist.items.findIndex((x) => x.id === liveItem.id);
    return i >= 0 ? (currentPlaylist.items[i + 1] ?? null) : null;
  }, [liveItem, currentPlaylist]);

  // ----- Persist (debounced). Loaded synchronously above, so we never overwrite saved data. -----
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            playlists: state.playlists,
            songs: state.songs,
            themes: state.themes,
            settings: state.settings,
            currentPlaylistId: state.presentation.currentPlaylistId,
            currentItemIndex: state.presentation.currentItemIndex,
          })
        );
        if (state.saveError) dispatch({ type: 'SET_SAVE_ERROR', error: null });
      } catch (e) {
        dispatch({
          type: 'SET_SAVE_ERROR',
          error: e instanceof Error ? e.message : 'Could not save to this browser',
        });
      }
    }, 400);
    return () => clearTimeout(t);
  }, [
    state.playlists,
    state.songs,
    state.themes,
    state.settings,
    state.presentation.currentPlaylistId,
    state.presentation.currentItemIndex,
    state.saveError,
  ]);

  // ----- Online / offline -----
  useEffect(() => {
    const on = () => dispatch({ type: 'SET_ONLINE', value: true });
    const off = () => dispatch({ type: 'SET_ONLINE', value: false });
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // ----- Live snapshot → output windows -----
  const snapshot = useMemo(
    () =>
      buildSnapshot({
        seq: Date.now(),
        liveItem,
        nextListItem: liveNext,
        songs: state.songs,
        themes: state.themes,
        settings: state.settings,
        presentation: state.presentation,
      }),
    [liveItem, liveNext, state.songs, state.themes, state.settings, state.presentation]
  );
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const settingsRef = useRef(state.settings);
  settingsRef.current = state.settings;
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    const ch = new BroadcastChannel(LIVE_CHANNEL);
    channelRef.current = ch;
    ch.onmessage = (ev) => {
      // A freshly opened output asks for the current state
      if (ev.data?.type === 'HELLO') ch.postMessage({ type: 'SNAPSHOT', snapshot: snapshotRef.current });
      if (ev.data?.type === 'KEY' && typeof ev.data.code === 'string') keyRef.current(ev.data.code, {});
      if (ev.data?.type === 'SCREEN') {
        const { role, w, h } = ev.data as { role: 'main' | 'stage'; w: number; h: number };
        const key = role === 'stage' ? 'lastStageScreen' : 'lastMainScreen';
        const cur = settingsRef.current[key];
        if (w > 0 && h > 0 && (cur?.w !== w || cur?.h !== h)) {
          dispatch({ type: 'SET_SETTINGS', updates: { [key]: { w, h } } });
        }
      }
    };
    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, []);

  useEffect(() => {
    channelRef.current?.postMessage({ type: 'SNAPSHOT', snapshot });
    try {
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
    } catch {
      /* non-critical */
    }
  }, [snapshot]);

  // ----- Cues when a different item goes live -----
  const firstSerial = useRef(state.presentation.liveSerial);
  useEffect(() => {
    if (state.presentation.liveSerial === firstSerial.current) return;
    fireCues(liveItem, state.settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once per serial
  }, [state.presentation.liveSerial]);

  // ----- Keep the chosen playlist ready for an outage -----
  const runOfflineCheck = async () => {
    const report = await prepareOffline(currentPlaylist, state.songs);
    dispatch({ type: 'SET_OFFLINE_REPORT', report });
    return report;
  };
  const offlineCheckRef = useRef(runOfflineCheck);
  offlineCheckRef.current = runOfflineCheck;
  useEffect(() => {
    const t = setTimeout(() => void offlineCheckRef.current(), 1200);
    return () => clearTimeout(t);
  }, [currentPlaylist?.id, currentPlaylist?.items.length, state.presentation.isOnline]);

  const moveCursorSpatial = (dir: SpatialDir) => {
    const cards = spatialCardsGetter.current?.() ?? [];
    if (cards.length === 0) {
      dispatch({ type: 'STEP_CURSOR', delta: dir === 'right' || dir === 'down' ? 1 : -1 });
      return;
    }
    dispatch({ type: 'MOVE_CURSOR', index: spatialNeighbour(cards, cursorRef.current, dir) });
  };

  /**
   * One keyboard model for the operator window AND keys forwarded from the output windows:
   *  ←↑→↓ move the highlight · Space/Enter put it on screen (again = next slide)
   *  PageUp/PageDown choose previous/next playlist item · Alt+↑/↓ reorder the item
   *  B black · C clear · Esc restore · P play/pause video · R restart video · O overlay picture
   */
  const handleControlKey = (code: string, mods: { alt?: boolean }): boolean => {
    if (document.querySelector('[data-modal="true"]')) return false;
    const idx = state.presentation.currentItemIndex;
    switch (code) {
      case 'Space':
      case 'Enter':
        dispatch({ type: 'PRESENT_CURSOR' });
        return true;
      case 'ArrowRight':
        moveCursorSpatial('right');
        return true;
      case 'ArrowLeft':
        moveCursorSpatial('left');
        return true;
      case 'ArrowDown':
        if (mods.alt) dispatch({ type: 'MOVE_ITEM', index: idx, delta: 1 });
        else moveCursorSpatial('down');
        return true;
      case 'ArrowUp':
        if (mods.alt) dispatch({ type: 'MOVE_ITEM', index: idx, delta: -1 });
        else moveCursorSpatial('up');
        return true;
      case 'PageDown':
        dispatch({ type: 'GO_TO_ITEM', index: idx + 1 });
        return true;
      case 'PageUp':
        dispatch({ type: 'GO_TO_ITEM', index: idx - 1 });
        return true;
      case 'KeyB':
        dispatch({ type: 'SET_BLACK', value: !state.presentation.isBlack });
        return true;
      case 'KeyC':
        dispatch({ type: 'SET_CLEAR', value: !state.presentation.isClear });
        return true;
      case 'Escape':
        dispatch({ type: 'SET_BLACK', value: false });
        dispatch({ type: 'SET_CLEAR', value: false });
        return true;
      case 'KeyP':
        dispatch({ type: 'VIDEO_TOGGLE' });
        return true;
      case 'KeyR':
        dispatch({ type: 'VIDEO_RESTART' });
        return true;
      case 'KeyO':
        if (state.settings.overlay?.mediaId) dispatch({ type: 'SET_OVERLAY_ON', value: !state.presentation.overlayOn });
        return true;
      default:
        return false;
    }
  };
  const keyRef = useRef(handleControlKey);
  keyRef.current = handleControlKey;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
      )
        return;
      if (e.ctrlKey || e.metaKey) return;
      if (keyRef.current(e.code, { alt: e.altKey })) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const value: PresentationContextValue = {
    state,
    dispatch,
    currentPlaylist,
    currentItem,
    liveItem,
    snapshot,
    loadPlaylist: (id) => dispatch({ type: 'LOAD_PLAYLIST', playlistId: id }),
    goToItem: (index) => dispatch({ type: 'GO_TO_ITEM', index }),
    nextItem: () => dispatch({ type: 'GO_TO_ITEM', index: state.presentation.currentItemIndex + 1 }),
    prevItem: () => dispatch({ type: 'GO_TO_ITEM', index: state.presentation.currentItemIndex - 1 }),
    presentCursor: () => dispatch({ type: 'PRESENT_CURSOR' }),
    presentAt: (index) => dispatch({ type: 'PRESENT_AT', index }),
    presentItem: (index) => dispatch({ type: 'PRESENT_ITEM', index }),
    registerSpatialCards: (getter) => {
      spatialCardsGetter.current = getter;
    },
    moveCursorSpatial,
    setBlack: (v) => dispatch({ type: 'SET_BLACK', value: v }),
    setClear: (v) => dispatch({ type: 'SET_CLEAR', value: v }),
    getCurrentSong: () => {
      if (!currentItem || currentItem.type !== 'song' || !currentItem.songId) return null;
      return state.songs.find((s) => s.id === currentItem.songId) ?? null;
    },
    getCurrentTheme: () => resolveTheme(state.themes, state.settings, currentItem),
    updateTheme: (id, updates) => dispatch({ type: 'UPDATE_THEME', id, updates }),
    addItem: (item) =>
      dispatch({
        type: 'ADD_ITEM',
        item: { ...item, id: item.id ?? newId('item'), order: 0 } as PlaylistItem,
      }),
    runOfflineCheck,
  };

  return <PresentationContext.Provider value={value}>{children}</PresentationContext.Provider>;
}

export function usePresentation() {
  const ctx = useContext(PresentationContext);
  if (!ctx) throw new Error('usePresentation must be used within PresentationProvider');
  return ctx;
}
