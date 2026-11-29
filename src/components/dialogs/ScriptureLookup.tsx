import { useState } from 'react';
import type { Scripture } from '../../types';
import {
  BIBLE_TRANSLATIONS,
  buildScripture,
  fetchPassage,
  parseReference,
  type ParsedRef,
} from '../../utils/bible';
import { usePresentation } from '../../stores/PresentationContext';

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

export function ScriptureLookup({ onAdd }: { onAdd: (s: Scripture) => void }) {
  const { state, dispatch } = usePresentation();
  const prefs = state.settings.preferredBibleTranslations;
  const [reference, setReference] = useState('');
  const [primary, setPrimary] = useState(prefs[0] ?? 'KJV');
  const [secondary, setSecondary] = useState(state.settings.secondaryBible ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [ref, setRef] = useState<ParsedRef | null>(null);
  const [text, setText] = useState('');
  const [secVerses, setSecVerses] = useState<Verse[] | null>(null);

  const lookup = async () => {
    setError('');
    setNote('');
    const parsed = parseReference(reference);
    if (!parsed.ref) {
      setError(parsed.error ?? 'Could not read that reference');
      return;
    }
    setBusy(true);
    try {
      const p = await fetchPassage(parsed.ref, primary);
      let sec: Verse[] | null = null;
      let secNote = '';
      if (secondary && secondary !== primary) {
        try {
          const s = await fetchPassage(parsed.ref, secondary);
          sec = s.verses;
          if (s.fromCache) secNote = ' (second translation from saved copy)';
        } catch (e) {
          secNote = ` Second translation failed: ${e instanceof Error ? e.message : 'error'}`;
        }
      }
      setRef(parsed.ref);
      setText(toText(p.verses));
      setSecVerses(sec);
      setNote(
        (p.fromCache ? 'Shown from the copy saved on this computer.' : 'Found.') + secNote
      );
    } catch (e) {
      setRef(null);
      setError(e instanceof Error ? e.message : 'Lookup failed');
    } finally {
      setBusy(false);
    }
  };

  const verses = fromText(text);
  const add = () => {
    if (!ref || verses.length === 0) return;
    dispatch({ type: 'SET_SETTINGS', updates: { secondaryBible: secondary } });
    onAdd(buildScripture(ref, primary, verses, secondary || undefined, secVerses ?? undefined));
  };

  return (
    <div>
      <div className="row">
        <div className="field" style={{ flex: 2 }}>
          <label>Reference</label>
          <input
            type="text"
            autoFocus
            value={reference}
            placeholder="John 3:16-18   ·   Psalm 23   ·   约翰福音 3:16"
            onChange={(e) => setReference(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !busy && lookup()}
          />
        </div>
        <div className="field">
          <label>Translation</label>
          <select value={primary} onChange={(e) => setPrimary(e.target.value)}>
            {BIBLE_TRANSLATIONS.map((t) => (
              <option key={t.code} value={t.code}>
                {t.code} — {t.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Also show</label>
          <select value={secondary} onChange={(e) => setSecondary(e.target.value)}>
            <option value="">(none)</option>
            {BIBLE_TRANSLATIONS.filter((t) => t.code !== primary).map((t) => (
              <option key={t.code} value={t.code}>
                {t.code} — {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <button className="btn btn-primary" onClick={lookup} disabled={busy || !reference.trim()}>
        {busy ? 'Looking up…' : 'Look up'}
      </button>
      {error && <div className="msg-error">{error}</div>}
      {note && <div className="msg-ok">{note}</div>}

      {ref && (
        <>
          <div className="field" style={{ marginTop: 14 }}>
            <label>
              {ref.display} ({primary}) — you can edit or delete lines
            </label>
            <textarea className="verse-edit" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          {secVerses && (
            <div className="field">
              <label>{secondary}</label>
              <div className="verse-secondary">
                {verses.map((v) => (
                  <div key={v.number}>
                    {v.number} {secVerses.find((x) => x.number === v.number)?.text ?? '—'}
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="footer-actions">
            <button className="btn btn-primary" onClick={add} disabled={verses.length === 0}>
              Add to playlist
            </button>
          </div>
        </>
      )}
      <p className="hint" style={{ marginTop: 10 }}>
        Text comes from published Bible translations (not generated). Passages you look up are kept
        on this computer so they still work without internet. NIV/ESV are licensed and not included.
      </p>
    </div>
  );
}
