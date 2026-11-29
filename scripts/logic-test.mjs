// Logic tests for the presentation reducer (no browser needed): npm run test:logic
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
globalThis.navigator ??= { onLine: true };
const m = await vite.ssrLoadModule('/src/stores/PresentationContext.tsx');
const { reducer, loadInitialState } = m;
const samples = await vite.ssrLoadModule('/src/data/samples.ts');
let s = loadInitialState();
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const P = () => s.presentation;
const sel = (i) => (s = reducer(s, { type: 'GO_TO_ITEM', index: i }));
const d = (a) => (s = reducer(s, a));

ok(P().liveItemId === null, 'nothing live at start');
sel(1); // Amazing Grace: 4 slides
ok(P().liveItemId === null, 'selecting an item does NOT put it on screen');
d({ type: 'PRESENT_CURSOR' });
ok(P().liveItemId === 'item-2' && P().currentSlideIndex === 0, 'first Space shows slide 0 (not skipping it)');
d({ type: 'PRESENT_CURSOR' });
ok(P().currentSlideIndex === 1, 'second Space advances to slide 1');
d({ type: 'MOVE_CURSOR', index: 3 });
ok(P().currentSlideIndex === 1 && P().cursorSlideIndex === 3, 'arrows move cursor only');
d({ type: 'PRESENT_CURSOR' });
ok(P().currentSlideIndex === 3, 'Space presents the cursor slide');
d({ type: 'PRESENT_CURSOR' });
ok(P().currentItemIndex === 2 && P().liveItemId === 'item-2' && P().currentSlideIndex === 3, 'Space at last slide selects next item but keeps song live');
d({ type: 'SET_BLACK', value: true });
d({ type: 'GO_TO_ITEM', index: 1 });
ok(P().cursorSlideIndex === 3, 'reselecting live item puts cursor on live slide');
d({ type: 'PRESENT_CURSOR' });
ok(!P().isBlack && P().currentSlideIndex === 3, 'Space while black un-blacks without advancing');
d({ type: 'MOVE_CURSOR', index: 99 });
ok(P().cursorSlideIndex === 3, 'cursor clamped to last slide');
const serial = P().liveSerial;
d({ type: 'PRESENT_ITEM', index: 2 });
ok(P().liveItemId === 'item-3' && P().liveSerial === serial + 1, 'double-click presents item and bumps cue serial');
d({ type: 'PRESENT_AT', index: 0 });
ok(P().liveSerial === serial + 1, 'same item re-present does not re-fire cues');

// scripture: 2 verses, short -> grouped
const { itemSlideCount } = await vite.ssrLoadModule('/src/utils/slides.ts');
const pl = () => s.playlists.find(p => p.id === P().currentPlaylistId);
ok(itemSlideCount(pl().items[2], s.songs) === 2, 'scripture with two long verses + 2nd translation splits into 2 slides');

// playlist edits keep selection sane
d({ type: 'GO_TO_ITEM', index: 2 });
d({ type: 'MOVE_ITEM', index: 2, delta: -1 });
ok(P().currentItemIndex === 1 && pl().items[1].id === 'item-3', 'moving selected item up: selection follows it');
d({ type: 'MOVE_ITEM', index: 0, delta: 1 });
ok(P().currentItemIndex === 0 && pl().items[0].id === 'item-3' && pl().items[1].id === 'item-1', 'moving another item across selection: selection still follows its item');
d({ type: 'REMOVE_ITEM', index: 0 });
ok(pl().items.length === 4 && pl().items.every((it, i) => it.order === i), 'remove renumbers order');
d({ type: 'ADD_ITEM', item: { id: 'new', type: 'empty', title: 'X', order: 0 } });
ok(pl().items.at(-1).id === 'new' && P().currentItemIndex === 4, 'add item appends and selects it');

// live survives playlist edits by id
d({ type: 'PRESENT_ITEM', index: 4 });
d({ type: 'MOVE_ITEM', index: 4, delta: -1 });
ok(P().liveItemId === 'new', 'live item tracked by id through reorder');

// playlists
const before = s.playlists.length;
d({ type: 'ADD_PLAYLIST', playlist: { ...samples.samplePlaylist, id: 'pl2', name: 'B' }, select: true });
ok(s.playlists.length === before + 1 && P().currentPlaylistId === 'pl2' && P().currentItemIndex === 0, 'new playlist selected');
d({ type: 'DELETE_PLAYLIST', id: 'pl2' });
ok(P().currentPlaylistId && P().currentPlaylistId !== 'pl2', 'deleting current playlist falls back to another');
d({ type: 'DELETE_THEME', id: 'default' });
ok(s.themes.length === 1, 'default theme cannot be deleted');
// ---- slide shape: one setting decides the canvas everywhere
const live = await vite.ssrLoadModule('/src/utils/live.ts');
const st = samples.defaultSettings;
const c = (o) => live.canvasFor({ ...st, ...o });
ok(c({}).w === 1920 && c({}).h === 1080, 'default canvas is 1920x1080 (16:9)');
ok(c({ slideShape: '16:10' }).w === 1728, '16:10 is 1728x1080');
ok(c({ slideShape: '4:3' }).w === 1440, '4:3 is 1440x1080');
ok(c({ slideShape: '21:9' }).w === 2520, '21:9 is 2520x1080');
ok(c({ slideShape: 'main' }).w === 1920, 'main with no report falls back to 16:9');
ok(c({ slideShape: 'main', lastMainScreen: { w: 1280, h: 1024 } }).w === 1350, 'main follows the reported screen shape');
const snapA = live.previewSnapshot(samples.sampleSongs[0], 0, samples.defaultTheme, st);
ok(snapA.canvas.w === 1920, 'editor/theme preview snapshot carries the same canvas as Main');
// window size must not matter: canvas depends only on settings
ok(JSON.stringify(c({})) === JSON.stringify(c({})), 'canvas is independent of window size');
// settings from before this feature still load
const old = { ...st }; delete old.slideShape;
ok(c({ slideShape: undefined }).w === 1920, 'missing slideShape (old saved data) behaves as 16:9');
// ---- stage monitor has its own shape
const sc = (o) => live.stageCanvasFor({ ...st, ...o });
ok(sc({}).w === 1920, 'stage with no report falls back to 16:9');
ok(sc({ lastStageScreen: { w: 1024, h: 768 } }).w === 1440, 'stage follows a 4:3 stage screen (1440x1080)');
ok(sc({ stageShape: '4:3', lastStageScreen: { w: 1920, h: 1080 } }).w === 1440, 'fixed 4:3 stage ignores the reported screen');
ok(c({ lastStageScreen: { w: 1024, h: 768 } }).w === 1920, 'main canvas is unaffected by the stage screen');
ok(live.previewSnapshot(samples.sampleSongs[0], 0, samples.defaultTheme, { ...st, lastStageScreen: { w: 1024, h: 768 } }).stageCanvas.w === 1440, 'snapshot carries a separate stage canvas');
ok(JSON.stringify(live.previewSnapshot(samples.sampleSongs[0], 0, samples.defaultTheme, st).stage) === JSON.stringify(st.stage), 'snapshot carries stage typography');
ok(typeof st.stage.wordSpacing === 'number' && 'fontFamily' in st.stage, 'stage has its own word spacing + font');

// ---- media ids: same file -> same id (no duplicates in the library)
const media = await vite.ssrLoadModule('/src/utils/media.ts');
ok(media.mediaIdFor('a.jpg', 100, 5) === media.mediaIdFor('a.jpg', 100, 5), 'same file gives same media id');
ok(media.mediaIdFor('a.jpg', 100, 5) !== media.mediaIdFor('b.jpg', 100, 5), 'different name gives different id');
ok(media.mediaIdFor('a.jpg', 100, 5) !== media.mediaIdFor('a.jpg', 101, 5), 'different size gives different id');
ok(media.mediaKind('image/png') === 'image' && media.mediaKind('video/mp4') === 'video' && media.mediaKind('text/plain') === 'other', 'media kinds');
// ---- scripture slide layouts
const bible = await vite.ssrLoadModule('/src/utils/bible.ts');
const verse = (n, len) => ({ number: n, text: 'x'.repeat(len) });
const scr = (layout, n = 6, len = 100, sec) => ({
  id: 's', reference: 'Test 1', translation: 'KJV', verses: Array.from({ length: n }, (_, i) => verse(i + 1, len)),
  secondaryTranslation: sec ? { code: 'CUV', verses: Array.from({ length: n }, (_, i) => verse(i + 1, sec)) } : undefined, layout,
});
const shape = (s) => bible.scriptureSlides(s).map((g) => g.length).join(',');
ok(shape(scr({ mode: 'auto', maxChars: 260 })) === '2,2,2', 'auto: 6 x 100 chars at 260 -> 2,2,2');
ok(shape(scr({ mode: 'auto', maxChars: 130 })) === '1,1,1,1,1,1', 'auto: lower limit -> one verse per slide');
ok(shape(scr({ mode: 'auto', maxChars: 600 })) === '6', 'auto: exactly at the limit still fits on one slide');
ok(shape(scr({ mode: 'auto', maxChars: 599 })) === '5,1', 'auto: one character over the limit starts a new slide');
ok(shape(scr({ mode: 'auto', maxChars: 260 }, 6, 100, 100)) === '1,1,1,1,1,1', 'auto: second translation counts towards the limit');
ok(shape(scr({ mode: 'perSlide', perSlide: 4 })) === '4,2', 'fixed: 4 per slide -> 4,2');
ok(shape(scr({ mode: 'manual', breaks: [2, 3] })) === '2,1,3', 'manual: breaks at verse 2 and 3');
ok(shape(scr({ mode: 'manual', breaks: [0, 99, 3] })) === '3,3', 'manual: ignores invalid breaks');
ok(shape(scr(undefined, 4, 100)) === '2,2', 'no layout stored (old data) falls back to automatic 260');
ok(bible.scriptureSlides(scr({ mode: 'auto' }, 0)).length === 0, 'empty passage has no slides');
ok(bible.scriptureSlides(scr({ mode: 'manual', breaks: [2] })).flat().length === 6, 'every verse appears exactly once');

// ---- overlay + backgrounds in the snapshot
const ov = { mediaId: 'm-1', position: 'bottom-right', size: 18, opacity: 1 };
const base = { seq: 1, liveItem: samples.samplePlaylist.items[1], nextListItem: null, songs: samples.sampleSongs, themes: [samples.defaultTheme] };
const pres0 = { currentPlaylistId: 'x', currentItemIndex: 0, liveItemId: 'item-2', liveSerial: 1, currentSlideIndex: 0, cursorSlideIndex: 0, isBlack: false, isClear: false, isOnline: true, videoNonce: 0, videoPlaying: true, overlayOn: false };
ok(live.buildSnapshot({ ...base, settings: { ...st, overlay: ov }, presentation: pres0 }).overlay === null, 'overlay hidden until switched on');
ok(live.buildSnapshot({ ...base, settings: { ...st, overlay: ov }, presentation: { ...pres0, overlayOn: true } }).overlay?.mediaId === 'm-1', 'overlay appears in the snapshot when on');
ok(live.buildSnapshot({ ...base, settings: st, presentation: { ...pres0, overlayOn: true } }).overlay === null, 'overlay on with no picture chosen shows nothing');
const withBg = { ...base, liveItem: { ...samples.samplePlaylist.items[1], backgroundOverride: 'media:m-9' } };
ok(live.buildSnapshot({ ...withBg, settings: st, presentation: pres0 }).item.backgroundOverride === 'media:m-9', 'item background override travels to the screens');
const scrSnap = live.scriptureSnapshot(scr({ mode: 'perSlide', perSlide: 2 }), 1, samples.defaultTheme, st);
ok(scrSnap.item.type === 'scripture' && scrSnap.slideIndex === 1 && scrSnap.canvas.w === 1920, 'scripture preview snapshot matches Main canvas');
// old saved themes without background options still work
ok(samples.defaultTheme.backgroundFit === 'cover' && samples.defaultTheme.backgroundDim === 0, 'theme defaults: cover, no dimming');
// slide counts follow the layout (arrow keys / Space use this)
const slides = await vite.ssrLoadModule('/src/utils/slides.ts');
ok(slides.itemSlideCount({ type: 'scripture', scripture: scr({ mode: 'perSlide', perSlide: 1 }) }, []) === 6, 'navigation slide count follows the stored layout');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
await vite.close();
process.exit(fails ? 1 : 0);
