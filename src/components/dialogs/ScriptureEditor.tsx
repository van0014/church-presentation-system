import { useMemo, useRef, useState } from 'react';
import type { Scripture, ScriptureLayout } from '../../types';
import {
  BIBLE_TRANSLATIONS,
  buildScripture,
  fetchPassage,
  parseReference,
  scriptureSlides,
  type ParsedRef,
} from '../../utils/bible';
import { usePresentation } from '../../stores/PresentationContext';
import { resolveTheme, canvasFor, scriptureSnapshot } from '../../utils/live';
import { ScaledCanvas } from '../common/ScaledCanvas';
import { SlideRenderer } from '../output/SlideRenderer';

type Verse = { number: number; text: string };

/** "16 For God so loved…" lines ⇄ verses. Lines without a leading number continue the previous verse. */
function toText(v: Verse[]): string {
  return v.map((x) => `${x.number} ${x.text}`).join('\n');
}
function fromText(t: string): Verse[] {
  const out: Verse[] = [];
  for (const line of t.split('\n')) {
    const m = line.match(/^\s*\[?(\d+)\]?[.)]?\s+(.*\S)\s*$/);
    if (m) out.push({ number: parseInt(m[1], 10), text: m[2] });
    else if (line.trim() && out.length) out[out.length - 1].text += ' ' + line.trim();
  }
  return out;
}

/** Slides longer than this (characters, both translations) get small text — worth a split. */
const LONG_SLIDE = 460;

/**
 * Look up / edit a passage and see EXACTLY how it will appear: every slide is drawn by the same
 * renderer as the Main screen. Choose translations, how verses are split into slides, and fix text.
 */
export function ScriptureEditor({
  initial,
  onSave,
  saveLabel = 'Save',
}: {
  initial?: Scripture;
  onSave: (s: Scripture) => void;
  saveLabel?: string;
}) {
  const { state, dispatch } = usePresentation();
  const settings = state.settings;
  const prefs = settings.preferredBibleTranslations;
  const idRef = useRef(initial?.id ?? `scr-${Date.now().toString(36)}`);

  const [reference, setReference] = useState(initial?.reference ?? '');
  const [ref, setRef] = useState<ParsedRef | null>(initial ? (parseReference(initial.reference).ref ?? null) : null);
  const [primary, setPrimary] = useState(initial?.translation ?? prefs[0] ?? 'KJV');
  const [secondary, setSecondary] = useState(initial ? (initial.secondaryTranslation?.code ?? '') : (settings.secondaryBible ?? ''));
  const [text, setText] = useState(initial ? toText(initial.verses) : '');
  const [secVerses, setSecVerses] = useState<Verse[] | null>(initial?.secondaryTranslation?.verses ?? null);
  const [touched, setTouched] = useState(!!initial?.edited);
  const [layout, setLayout] = useState<ScriptureLayout>(
    initial?.layout ?? { mode: 'auto', maxChars: settings.scriptureMaxChars }
  );
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const verses = useMemo(() => fromText(text), [text]);

  const draft = useMemo<Scripture | null>(() => {
    if (!ref || verses.length === 0) return null;
    const base = buildScripture(ref, primary, verses, secondary || undefined, secVerses ?? undefined);
    return { ...base, id: idRef.current, layout, edited: touched };
  }, [ref, verses, primary, secondary, secVerses, layout, touched]);

  const slides = useMemo(() => (draft ? scriptureSlides(draft) : []), [draft]);
  const sel = Math.min(selected, Math.max(0, slides.length - 1));
  const theme = resolveTheme(state.themes, settings);
  const canvas = canvasFor(settings);

  const lookup = async (r: ParsedRef, prim: string, sec: string) => {
    setBusy(true);
    setError('');
    setNote('');
    try {
      const p = await fetchPassage(r, prim);
      let s2: Verse[] | null = null;
      let secNote = '';
      if (sec && sec !== prim) {
        try {
          const s = await fetchPassage(r, sec);
          s2 = s.verses;
          if (s.fromCache) secNote = ' (second translation from saved copy)';
        } catch (e) {
          secNote = ` Second translation failed: ${e instanceof Error ? e.message : 'error'}`;
        }
      }
      setRef(r);
      setText(toText(p.verses));
      setSecVerses(s2);
      setTouched(false);
      setSelected(0);
      setNote((p.fromCache ? 'Shown from the copy saved on this computer.' : 'Found.') + secNote);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Lookup failed');
    } finally {
      setBusy(false);
    }
  };

  const doLookup = () => {
    const parsed = parseReference(reference);
    if (!parsed.ref) return setError(parsed.error ?? 'Could not read that reference');
    void lookup(parsed.ref, primary, secondary);
  };

  // Changing a translation re-fetches the same passage (warn first if text was hand-edited)
  const changeTranslation = (prim: string, sec: string) => {
    if (ref && touched && !confirm('Changing translation replaces the text you edited. Continue?')) return;
    setPrimary(prim);
    setSecondary(sec);
    if (ref) void lookup(ref, prim, sec);
  };

  const save = () => {
    if (!draft) return;
    if (!initial) {
      const order = [primary, ...prefs.filter((c) => c !== primary)];
      dispatch({ type: 'SET_SETTINGS', updates: { secondaryBible: secondary, preferredBibleTranslations: order } });
    }
    onSave(draft);
  };

  const slideChars = (idxs: number[]) =>
    idxs.reduce((n, i) => n + (draft?.verses[i].text.length ?? 0) + (draft?.secondaryTranslation?.verses[i]?.text.length ?? 0), 0);

  const setMode = (mode: ScriptureLayout['mode']) =>
    setLayout((l) => ({
      ...l,
      mode,
      maxChars: l.maxChars ?? settings.scriptureMaxChars,
      perSlide: l.perSlide ?? 1,
      // starting manual mode from the current automatic split keeps what you were looking at
      breaks: mode === 'manual' && !l.breaks?.length && draft ? slides.slice(1).map((g) => g[0]) : l.breaks,
    }));

  const toggleBreak = (i: number) =>
    setLayout((l) => {
      const set = new Set(l.breaks ?? []);
      if (set.has(i)) set.delete(i);
      else set.add(i);
      return { ...l, breaks: [...set].sort((a, b) => a - b) };
    });

  return (
    <div className="se-grid">
      <div>
        <div className="row">
          <div className="field" style={{ flex: 2 }}>
            <label>Reference</label>
            <input
              type="text"
              autoFocus={!initial}
              value={reference}
              placeholder="John 3:16-18   ·   Psalm 23   ·   约翰福音 3:16"
              onChange={(e) => setReference(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !busy && doLookup()}
            />
          </div>
          <button className="btn btn-primary" style={{ alignSelf: 'flex-end', marginBottom: 12 }} onClick={doLookup} disabled={busy || !reference.trim()}>
            {busy ? 'Looking up…' : initial ? 'Look up again' : 'Look up'}
          </button>
        </div>
        <div className="row">
          <div className="field">
            <label>Translation</label>
            <select value={primary} onChange={(e) => changeTranslation(e.target.value, secondary === e.target.value ? '' : secondary)}>
              {BIBLE_TRANSLATIONS.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.code} — {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Also show</label>
            <select value={secondary} onChange={(e) => changeTranslation(primary, e.target.value)}>
              <option value="">(none)</option>
              {BIBLE_TRANSLATIONS.filter((t) => t.code !== primary).map((t) => (
                <option key={t.code} value={t.code}>
                  {t.code} — {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        {error && <div className="msg-error">{error}</div>}
        {note && <div className="msg-ok">{note}</div>}

        {draft && (
          <>
            <div className="field">
              <label>
                {draft.reference} ({primary}) — edit or delete lines; the preview updates as you type
              </label>
              <textarea
                className="verse-edit"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setTouched(true);
                }}
              />
            </div>

            <div className="field">
              <span className="field-label">How to split into slides</span>
              <label className="row">
                <input type="radio" checked={layout.mode === 'auto'} onChange={() => setMode('auto')} />
                <span>Automatic — up to</span>
                <input
                  type="number"
                  min={80}
                  max={900}
                  step={20}
                  style={{ width: 76 }}
                  value={layout.maxChars ?? settings.scriptureMaxChars}
                  onChange={(e) => setLayout({ ...layout, mode: 'auto', maxChars: Math.max(80, parseInt(e.target.value, 10) || 260) })}
                />
                <span>characters per slide</span>
              </label>
              <label className="row">
                <input type="radio" checked={layout.mode === 'perSlide'} onChange={() => setMode('perSlide')} />
                <span>Always</span>
                <select
                  value={layout.perSlide ?? 1}
                  onChange={(e) => setLayout({ ...layout, mode: 'perSlide', perSlide: parseInt(e.target.value, 10) })}
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <span>verse{(layout.perSlide ?? 1) > 1 ? 's' : ''} per slide</span>
              </label>
              <label className="row">
                <input type="radio" checked={layout.mode === 'manual'} onChange={() => setMode('manual')} />
                <span>Manual — I choose where each slide starts</span>
              </label>
            </div>

            {layout.mode === 'manual' && (
              <div className="se-breaks">
                {draft.verses.map((v, i) => (
                  <label key={i} className={`se-break ${(layout.breaks ?? []).includes(i) ? 'on' : ''}`}>
                    {i === 0 ? (
                      <span className="se-break-first">start</span>
                    ) : (
                      <input type="checkbox" checked={(layout.breaks ?? []).includes(i)} onChange={() => toggleBreak(i)} />
                    )}
                    <span className="se-break-text">
                      <b>{v.number}</b> {v.text}
                    </span>
                  </label>
                ))}
                <p className="hint">Tick a verse to begin a new slide there.</p>
              </div>
            )}
          </>
        )}
        <p className="hint" style={{ marginTop: 10 }}>
          Text comes from published Bible translations (not generated). Passages you look up are kept on this computer so
          they still work without internet. NIV/ESV are licensed and not included.
        </p>
      </div>

      <div className="se-side">
        {draft ? (
          <>
            <div className="field-label" style={{ marginBottom: 6 }}>
              On screen — slide {sel + 1} of {slides.length}
            </div>
            <div className="se-preview" style={{ aspectRatio: `${canvas.w} / ${canvas.h}` }}>
              <ScaledCanvas w={canvas.w} h={canvas.h}>
                <SlideRenderer snap={scriptureSnapshot(draft, sel, theme, settings)} mode="preview" />
              </ScaledCanvas>
            </div>
            <div className="se-thumbs">
              {slides.map((g, i) => {
                const long = slideChars(g) > LONG_SLIDE;
                return (
                  <button key={i} className={`se-thumb ${i === sel ? 'active' : ''}`} onClick={() => setSelected(i)} title={long ? 'Long slide — text will be small. Consider splitting.' : ''}>
                    <div className="se-thumb-box" style={{ aspectRatio: `${canvas.w} / ${canvas.h}` }}>
                      <ScaledCanvas w={canvas.w} h={canvas.h}>
                        <SlideRenderer snap={scriptureSnapshot(draft, i, theme, settings)} mode="preview" />
                      </ScaledCanvas>
                    </div>
                    <span className="se-thumb-label">
                      {i + 1}
                      {long ? ' ⚠' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
            {slides.some((g) => slideChars(g) > LONG_SLIDE) && (
              <div className="msg-warn">⚠ Some slides are long, so the text shrinks to fit. Use a lower character limit, fewer verses per slide, or split manually.</div>
            )}
            <div className="footer-actions">
              <button className="btn btn-primary" onClick={save}>
                {saveLabel}
              </button>
            </div>
          </>
        ) : (
          <div className="se-empty">
            <p>Look up a passage and the slides will appear here exactly as the congregation will see them.</p>
          </div>
        )}
      </div>
    </div>
  );
}
