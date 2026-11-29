import type { AppSettings, Playlist, Song, Theme } from '../types';

export const defaultTheme: Theme = {
  id: 'default',
  name: 'Default Dark',
  isDefault: true,
  backgroundColor: '#0a0a0a',
  textColor: '#ffffff',
  secondaryTextColor: '#d0d0d0',
  fontFamily: 'Inter, system-ui, sans-serif',
  // Pixels on a 1920×1080 canvas; windows scale it to fit their screen.
  fontSizeBase: 76,
  letterSpacing: 0,
  wordSpacing: 0,
  textBoxEnabled: true,
  textBoxColor: '#000000',
  textBoxOpacity: 0.55,
  textBoxPadding: 36,
  textBoxBorderRadius: 18,
  textShadow: true,
  lyricsPosition: 'center',
  scriptureLayout: 'stacked',
  maxLinesPerSlide: 4,
  transitionMs: 300,
  backgroundFit: 'cover',
  backgroundDim: 0,
};

export const defaultSettings: AppSettings = {
  defaultThemeId: 'default',
  preferredBibleTranslations: ['KJV', 'WEB', 'CUV'],
  cacheMode: 'day',
  offlineWarningEnabled: true,
  youtubeQuality: '1080p',
  keyboardShortcuts: {},
  screenAssignments: {},
  cueWebhookUrl: '',
  secondaryBible: '',
  showTranslation: true,
  slideShape: '16:9',
  scriptureMaxChars: 260,
  stageShape: 'stage',
  stage: {
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSize: 104,
    wordSpacing: 0,
    letterSpacing: 0,
    showNext: true,
    clock24: true,
  },
};

const line = (id: string, text: string) => ({ id, text });

export const sampleSongs: Song[] = [
  {
    id: 'song-1',
    title: 'Amazing Grace',
    artist: 'John Newton',
    sections: [
      {
        id: 'sec-v1',
        label: 'Verse 1',
        slides: [
          { id: 'sl-1', lines: [line('l1', 'Amazing grace, how sweet the sound'), line('l2', 'That saved a wretch like me')] },
          { id: 'sl-2', lines: [line('l3', 'I once was lost, but now am found'), line('l4', 'Was blind, but now I see')] },
        ],
      },
      {
        id: 'sec-v2',
        label: 'Verse 2',
        slides: [
          { id: 'sl-3', lines: [line('l5', 'Twas grace that taught my heart to fear'), line('l6', 'And grace my fears relieved')] },
          { id: 'sl-4', lines: [line('l7', 'How precious did that grace appear'), line('l8', 'The hour I first believed')] },
        ],
      },
    ],
    translations: [
      {
        language: 'zh',
        languageName: 'Mandarin',
        displayMode: 'block',
        sections: [
          {
            id: 'zsec-1',
            label: 'Verse 1',
            slides: [
              { id: 'zsl-1', lines: [line('z1', '奇异恩典，何等甘甜'), line('z2', '我罪已得赦免')] },
              { id: 'zsl-2', lines: [line('z3', '前我失丧，今被寻回'), line('z4', '瞎眼今得看见')] },
            ],
          },
        ],
      },
    ],
    lineBreaksReviewed: true,
    rawSource: `[Verse 1]\nAmazing grace, how sweet the sound\nThat saved a wretch like me\n\nI once was lost, but now am found\nWas blind, but now I see\n\n[Verse 2]\nTwas grace that taught my heart to fear\nAnd grace my fears relieved\n\nHow precious did that grace appear\nThe hour I first believed`,
  },
  {
    id: 'song-2',
    title: 'How Great Thou Art',
    artist: 'Carl Boberg',
    sections: [
      {
        id: 'sec-v1b',
        label: 'Verse 1',
        slides: [
          { id: 'sl-a', lines: [line('m1', 'O Lord my God, when I in awesome wonder'), line('m2', 'Consider all the works Thy hands have made')] },
          { id: 'sl-b', lines: [line('m3', 'I see the stars, I hear the rolling thunder'), line('m4', 'Thy power throughout the universe displayed')] },
        ],
      },
      {
        id: 'sec-ch',
        label: 'Chorus',
        slides: [
          { id: 'sl-c', lines: [line('m5', 'Then sings my soul, my Saviour God, to Thee'), line('m6', 'How great Thou art, how great Thou art')] },
        ],
      },
    ],
    translations: [],
    lineBreaksReviewed: false,
    rawSource: `[Verse 1]\nO Lord my God, when I in awesome wonder\nConsider all the works Thy hands have made\n\nI see the stars, I hear the rolling thunder\nThy power throughout the universe displayed\n\n[Chorus]\nThen sings my soul, my Saviour God, to Thee\nHow great Thou art, how great Thou art`,
  },
];

const now = () => new Date().toISOString();

/** Recurring items every Sunday starts from. Add your welcome slide / QR image here. */
export const templatePlaylist: Playlist = {
  id: 'pl-template',
  name: 'Sunday Template',
  isTemplate: true,
  createdAt: now(),
  updatedAt: now(),
  items: [
    { id: 'tpl-1', type: 'empty', title: 'Welcome / Before service', order: 0 },
    { id: 'tpl-2', type: 'empty', title: 'Announcements', order: 1 },
    { id: 'tpl-3', type: 'empty', title: 'Blank', order: 2 },
  ],
};

export const samplePlaylist: Playlist = {
  id: 'pl-demo',
  name: 'Sunday Service – Demo',
  date: now().slice(0, 10),
  createdAt: now(),
  updatedAt: now(),
  items: [
    { id: 'item-1', type: 'empty', title: 'Welcome', order: 0 },
    { id: 'item-2', type: 'song', title: 'Amazing Grace', songId: 'song-1', order: 1 },
    {
      id: 'item-3',
      type: 'scripture',
      title: 'John 3:16-17',
      order: 2,
      scripture: {
        id: 'scr-1',
        reference: 'John 3:16-17',
        translation: 'KJV',
        verses: [
          { number: 16, text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
          { number: 17, text: 'For God sent not his Son into the world to condemn the world; but that the world through him might be saved.' },
        ],
        secondaryTranslation: {
          code: 'CUV',
          verses: [
            { number: 16, text: '神爱世人，甚至将他的独生子赐给他们，叫一切信他的，不至灭亡，反得永生。' },
            { number: 17, text: '因为神差他的儿子降世，不是要定世人的罪，乃是要叫世人因他得救。' },
          ],
        },
      },
    },
    { id: 'item-4', type: 'song', title: 'How Great Thou Art', songId: 'song-2', order: 3 },
    { id: 'item-5', type: 'empty', title: 'Blank / Announcements', order: 4 },
  ],
};
