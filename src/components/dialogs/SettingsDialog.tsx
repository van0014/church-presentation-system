import { useEffect, useState } from 'react';
import type { OutputRole, SlideShape, StageShape, StageStyle, Theme } from '../../types';
import { usePresentation, newId } from '../../stores/PresentationContext';
import { Modal } from './Modal';
import { openOutputs } from './outputs';
import {
  describeScreen,
  detectScreens,
  findScreen,
  subscribeScreenChanges,
  windowManagementSupported,
  type ScreenInfo,
  type ScreenPermission,
} from '../../utils/screens';
import { mediaIdFromRef } from '../../utils/media';
import { MediaPicker } from '../media/MediaPicker';
import { MediaThumb } from '../media/MediaThumb';
import { BIBLE_TRANSLATIONS } from '../../utils/bible';
import { ScaledCanvas } from '../common/ScaledCanvas';
import { SlideRenderer, StageView } from '../output/SlideRenderer';
import { PROJECTION_FONTS } from '../controls/FitControls';
import { sampleSongs } from '../../data/samples';
import { canvasFor, previewSnapshot, SLIDE_SHAPES, STAGE_SHAPES, stageCanvasFor } from '../../utils/live';

export type SettingsTab = 'screens' | 'display' | 'stage' | 'scripture' | 'offline' | 'cues' | 'backup';

export function SettingsDialog({ onClose, initialTab = 'screens' }: { onClose: () => void; initialTab?: SettingsTab }) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const tabs: [SettingsTab, string][] = [
    ['screens', 'Screens'],
    ['display', 'Look & themes'],
    ['stage', 'Stage monitor'],
    ['scripture', 'Scripture'],
    ['offline', 'Offline'],
    ['cues', 'Stream Deck & cues'],
    ['backup', 'Backup'],
  ];
  return (
    <Modal title="Settings" onClose={onClose} wide>
      <div className="tabs">
        {tabs.map(([id, label]) => (
          <button key={id} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'screens' && <ScreensTab />}
      {tab === 'display' && <DisplayTab />}
      {tab === 'stage' && <StageTab />}
      {tab === 'scripture' && <ScriptureTab />}
      {tab === 'offline' && <OfflineTab />}
      {tab === 'cues' && <CuesTab />}
      {tab === 'backup' && <BackupTab />}
    </Modal>
  );
}

// ---------- Screens ----------

function ScreensTab() {
  const { state, dispatch, runOfflineCheck } = usePresentation();
  const [screens, setScreens] = useState<ScreenInfo[]>([]);
  const [permission, setPermission] = useState<ScreenPermission>('prompt');
  const [msgs, setMsgs] = useState<string[]>([]);
  const assign = state.settings.screenAssignments;

  const detect = async () => {
    const r = await detectScreens();
    setScreens(r.screens);
    setPermission(r.permission);
  };

  useEffect(() => {
    void detect();
    return subscribeScreenChanges(() => void detect());
  }, []);

  const roleOf = (s: ScreenInfo): '' | OutputRole => {
    for (const r of ['main', 'stage'] as OutputRole[]) {
      const f = findScreen(assign[r], screens);
      if (f.screen === s) return r;
    }
    return '';
  };

  const setRole = (s: ScreenInfo, role: '' | OutputRole) => {
    const next = { ...assign };
    for (const r of ['main', 'stage'] as OutputRole[]) {
      if (findScreen(assign[r], screens).screen === s) delete next[r];
    }
    if (role) next[role] = s.sig;
    dispatch({ type: 'SET_SETTINGS', updates: { screenAssignments: next } });
  };

  const open = async (roles: OutputRole[]) => {
    const r = await openOutputs(state.settings, roles);
    const m = [...r.warnings];
    if (r.blocked.length) m.push(`The browser blocked: ${r.blocked.join(', ')}. Click its button again, or allow pop-ups for this site.`);
    setMsgs(m);
    void runOfflineCheck();
  };

  return (
    <div>
      <p className="hint" style={{ marginBottom: 12 }}>
        Tell the app which screen is the <b>Main</b> (audience) and which is the <b>Stage</b> monitor. Screens are
        remembered by their name and resolution — not their position — so swapping cables or rearranging displays
        keeps each window on the right screen.
      </p>

      <div className="field">
        <label>Main screen shape</label>
        <select
          value={state.settings.slideShape}
          onChange={(e) => dispatch({ type: 'SET_SETTINGS', updates: { slideShape: e.target.value as SlideShape } })}
        >
          {SLIDE_SHAPES.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="hint">
          One shape for everything: the previews, the line-break editor, Main and Stage all draw slides at exactly this
          size, so what you see while editing is what the screen shows — whatever size the operator window is.
          {state.settings.lastMainScreen
            ? ` The Main screen last reported ${state.settings.lastMainScreen.w}×${state.settings.lastMainScreen.h}.`
            : ' Open the Main window once and it will report its screen size here.'}
        </span>
      </div>

      {permission === 'unsupported' && (
        <div className="msg-warn">
          This browser can’t place windows on other screens automatically. Use Chrome or Edge for that — otherwise
          open the windows, drag each to its screen, and press F (or F11) in each.
        </div>
      )}
      {permission === 'denied' && (
        <div className="msg-error">
          Screen access was blocked. Click the lock/tune icon next to the address bar → allow “Window management”, then press Detect.
        </div>
      )}
      {permission === 'prompt' && windowManagementSupported() && (
        <div className="msg-warn">Press “Detect screens” and allow the browser’s “Window management” question.</div>
      )}

      {screens.map((s, i) => (
        <div className="screen-card" key={i}>
          <div className="info">
            <div>
              {describeScreen(s.sig)} {s.isPrimary && <span className="pill">primary</span>}{' '}
              {s.isCurrent && <span className="pill">this window</span>}
            </div>
          </div>
          <select value={roleOf(s)} onChange={(e) => setRole(s, e.target.value as '' | OutputRole)}>
            <option value="">Not used</option>
            <option value="main">Main (audience)</option>
            <option value="stage">Stage monitor</option>
          </select>
        </div>
      ))}

      {(['main', 'stage'] as OutputRole[]).map((r) => {
        const sig = assign[r];
        if (!sig) return null;
        const f = findScreen(sig, screens);
        return (
          <div key={r} className={f.screen ? 'hint' : 'msg-warn'}>
            {r === 'main' ? 'Main' : 'Stage'}: {describeScreen(sig)} —{' '}
            {f.screen ? (f.exact ? 'connected ✓' : 'connected (matched by size)') : 'not connected right now'}
          </div>
        );
      })}

      <div className="footer-actions" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
        <button className="btn btn-secondary" onClick={detect}>
          Detect screens
        </button>
        <button className="btn btn-primary" onClick={() => open(['main'])}>
          Open Main
        </button>
        <button className="btn btn-primary" onClick={() => open(['stage'])}>
          Open Stage
        </button>
        <button className="btn btn-secondary" onClick={() => open(['main', 'stage'])}>
          Open both
        </button>
      </div>
      {msgs.map((m, i) => (
        <div className="msg-warn" key={i}>
          {m}
        </div>
      ))}
      <p className="hint" style={{ marginTop: 12 }}>
        Each new window asks for one click (or F) to go fullscreen — browsers require that. Keys pressed in an output
        window (Space, arrows, B, C…) are passed on to the operator, so it never matters which window has focus.
      </p>
    </div>
  );
}

// ---------- Display / themes ----------

function DisplayTab() {
  const { state, dispatch } = usePresentation();
  const [id, setId] = useState(state.settings.defaultThemeId);
  const theme = state.themes.find((t) => t.id === id) ?? state.themes[0];
  const set = (updates: Partial<Theme>) => dispatch({ type: 'UPDATE_THEME', id: theme.id, updates });

  const slider = (label: string, key: keyof Theme, min: number, max: number, step: number, fmt?: (n: number) => string) => {
    const v = (theme[key] as number | undefined) ?? 0;
    return (
      <div className="field">
        <label>
          {label}: {fmt ? fmt(v) : v}
        </label>
        <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => set({ [key]: parseFloat(e.target.value) } as Partial<Theme>)} />
      </div>
    );
  };

  const [picking, setPicking] = useState(false);
  const bgId = mediaIdFromRef(theme.backgroundImage);

  return (
    <div className="theme-grid">
      <div>
        <div className="row">
          <div className="field">
            <label>Theme</label>
            <select value={theme.id} onChange={(e) => setId(e.target.value)}>
              {state.themes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.id === state.settings.defaultThemeId ? '  ✓ in use' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={() => dispatch({ type: 'SET_SETTINGS', updates: { defaultThemeId: theme.id } })} disabled={theme.id === state.settings.defaultThemeId}>
            Use this theme
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => {
              const t = { ...theme, id: newId('theme'), name: `${theme.name} copy`, isDefault: false };
              dispatch({ type: 'ADD_THEME', theme: t });
              setId(t.id);
            }}
          >
            Duplicate
          </button>
          {!theme.isDefault && (
            <button
              className="btn btn-ghost"
              onClick={() => {
                if (confirm(`Delete theme “${theme.name}”?`)) {
                  dispatch({ type: 'DELETE_THEME', id: theme.id });
                  setId(state.settings.defaultThemeId === theme.id ? 'default' : state.settings.defaultThemeId);
                }
              }}
            >
              Delete
            </button>
          )}
        </div>

        <div className="field">
          <label>Name</label>
          <input type="text" value={theme.name} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="row">
          <div className="field">
            <label>Font</label>
            <select value={theme.fontFamily} onChange={(e) => set({ fontFamily: e.target.value })}>
              {PROJECTION_FONTS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Text position</label>
            <select value={theme.lyricsPosition} onChange={(e) => set({ lyricsPosition: e.target.value as Theme['lyricsPosition'] })}>
              <option value="center">Middle</option>
              <option value="top">Top</option>
              <option value="lower-third">Lower third</option>
              <option value="bottom">Bottom</option>
            </select>
          </div>
        </div>
        {slider('Text size (shrinks automatically if too long)', 'fontSizeBase', 40, 140, 2)}
        <div className="row">
          <div className="field">
            <label>Text</label>
            <input type="color" value={theme.textColor} onChange={(e) => set({ textColor: e.target.value })} />
          </div>
          <div className="field">
            <label>Translation text</label>
            <input type="color" value={theme.secondaryTextColor} onChange={(e) => set({ secondaryTextColor: e.target.value })} />
          </div>
          <div className="field">
            <label>Background</label>
            <input type="color" value={theme.backgroundColor} onChange={(e) => set({ backgroundColor: e.target.value })} />
          </div>
        </div>
        <div className="field">
          <label>Background picture</label>
          <div className="row">
            {bgId && (
              <div style={{ width: 96, flex: 'none' }}>
                <MediaThumb id={bgId} kind="image" />
              </div>
            )}
            <button className="btn btn-secondary" onClick={() => setPicking(true)}>
              {bgId ? 'Change…' : 'Choose picture…'}
            </button>
            {bgId && (
              <button className="btn btn-ghost" onClick={() => set({ backgroundImage: undefined })}>
                Remove
              </button>
            )}
          </div>
          <span className="hint">From your picture library (or import one). Pictures with transparency show it behind them.</span>
        </div>
        {bgId && (
          <>
            <div className="field">
              <label>Background fit</label>
              <select value={theme.backgroundFit ?? 'cover'} onChange={(e) => set({ backgroundFit: e.target.value as Theme['backgroundFit'] })}>
                <option value="cover">Fill screen (crop edges)</option>
                <option value="contain">Show whole picture</option>
                <option value="fill">Stretch to screen</option>
              </select>
            </div>
            {slider('Darken background', 'backgroundDim', 0, 0.9, 0.05, (n) => `${Math.round(n * 100)}%`)}
          </>
        )}
        {picking && (
          <MediaPicker
            title="Background picture"
            onClose={() => setPicking(false)}
            onPick={(mediaId) => {
              set({ backgroundImage: `media:${mediaId}` });
              setPicking(false);
            }}
          />
        )}

        <label className="row" style={{ marginBottom: 8 }}>
          <input type="checkbox" checked={theme.textBoxEnabled} onChange={(e) => set({ textBoxEnabled: e.target.checked })} />
          <span>Box behind the text (for contrast)</span>
        </label>
        {theme.textBoxEnabled && (
          <>
            <div className="field">
              <label>Box colour</label>
              <input type="color" value={theme.textBoxColor} onChange={(e) => set({ textBoxColor: e.target.value })} />
            </div>
            {slider('Box opacity', 'textBoxOpacity', 0, 1, 0.05, (n) => `${Math.round(n * 100)}%`)}
            {slider('Box padding', 'textBoxPadding', 0, 100, 2)}
            {slider('Box corner roundness', 'textBoxBorderRadius', 0, 60, 2)}
          </>
        )}
        <label className="row" style={{ marginBottom: 8 }}>
          <input type="checkbox" checked={theme.textShadow} onChange={(e) => set({ textShadow: e.target.checked })} />
          <span>Soft shadow on text</span>
        </label>
        {slider('Letter spacing', 'letterSpacing', -0.05, 0.3, 0.01, (n) => n.toFixed(2))}
        {slider('Word spacing', 'wordSpacing', -0.2, 0.6, 0.02, (n) => n.toFixed(2))}
        <div className="field">
          <label>Scripture with a second translation</label>
          <select value={theme.scriptureLayout} onChange={(e) => set({ scriptureLayout: e.target.value as Theme['scriptureLayout'] })}>
            <option value="stacked">One above the other</option>
            <option value="side-by-side">Side by side</option>
            <option value="centered">One above the other (centred)</option>
          </select>
        </div>
        <label className="row">
          <input type="checkbox" checked={state.settings.showTranslation} onChange={(e) => dispatch({ type: 'SET_SETTINGS', updates: { showTranslation: e.target.checked } })} />
          <span>Show song translation under the lyrics on Main</span>
        </label>
      </div>
      <div className="theme-preview-wrap">
        <div className="theme-preview" style={{ aspectRatio: `${canvasFor(state.settings).w} / ${canvasFor(state.settings).h}` }}>
          <ScaledCanvas w={canvasFor(state.settings).w} h={canvasFor(state.settings).h}>
            <SlideRenderer snap={previewSnapshot(sampleSongs[0], 0, theme, state.settings)} mode="preview" />
          </ScaledCanvas>
        </div>
        <p className="hint" style={{ marginTop: 8 }}>
          Live preview. Themes apply to every item unless an item is given its own.
        </p>
      </div>
    </div>
  );
}

// ---------- Stage monitor ----------

function StageTab() {
  const { state, dispatch } = usePresentation();
  const st = state.settings.stage;
  const canvas = stageCanvasFor(state.settings);
  const set = (updates: Partial<StageStyle>) =>
    dispatch({ type: 'SET_SETTINGS', updates: { stage: { ...st, ...updates } } });

  const slider = (label: string, key: 'fontSize' | 'wordSpacing' | 'letterSpacing', min: number, max: number, step: number) => (
    <div className="field">
      <label>
        {label}: {key === 'fontSize' ? st[key] : st[key].toFixed(2)}
      </label>
      <input type="range" min={min} max={max} step={step} value={st[key]} onChange={(e) => set({ [key]: parseFloat(e.target.value) } as Partial<StageStyle>)} />
    </div>
  );

  // Sample: second slide of a song, so "NEXT" has something to show
  const song = sampleSongs[0];
  const snap = {
    ...previewSnapshot(song, 1, state.themes[0], state.settings),
    position: 'Verse 1 · 2 / 4',
    next: { kind: 'slide' as const, lines: song.sections[1].slides[0].lines.map((l) => l.text) },
  };

  return (
    <div className="theme-grid">
      <div>
        <p className="hint" style={{ marginBottom: 12 }}>
          The stage monitor is styled on its own: its own shape, font, size and spacing. It shows the clock, the
          current slide filling the remaining space (your line breaks are kept — text shrinks before a line is
          allowed to wrap), and what comes next.
        </p>
        <div className="field">
          <label>Stage screen shape</label>
          <select value={state.settings.stageShape} onChange={(e) => dispatch({ type: 'SET_SETTINGS', updates: { stageShape: e.target.value as StageShape } })}>
            {STAGE_SHAPES.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          <span className="hint">
            {state.settings.lastStageScreen
              ? `The Stage screen last reported ${state.settings.lastStageScreen.w}×${state.settings.lastStageScreen.h}.`
              : 'Open the Stage window once and it will report its screen size (a small stage monitor is often 4:3).'}
          </span>
        </div>
        <div className="field">
          <label>Font</label>
          <select value={st.fontFamily} onChange={(e) => set({ fontFamily: e.target.value })}>
            {PROJECTION_FONTS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        {slider('Preferred text size (shrinks to fit)', 'fontSize', 50, 180, 2)}
        {slider('Word spacing', 'wordSpacing', -0.2, 0.8, 0.02)}
        {slider('Letter spacing', 'letterSpacing', -0.05, 0.2, 0.01)}
        <label className="row" style={{ marginBottom: 8 }}>
          <input type="checkbox" checked={st.showNext} onChange={(e) => set({ showNext: e.target.checked })} />
          <span>Show “next” slide at the bottom</span>
        </label>
        <label className="row">
          <input type="checkbox" checked={st.clock24} onChange={(e) => set({ clock24: e.target.checked })} />
          <span>24-hour clock</span>
        </label>
      </div>
      <div className="theme-preview-wrap">
        <div className="theme-preview" style={{ aspectRatio: `${canvas.w} / ${canvas.h}` }}>
          <ScaledCanvas w={canvas.w} h={canvas.h}>
            <StageView snap={snap} clock="10:42" />
          </ScaledCanvas>
        </div>
        <p className="hint" style={{ marginTop: 8 }}>
          Live preview at {canvas.w}×{canvas.h}.
        </p>
      </div>
    </div>
  );
}

// ---------- Scripture defaults ----------

function ScriptureTab() {
  const { state, dispatch } = usePresentation();
  const prefs = state.settings.preferredBibleTranslations;
  const primary = prefs[0] ?? 'KJV';
  return (
    <div style={{ maxWidth: 560 }}>
      <p className="hint" style={{ marginBottom: 12 }}>
        Defaults for <b>new</b> passages. Existing passages keep their own translations and slide layout — change those
        from the item bar (<i>Scripture</i> group) when the passage is selected.
      </p>
      <div className="row">
        <div className="field">
          <label>Main translation</label>
          <select
            value={primary}
            onChange={(e) =>
              dispatch({ type: 'SET_SETTINGS', updates: { preferredBibleTranslations: [e.target.value, ...prefs.filter((c) => c !== e.target.value)] } })
            }
          >
            {BIBLE_TRANSLATIONS.map((t) => (
              <option key={t.code} value={t.code}>
                {t.code} — {t.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Also show</label>
          <select value={state.settings.secondaryBible ?? ''} onChange={(e) => dispatch({ type: 'SET_SETTINGS', updates: { secondaryBible: e.target.value } })}>
            <option value="">(none)</option>
            {BIBLE_TRANSLATIONS.filter((t) => t.code !== primary).map((t) => (
              <option key={t.code} value={t.code}>
                {t.code} — {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="field">
        <label>Characters per slide (automatic splitting): {state.settings.scriptureMaxChars}</label>
        <input
          type="range"
          min={120}
          max={600}
          step={20}
          value={state.settings.scriptureMaxChars}
          onChange={(e) => dispatch({ type: 'SET_SETTINGS', updates: { scriptureMaxChars: parseInt(e.target.value, 10) } })}
        />
        <span className="hint">Lower = fewer verses per slide and bigger text. Both translations count towards the total.</span>
      </div>
      <p className="hint">The look of scripture slides (font, box, side-by-side or stacked) is set in Look &amp; themes.</p>
    </div>
  );
}

// ---------- Offline ----------

function OfflineTab() {
  const { state, runOfflineCheck } = usePresentation();
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState('');
  const r = state.offlineReport;

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => {
      if (e.usage != null) setUsage(`${(e.usage / 1048576).toFixed(1)} MB used`);
    });
  }, [r]);

  return (
    <div>
      <div className="row" style={{ marginBottom: 10 }}>
        <span className={`pill ${state.presentation.isOnline ? 'ok' : 'warn'}`}>
          {state.presentation.isOnline ? 'Online' : 'Offline'}
        </span>
        {r && (
          <span className={`pill ${r.warnings.length ? 'warn' : 'ok'}`}>
            {r.ready} of {r.total} ready without internet
          </span>
        )}
        {usage && <span className="hint">{usage}</span>}
      </div>
      <p className="hint">
        Everything for the chosen playlist is kept on this computer: songs, scripture text, pictures and videos. The
        app itself is saved by the browser the first time it loads online (after that it opens with no internet).
        This check runs automatically when you pick a playlist and when you open the screens.
      </p>
      {r?.warnings.map((w, i) => (
        <div className="msg-warn" key={i}>
          ⚠ {w}
        </div>
      ))}
      {r && r.warnings.length === 0 && <div className="msg-ok">✓ Nothing in this playlist needs the internet.</div>}
      {r && !r.persisted && (
        <div className="hint">The browser hasn’t promised to keep this data permanently; keep a Backup (next tab).</div>
      )}
      <div className="footer-actions" style={{ justifyContent: 'flex-start' }}>
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await runOfflineCheck();
            setBusy(false);
          }}
        >
          {busy ? 'Checking…' : 'Check & prepare now'}
        </button>
      </div>
    </div>
  );
}

// ---------- Cues ----------

function CuesTab() {
  const { state, dispatch } = usePresentation();
  return (
    <div>
      <div className="field">
        <label>Cue webhook (optional)</label>
        <input
          type="text"
          value={state.settings.cueWebhookUrl ?? ''}
          placeholder="http://127.0.0.1:8000/your-bridge?cue={action}"
          onChange={(e) => dispatch({ type: 'SET_SETTINGS', updates: { cueWebhookUrl: e.target.value } })}
        />
      </div>
      <p className="hint">
        When an item with a cue goes on screen, this address is called once for each cue. <code>{'{action}'}</code>{' '}
        becomes the cue name (e.g. <code>captions/start</code>, <code>lights/3</code> or your own text) and{' '}
        <code>{'{title}'}</code> the item title. Point it at Bitfocus Companion’s HTTP API (or any bridge) to press
        Stream Deck buttons, change lights or start CaptionKit. Set cues per item in the “Item options” bar under the
        slides — e.g. put “captions/start” on the translation QR-code picture.
      </p>
      <p className="hint" style={{ marginTop: 10 }}>
        <b>Controlling this app from the Stream Deck:</b> map buttons to keyboard shortcuts — Space (show / next), ←↑→↓
        (move), PageUp / PageDown (previous / next item), B (black), C (clear), P (play/pause video), R (restart video).
      </p>
    </div>
  );
}

// ---------- Backup ----------

function BackupTab() {
  const { state, dispatch } = usePresentation();
  const [msg, setMsg] = useState('');

  const exportData = () => {
    const blob = new Blob(
      [JSON.stringify({ app: 'church-presenter', version: 2, playlists: state.playlists, songs: state.songs, themes: state.themes, settings: state.settings }, null, 2)],
      { type: 'application/json' }
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `church-presenter-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importData = async (files: FileList | null) => {
    if (!files?.[0]) return;
    try {
      const d = JSON.parse(await files[0].text());
      if (d.app !== 'church-presenter' || !Array.isArray(d.playlists) || !Array.isArray(d.songs)) throw new Error('Not a Church Presenter backup');
      if (!confirm('Replace everything (playlists, songs, themes, settings) with this backup?')) return;
      dispatch({ type: 'IMPORT_DATA', data: { playlists: d.playlists, songs: d.songs, themes: d.themes ?? [], settings: d.settings ?? {} } });
      setMsg('Backup loaded. Pictures and videos are not inside backups — re-add any that show as missing.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not read that file');
    }
  };

  return (
    <div>
      <p className="hint">
        A backup holds playlists, songs, themes and settings (not the picture/video files themselves). Keep one in
        Google Drive.
      </p>
      <div className="footer-actions" style={{ justifyContent: 'flex-start' }}>
        <button className="btn btn-primary" onClick={exportData}>
          Download backup
        </button>
        <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
          Restore from backup…
          <input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => importData(e.target.files)} />
        </label>
      </div>
      {msg && <div className="msg-warn">{msg}</div>}
    </div>
  );
}
