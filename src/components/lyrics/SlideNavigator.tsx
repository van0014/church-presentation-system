import { useEffect, useRef } from 'react';
import { usePresentation } from '../../stores/PresentationContext';
import type { PlaylistItem, Scripture, Song } from '../../types';
import { totalSlides } from '../../utils/songText';
import { scriptureSlides } from '../../utils/bible';
import { useMediaUrl } from '../../utils/media';
import { canvasFor, resolveTheme, scriptureSnapshot } from '../../utils/live';
import { ScaledCanvas } from '../common/ScaledCanvas';
import { SlideRenderer } from '../output/SlideRenderer';
import './SlideNavigator.css';

/**
 * Large file-manager style navigator for the SELECTED playlist item.
 * - Arrow keys move a subtle cursor spatially (Down goes to the card below)
 * - Space / click puts the cursor slide on the output screens
 */
export function SlideNavigator() {
  const { state, currentItem: item, liveItem, presentAt, registerSpatialCards, getCurrentSong } = usePresentation();
  const song = getCurrentSong();
  const { currentSlideIndex, cursorSlideIndex } = state.presentation;
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    registerSpatialCards(() => (bodyRef.current ? Array.from(bodyRef.current.querySelectorAll('.nav-card')) : []));
    return () => registerSpatialCards(null);
  }, [registerSpatialCards, item?.id, song?.id]);

  // Keep the arrow-key highlight visible when it moves off-screen
  useEffect(() => {
    const cards = bodyRef.current?.querySelectorAll('.nav-card');
    cards?.[cursorSlideIndex]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [cursorSlideIndex, item?.id]);

  if (!item) {
    return (
      <div className="slide-nav empty">
        <p className="text-muted">Select an item from the playlist</p>
      </div>
    );
  }

  // Only mark a card "on screen" if this very item is what the audience sees
  const liveHere = liveItem?.id === item.id;
  const presentedIndex = liveHere ? currentSlideIndex : -1;
  const common = { cursorIndex: cursorSlideIndex, presentedIndex, onPresent: presentAt };

  return (
    <div className="slide-nav">
      <div className="slide-nav-scroll" ref={bodyRef}>
        {item.type === 'song' && song && <SongCards song={song} {...common} />}
        {item.type === 'song' && !song && <Generic item={item} note="This song is no longer in the library." {...common} />}
        {item.type === 'scripture' && item.scripture && <ScriptureCards scripture={item.scripture} item={item} {...common} />}
        {item.type === 'slideshow' && <SlideshowCards item={item} {...common} />}
        {(item.type === 'image' || item.type === 'video' || item.type === 'youtube' || item.type === 'empty') && (
          <Generic item={item} {...common} />
        )}
      </div>
    </div>
  );
}

interface CardProps {
  cursorIndex: number;
  presentedIndex: number;
  onPresent: (i: number) => void;
}

function Tags({ idx, cursorIndex, presentedIndex }: { idx: number } & CardProps) {
  return (
    <>
      {idx === presentedIndex && <span className="nav-tag live">On screen</span>}
      {idx === cursorIndex && idx !== presentedIndex && <span className="nav-tag cursor">Space ↵</span>}
    </>
  );
}

function cls(idx: number, { cursorIndex, presentedIndex }: CardProps) {
  return `nav-card ${idx === cursorIndex ? 'cursor' : ''} ${idx === presentedIndex ? 'presented' : ''}`;
}

function SongCards({ song, ...p }: { song: Song } & CardProps) {
  let running = 0;
  return (
    <>
      <div className="slide-nav-header">
        <h2 className="slide-nav-title">{song.title}</h2>
        <span className="slide-nav-meta text-muted text-sm">
          {song.sections.length} sections · {totalSlides(song.sections)} slides
          {!song.lineBreaksReviewed && <span className="needs-review"> · needs review</span>}
        </span>
      </div>
      <div className="slide-nav-body">
        {song.sections.map((section) => {
          const start = running;
          running += section.slides.length;
          return (
            <div key={section.id} className="nav-section">
              <div className="nav-section-label">[{section.label}]</div>
              <div className="nav-cards">
                {section.slides.map((slide, si) => {
                  const idx = start + si;
                  return (
                    <button key={slide.id} type="button" className={cls(idx, p)} onClick={() => p.onPresent(idx)}>
                      <Tags idx={idx} {...p} />
                      <div className="nav-card-index">{si + 1}</div>
                      <div className="nav-card-lines">
                        {slide.lines.length === 0 ? (
                          <span className="nav-empty">(empty)</span>
                        ) : (
                          slide.lines.map((l) => (
                            <div key={l.id} className="nav-line">
                              {l.text || '\u00A0'}
                            </div>
                          ))
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function ScriptureCards({ scripture, item, ...p }: { scripture: Scripture; item: PlaylistItem } & CardProps) {
  const { state } = usePresentation();
  const groups = scriptureSlides(scripture);
  const theme = resolveTheme(state.themes, state.settings, item);
  const canvas = canvasFor(state.settings);
  return (
    <>
      <div className="slide-nav-header">
        <h2 className="slide-nav-title">{scripture.reference}</h2>
        <span className="slide-nav-meta text-muted text-sm">
          {scripture.translation}
          {scripture.secondaryTranslation && ` + ${scripture.secondaryTranslation.code}`} · {scripture.verses.length} verses ·{' '}
          {groups.length} slide{groups.length > 1 ? 's' : ''} — shown exactly as they will appear
        </span>
      </div>
      <div className="slide-nav-body">
        <div className="nav-cards scripture-thumbs">
          {groups.map((_, gi) => (
            <button key={gi} type="button" className={`${cls(gi, p)} thumb-card`} onClick={() => p.onPresent(gi)}>
              <Tags idx={gi} {...p} />
              <div className="nav-card-index">{gi + 1}</div>
              <div className="render-thumb" style={{ aspectRatio: `${canvas.w} / ${canvas.h}` }}>
                <ScaledCanvas w={canvas.w} h={canvas.h}>
                  <SlideRenderer snap={scriptureSnapshot(scripture, gi, theme, state.settings, item)} mode="preview" />
                </ScaledCanvas>
              </div>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function Thumb({ mediaId, kind }: { mediaId?: string; kind: 'image' | 'video' }) {
  const { url, missing } = useMediaUrl(mediaId);
  if (missing) return <div className="thumb missing">missing</div>;
  if (!url) return <div className="thumb" />;
  return kind === 'image' ? (
    <img className="thumb checker" src={url} alt="" style={{ objectFit: 'contain' }} />
  ) : (
    <video className="thumb" src={url} muted preload="metadata" />
  );
}

function SlideshowCards({ item, ...p }: { item: PlaylistItem } & CardProps) {
  const ids = item.mediaIds ?? [];
  return (
    <>
      <div className="slide-nav-header">
        <h2 className="slide-nav-title">{item.title}</h2>
        <span className="slide-nav-meta text-muted text-sm">{ids.length} pictures</span>
      </div>
      <div className="slide-nav-body">
        <div className="nav-cards thumbs">
          {ids.map((id, i) => (
            <button key={id + i} type="button" className={`${cls(i, p)} thumb-card`} onClick={() => p.onPresent(i)}>
              <Tags idx={i} {...p} />
              <div className="nav-card-index">{i + 1}</div>
              <Thumb mediaId={id} kind="image" />
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function Generic({ item, note, ...p }: { item: PlaylistItem; note?: string } & CardProps) {
  return (
    <div className="generic-wrap">
      <button type="button" className={`generic-card ${p.presentedIndex === 0 ? 'presented' : ''} ${p.cursorIndex === 0 ? 'cursor' : ''} nav-card`} onClick={() => p.onPresent(0)}>
        {(item.type === 'image' || item.type === 'video') && item.mediaId && (
          <Thumb mediaId={item.mediaId} kind={item.type === 'image' ? 'image' : 'video'} />
        )}
        <div className="generic-type">{item.type === 'empty' ? 'blank' : item.type}</div>
        <div className="generic-title">{item.title}</div>
        <div className="hint">{note ?? 'Press Space (or click) to show on screen'}</div>
      </button>
    </div>
  );
}
