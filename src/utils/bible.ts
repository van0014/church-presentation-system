/**
 * Scripture lookup.
 *
 * Text comes from published Bible translations served by bible-api.com
 * (public-domain texts only: KJV, WEB, BBE, OEB, CUV, ...). Nothing is generated.
 * Every successful lookup is cached in IndexedDB so it still works offline, and
 * the verses are copied into the playlist item itself so a service never depends
 * on the network once it has been prepared.
 *
 * NIV / ESV / NLT are licensed and have no free open API — they can be added later
 * with a licensed provider (e.g. api.esv.org) behind the same `fetchPassage` shape.
 */
import type { Scripture } from '../types';
import { idbGet, idbPut } from './idb';

export interface BibleTranslation {
  code: string;
  apiId: string;
  name: string;
  lang: 'en' | 'zh';
}

export const BIBLE_TRANSLATIONS: BibleTranslation[] = [
  { code: 'KJV', apiId: 'kjv', name: 'King James Version', lang: 'en' },
  { code: 'WEB', apiId: 'web', name: 'World English Bible', lang: 'en' },
  { code: 'BBE', apiId: 'bbe', name: 'Bible in Basic English', lang: 'en' },
  { code: 'OEB', apiId: 'oeb-us', name: 'Open English Bible (US)', lang: 'en' },
  { code: 'CUV', apiId: 'cuv', name: '和合本 Chinese Union Version', lang: 'zh' },
];

// ---------- Books ----------

const BOOKS: { en: string; zh: string }[] = [
  { en: 'Genesis', zh: '创世记' }, { en: 'Exodus', zh: '出埃及记' },
  { en: 'Leviticus', zh: '利未记' }, { en: 'Numbers', zh: '民数记' },
  { en: 'Deuteronomy', zh: '申命记' }, { en: 'Joshua', zh: '约书亚记' },
  { en: 'Judges', zh: '士师记' }, { en: 'Ruth', zh: '路得记' },
  { en: '1 Samuel', zh: '撒母耳记上' }, { en: '2 Samuel', zh: '撒母耳记下' },
  { en: '1 Kings', zh: '列王纪上' }, { en: '2 Kings', zh: '列王纪下' },
  { en: '1 Chronicles', zh: '历代志上' }, { en: '2 Chronicles', zh: '历代志下' },
  { en: 'Ezra', zh: '以斯拉记' }, { en: 'Nehemiah', zh: '尼希米记' },
  { en: 'Esther', zh: '以斯帖记' }, { en: 'Job', zh: '约伯记' },
  { en: 'Psalms', zh: '诗篇' }, { en: 'Proverbs', zh: '箴言' },
  { en: 'Ecclesiastes', zh: '传道书' }, { en: 'Song of Solomon', zh: '雅歌' },
  { en: 'Isaiah', zh: '以赛亚书' }, { en: 'Jeremiah', zh: '耶利米书' },
  { en: 'Lamentations', zh: '耶利米哀歌' }, { en: 'Ezekiel', zh: '以西结书' },
  { en: 'Daniel', zh: '但以理书' }, { en: 'Hosea', zh: '何西阿书' },
  { en: 'Joel', zh: '约珥书' }, { en: 'Amos', zh: '阿摩司书' },
  { en: 'Obadiah', zh: '俄巴底亚书' }, { en: 'Jonah', zh: '约拿书' },
  { en: 'Micah', zh: '弥迦书' }, { en: 'Nahum', zh: '那鸿书' },
  { en: 'Habakkuk', zh: '哈巴谷书' }, { en: 'Zephaniah', zh: '西番雅书' },
  { en: 'Haggai', zh: '哈该书' }, { en: 'Zechariah', zh: '撒迦利亚书' },
  { en: 'Malachi', zh: '玛拉基书' }, { en: 'Matthew', zh: '马太福音' },
  { en: 'Mark', zh: '马可福音' }, { en: 'Luke', zh: '路加福音' },
  { en: 'John', zh: '约翰福音' }, { en: 'Acts', zh: '使徒行传' },
  { en: 'Romans', zh: '罗马书' }, { en: '1 Corinthians', zh: '哥林多前书' },
  { en: '2 Corinthians', zh: '哥林多后书' }, { en: 'Galatians', zh: '加拉太书' },
  { en: 'Ephesians', zh: '以弗所书' }, { en: 'Philippians', zh: '腓立比书' },
  { en: 'Colossians', zh: '歌罗西书' }, { en: '1 Thessalonians', zh: '帖撒罗尼迦前书' },
  { en: '2 Thessalonians', zh: '帖撒罗尼迦后书' }, { en: '1 Timothy', zh: '提摩太前书' },
  { en: '2 Timothy', zh: '提摩太后书' }, { en: 'Titus', zh: '提多书' },
  { en: 'Philemon', zh: '腓利门书' }, { en: 'Hebrews', zh: '希伯来书' },
  { en: 'James', zh: '雅各书' }, { en: '1 Peter', zh: '彼得前书' },
  { en: '2 Peter', zh: '彼得后书' }, { en: '1 John', zh: '约翰一书' },
  { en: '2 John', zh: '约翰二书' }, { en: '3 John', zh: '约翰三书' },
  { en: 'Jude', zh: '犹大书' }, { en: 'Revelation', zh: '启示录' },
];

/** Common abbreviations that plain prefix matching can't resolve. */
const EXTRA_ALIASES: Record<string, string> = {
  gn: 'Genesis', ex: 'Exodus', lv: 'Leviticus', nm: 'Numbers', dt: 'Deuteronomy',
  jos: 'Joshua', jdg: 'Judges', '1sam': '1 Samuel', '2sam': '2 Samuel',
  '1ki': '1 Kings', '2ki': '2 Kings', '1chr': '1 Chronicles', '2chr': '2 Chronicles',
  neh: 'Nehemiah', est: 'Esther', ps: 'Psalms', psalm: 'Psalms', pslm: 'Psalms',
  pr: 'Proverbs', prov: 'Proverbs', ecc: 'Ecclesiastes', eccl: 'Ecclesiastes',
  song: 'Song of Solomon', sos: 'Song of Solomon', songofsongs: 'Song of Solomon',
  isa: 'Isaiah', jer: 'Jeremiah', lam: 'Lamentations', ezek: 'Ezekiel', dan: 'Daniel',
  hos: 'Hosea', ob: 'Obadiah', mic: 'Micah', nah: 'Nahum', hab: 'Habakkuk',
  zep: 'Zephaniah', zeph: 'Zephaniah', hag: 'Haggai', zec: 'Zechariah', zech: 'Zechariah',
  mal: 'Malachi', mt: 'Matthew', matt: 'Matthew', mk: 'Mark', lk: 'Luke', jn: 'John',
  rom: 'Romans', '1cor': '1 Corinthians', '2cor': '2 Corinthians', gal: 'Galatians',
  eph: 'Ephesians', phil: 'Philippians', php: 'Philippians', col: 'Colossians',
  '1th': '1 Thessalonians', '2th': '2 Thessalonians', '1thess': '1 Thessalonians',
  '2thess': '2 Thessalonians', '1tim': '1 Timothy', '2tim': '2 Timothy', tit: 'Titus',
  phm: 'Philemon', philem: 'Philemon', heb: 'Hebrews', jas: 'James', jm: 'James',
  '1pet': '1 Peter', '2pet': '2 Peter', '1pt': '1 Peter', '2pt': '2 Peter',
  '1jn': '1 John', '2jn': '2 John', '3jn': '3 John', rev: 'Revelation', rv: 'Revelation',
  revelations: 'Revelation',
};

const norm = (s: string) => s.toLowerCase().replace(/[.\s]/g, '');

export function resolveBook(input: string): { book?: string; candidates: string[] } {
  const raw = input.trim();
  if (!raw) return { candidates: [] };
  const zh = BOOKS.find((b) => b.zh === raw);
  if (zh) return { book: zh.en, candidates: [zh.en] };

  const n = norm(raw);
  if (EXTRA_ALIASES[n]) return { book: EXTRA_ALIASES[n], candidates: [EXTRA_ALIASES[n]] };
  const exact = BOOKS.find((b) => norm(b.en) === n);
  if (exact) return { book: exact.en, candidates: [exact.en] };
  if (n.length < 2) return { candidates: [] };
  const matches = BOOKS.filter((b) => norm(b.en).startsWith(n)).map((b) => b.en);
  if (matches.length === 1) return { book: matches[0], candidates: matches };
  return { candidates: matches };
}

// ---------- Reference parsing ----------

export interface ParsedRef {
  book: string;
  chapter: number;
  /** e.g. "16-18" or "16,18" — empty means whole chapter */
  verses: string;
  /** Canonical display text, e.g. "John 3:16-18" */
  display: string;
}

export function parseReference(input: string): { ref?: ParsedRef; error?: string } {
  const text = input.trim().replace(/[–—]/g, '-').replace(/：/g, ':').replace(/，/g, ',');
  if (!text) return { error: 'Type a reference such as John 3:16-18' };

  // book (may start with 1/2/3 or be Chinese) then chapter[:verses]
  const m = text.match(/^((?:[123]\s*)?[A-Za-z][A-Za-z.\s]*?|[\u4e00-\u9fff]+)\s*(\d+)(?:\s*:\s*([\d\s,-]+))?\s*$/);
  if (!m) return { error: `Couldn't read “${input}”. Try “John 3:16-18” or “Psalm 23”.` };
  const { book, candidates } = resolveBook(m[1]);
  if (!book) {
    return {
      error: candidates.length
        ? `“${m[1].trim()}” could be ${candidates.slice(0, 4).join(', ')} — type a little more.`
        : `Unknown book “${m[1].trim()}”.`,
    };
  }
  const chapter = parseInt(m[2], 10);
  const verses = (m[3] ?? '').replace(/\s+/g, '');
  if (verses && !/^\d+(-\d+)?(,\d+(-\d+)?)*$/.test(verses)) {
    return { error: 'Verses look wrong — use 16, 16-18 or 16,18.' };
  }
  return {
    ref: { book, chapter, verses, display: `${book} ${chapter}${verses ? ':' + verses : ''}` },
  };
}

// ---------- Fetching (with offline cache) ----------

export interface Passage {
  reference: string;
  verses: { number: number; text: string }[];
  fromCache: boolean;
}

export async function fetchPassage(ref: ParsedRef, translationCode: string): Promise<Passage> {
  const tr = BIBLE_TRANSLATIONS.find((t) => t.code === translationCode);
  if (!tr) throw new Error(`Unknown translation ${translationCode}`);
  const key = `${tr.apiId}|${ref.display}`;

  try {
    const url = `https://bible-api.com/${encodeURIComponent(ref.display)}?translation=${tr.apiId}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Lookup failed (${res.status})`);
    const data = await res.json();
    const verses = (data.verses as { verse: number; text: string }[]).map((v) => ({
      number: v.verse,
      text: v.text.replace(/\s+/g, ' ').trim(),
    }));
    if (verses.length === 0) throw new Error('No verses found');
    const passage: Passage = { reference: ref.display, verses, fromCache: false };
    idbPut('bible', key, passage).catch(() => {});
    return passage;
  } catch (err) {
    const cached = await idbGet<Passage>('bible', key).catch(() => undefined);
    if (cached) return { ...cached, fromCache: true };
    const offline = !navigator.onLine;
    throw new Error(
      offline
        ? 'Offline — only passages looked up before can be shown.'
        : err instanceof Error
          ? err.message
          : 'Lookup failed'
    );
  }
}

/** Build a Scripture, aligning the secondary translation by verse number. */
export function buildScripture(
  ref: ParsedRef,
  primaryCode: string,
  primary: { number: number; text: string }[],
  secondaryCode?: string,
  secondary?: { number: number; text: string }[]
): Scripture {
  const s: Scripture = {
    id: `scr-${Date.now().toString(36)}`,
    reference: ref.display,
    translation: primaryCode,
    verses: primary,
  };
  if (secondaryCode && secondary) {
    s.secondaryTranslation = {
      code: secondaryCode,
      verses: primary.map((v) => ({
        number: v.number,
        text: secondary.find((x) => x.number === v.number)?.text ?? '',
      })),
    };
  }
  return s;
}

export const DEFAULT_MAX_CHARS = 260;

/**
 * Split a passage into slides (arrays of verse indexes), following its stored layout:
 *  - auto: add verses until the slide would exceed `maxChars` (both translations counted)
 *  - perSlide: a fixed number of verses per slide
 *  - manual: a new slide starts at each verse listed in `breaks`
 */
export function scriptureSlides(s: Scripture): number[][] {
  const n = s.verses.length;
  if (n === 0) return [];
  const layout = s.layout ?? { mode: 'auto', maxChars: DEFAULT_MAX_CHARS };
  const slides: number[][] = [];

  if (layout.mode === 'manual') {
    const starts = new Set((layout.breaks ?? []).filter((b) => b > 0 && b < n));
    let cur: number[] = [];
    for (let i = 0; i < n; i++) {
      if (i > 0 && starts.has(i)) {
        slides.push(cur);
        cur = [];
      }
      cur.push(i);
    }
    slides.push(cur);
    return slides;
  }

  if (layout.mode === 'perSlide') {
    const per = Math.max(1, layout.perSlide ?? 1);
    for (let i = 0; i < n; i += per) slides.push(Array.from({ length: Math.min(per, n - i) }, (_, k) => i + k));
    return slides;
  }

  const maxChars = layout.maxChars ?? DEFAULT_MAX_CHARS;
  let cur: number[] = [];
  let len = 0;
  s.verses.forEach((v, i) => {
    const l = v.text.length + (s.secondaryTranslation?.verses[i]?.text.length ?? 0);
    if (cur.length > 0 && len + l > maxChars) {
      slides.push(cur);
      cur = [];
      len = 0;
    }
    cur.push(i);
    len += l;
  });
  if (cur.length) slides.push(cur);
  return slides;
}

/**
 * Re-fetch a passage in other translations (e.g. from the item bar), keeping its id and layout.
 * Throws if the passage can't be fetched (offline and not cached).
 */
export async function refetchScripture(
  current: Scripture,
  primary: string,
  secondary: string
): Promise<Scripture> {
  const parsed = parseReference(current.reference);
  if (!parsed.ref) throw new Error(parsed.error ?? 'Could not read the reference');
  const p = await fetchPassage(parsed.ref, primary);
  let sec: { number: number; text: string }[] | undefined;
  if (secondary && secondary !== primary) {
    sec = (await fetchPassage(parsed.ref, secondary)).verses;
  }
  const next = buildScripture(parsed.ref, primary, p.verses, secondary && sec ? secondary : undefined, sec);
  return { ...next, id: current.id, layout: current.layout, edited: false };
}
