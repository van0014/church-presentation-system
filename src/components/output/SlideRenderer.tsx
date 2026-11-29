import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { LiveSnapshot, PlaylistItem, Theme } from '../../types';
import { FitText } from '../common/FitText';
import { mediaIdFromRef, useMediaUrl } from '../../utils/media';
import { getSlideAt } from '../../utils/songText';
import { scriptureSlides } from '../../utils/bible';
import './Output.css';

export type RenderMode = 'main' | 'stage' | 'preview';

export function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return `rgba(0,0,0,${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function boxStyle(theme: Theme): CSSProperties {
  return theme.textBoxEnabled
    ? {
        backgroundColor: hexToRgba(theme.textBoxColor, theme.textBoxOpacity),
        padding: theme.textBoxPadding,
        borderRadius: theme.textBoxBorderRadius,
      }
    : {};
}

function typeStyle(theme: Theme): CSSProperties {
  return {
    color: theme.textColor,
    fontFamily: theme.fontFamily,
    letterSpacing: theme.letterSpacing ? `${theme.letterSpacing}em` : undefined,
    wordSpacing: theme.wordSpacing ? `${theme.wordSpacing}em` : undefined,
    textShadow: theme.textShadow ? '0 2px 10px rgba(0,0,0,0.85), 0 0 2px rgba(0,0,0,0.9)' : undefined,
  };
}

const ALIGN: Record<Theme['lyricsPosition'], CSSProperties['justifyContent']> = {
  center: 'center',
  top: 'flex-start',
  'lower-third': 'flex-end',
  bottom: 'flex-end',
};

// ---------- Main / preview ----------

export function SlideRenderer({
  snap,
  mode,
}: {
  snap: LiveSnapshot;
  mode: Exclude<RenderMode, 'stage'>;
}) {
  const { theme, item, isBlack, isClear } = snap;
  // An item can bring its own background, or switch the picture off ('none')
  const override = item?.backgroundOverride;
  const bgRef = override === 'none' ? undefined : override?.startsWith('media:') ? override : theme.backgroundImage;
  const bg = useMediaUrl(mediaIdFromRef(bgRef));
  const dim = theme.backgroundDim ?? 0;
  return (
    <div className="slide-canvas" style={{ backgroundColor: theme.backgroundColor }}>
      {bg.url && (
        <>
          <img className="slide-bg" src={bg.url} alt="" style={{ objectFit: theme.backgroundFit ?? 'cover' }} />
          {dim > 0 && <div className="slide-dim" style={{ backgroundColor: `rgba(0,0,0,${dim})` }} />}
        </>
      )}
      {!isBlack && !isClear && item && <ItemView snap={snap} item={item} mode={mode} />}
      {!isBlack && snap.overlay && <OverlayLayer overlay={snap.overlay} canvas={snap.canvas} />}
      {isBlack && <div className="black-cover" />}
    </div>
  );
}

function ItemView({
  snap,
  item,
  mode,
}: {
  snap: LiveSnapshot;
  item: PlaylistItem;
  mode: Exclude<RenderMode, 'stage'>;
}) {
  switch (item.type) {
    case 'song':
      return snap.song ? <Lyrics snap={snap} /> : <Missing text={`Song not found: ${item.title}`} />;
    case 'scripture':
      return item.scripture ? <Scripture snap={snap} item={item} /> : null;
    case 'image':
      return <FullImage mediaId={item.mediaId} fit={item.imageFit} />;
    case 'slideshow':
      return <FullImage mediaId={item.mediaIds?.[snap.slideIndex]} fit={item.imageFit} />;
    case 'video':
      return <VideoView snap={snap} item={item} muted={mode === 'preview'} />;
    case 'youtube':
      return <YouTubeView snap={snap} item={item} preview={mode === 'preview'} />;
    default:
      return null;
  }
}

function Missing({ text }: { text: string }) {
  return <div className="media-missing">{text}</div>;
}

// ---------- Lyrics ----------

function Lyrics({ snap }: { snap: LiveSnapshot }) {
  const { song, theme, slideIndex, showTranslation } = snap;
  if (!song) return null;
  const here = getSlideAt(song.sections, slideIndex);
  const tr = showTranslation ? song.translations[0] : undefined;
  const trSlide = tr ? getSlideAt(tr.sections, slideIndex) : null;
  if (!here) return null;

  const lines = here.slide.lines.map((l) => l.text);
  const trLines = trSlide && tr?.displayMode === 'block' ? trSlide.slide.lines.map((l) => l.text) : [];
  const key = lines.join('\n') + '||' + trLines.join('\n');

  return (
    <div className="slide-fill" style={{ justifyContent: ALIGN[theme.lyricsPosition] }}>
      <FitText
        base={theme.fontSizeBase}
        maxHeight={snap.canvas.h - 180}
        contentKey={key + theme.fontFamily + snap.canvas.w}
        className="lyrics-box"
        style={{ ...typeStyle(theme), ...boxStyle(theme), maxWidth: snap.canvas.w - 220 }}
      >
        {lines.map((t, i) => (
          <div key={i} className="lyric-line">
            {t || '\u00A0'}
          </div>
        ))}
        {trLines.length > 0 && (
          <div className="translation-lines" style={{ color: theme.secondaryTextColor }}>
            {trLines.map((t, i) => (
              <div key={i} className="lyric-line">
                {t || '\u00A0'}
              </div>
            ))}
          </div>
        )}
      </FitText>
    </div>
  );
}

// ---------- Scripture ----------

function Scripture({ snap, item }: { snap: LiveSnapshot; item: PlaylistItem }) {
  const s = item.scripture!;
  const { theme, slideIndex } = snap;
  const groups = scriptureSlides(s);
  const idxs = groups[slideIndex] ?? groups[groups.length - 1] ?? [];
  const sec = s.secondaryTranslation;
  const side = theme.scriptureLayout === 'side-by-side' && !!sec;
  const first = s.verses[idxs[0]]?.number;
  const last = s.verses[idxs[idxs.length - 1]]?.number;
  const refText =
    s.reference.includes(':') || first === undefined
      ? s.reference
      : `${s.reference}:${first}${last !== first ? `-${last}` : ''}`;
  const key = idxs.map((i) => s.verses[i].text + (sec?.verses[i]?.text ?? '')).join('|');

  const Verses = ({ verses }: { verses: { number: number; text: string }[] }) => (
    <>
      {verses.map((v) => (
        <p key={v.number} className="verse">
          <sup className="verse-num">{v.number}</sup> {v.text}
        </p>
      ))}
    </>
  );

  return (
    <div className="slide-fill" style={{ justifyContent: ALIGN[theme.lyricsPosition] }}>
      <FitText
        base={theme.fontSizeBase * 0.85}
        maxHeight={snap.canvas.h - 180}
        contentKey={key + side + theme.fontFamily + snap.canvas.w}
        className={`scripture-box ${side ? 'side' : ''}`}
        style={{ ...typeStyle(theme), ...boxStyle(theme), maxWidth: snap.canvas.w - 220 }}
      >
        <div className="scripture-col">
          <Verses verses={idxs.map((i) => s.verses[i])} />
        </div>
        {sec && (
          <div className="scripture-col secondary" style={{ color: theme.secondaryTextColor }}>
            <Verses verses={idxs.map((i) => sec.verses[i]).filter((v) => v && v.text)} />
          </div>
        )}
        <div className="scripture-ref" style={{ color: theme.secondaryTextColor }}>
          {refText} · {s.translation}
          {sec ? ` / ${sec.code}` : ''}
        </div>
      </FitText>
    </div>
  );
}

// ---------- Media ----------

/**
 * Pictures are drawn over the background, never over a forced black box — so transparent
 * PNG/WebP/GIF/SVG areas (and the bars around a "fit" picture) show the theme background.
 * Give the item "no background picture" for plain black bars.
 */
function FullImage({ mediaId, fit }: { mediaId?: string; fit?: 'contain' | 'cover' }) {
  const { url, missing } = useMediaUrl(mediaId);
  if (missing || !mediaId) return <Missing text="Image not found on this computer" />;
  return url ? <img className="media-img" src={url} alt="" style={{ objectFit: fit ?? 'contain' }} /> : null;
}

const OVERLAY_MARGIN = 0.03;

/** A transparent PNG (logo, QR code, lower third…) on top of whatever is live. */
function OverlayLayer({
  overlay,
  canvas,
}: {
  overlay: NonNullable<LiveSnapshot['overlay']>;
  canvas: { w: number; h: number };
}) {
  const { url } = useMediaUrl(overlay.mediaId);
  if (!url) return null;
  const m = Math.round(canvas.w * OVERLAY_MARGIN);
  const pos = overlay.position;
  const style: CSSProperties = { opacity: overlay.opacity };

  if (pos === 'full') {
    Object.assign(style, { inset: 0, width: '100%', height: '100%', objectFit: 'contain' });
  } else {
    style.width = Math.round((canvas.w * overlay.size) / 100);
    style.maxHeight = canvas.h - m * 2;
    style.objectFit = 'contain';
    if (pos.includes('left')) style.left = m;
    else if (pos.includes('right')) style.right = m;
    else style.left = '50%';
    if (pos.startsWith('top')) style.top = m;
    else if (pos.startsWith('bottom')) style.bottom = m;
    else style.top = '50%';
    const tx = pos.includes('left') || pos.includes('right') ? 0 : -50;
    const ty = pos.startsWith('top') || pos.startsWith('bottom') ? 0 : -50;
    if (tx || ty) style.transform = `translate(${tx}%, ${ty}%)`;
  }
  return <img className="overlay-img" src={url} alt="" style={style} />;
}

function VideoView({
  snap,
  item,
  muted,
}: {
  snap: LiveSnapshot;
  item: PlaylistItem;
  muted: boolean;
}) {
  const { url, missing } = useMediaUrl(item.mediaId);
  const ref = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);

  const play = () => {
    const v = ref.current;
    if (!v) return;
    v.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
  };

  useEffect(() => {
    const v = ref.current;
    if (!v || !url) return;
    if (snap.videoPlaying) play();
    else v.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap.videoPlaying, url]);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.currentTime = 0;
    if (snap.videoPlaying) play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap.videoNonce]);

  if (missing || !item.mediaId) return <Missing text="Video not found on this computer" />;
  return (
    <>
      {url && (
        <video
          ref={ref}
          className="media-full"
          src={url}
          muted={muted}
          loop={item.loop}
          playsInline
        />
      )}
      {blocked && !muted && (
        <button className="sound-blocked" onClick={play}>
          Click once to allow video sound
        </button>
      )}
    </>
  );
}

function useOnline(): boolean {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const a = () => setOn(true);
    const b = () => setOn(false);
    window.addEventListener('online', a);
    window.addEventListener('offline', b);
    return () => {
      window.removeEventListener('online', a);
      window.removeEventListener('offline', b);
    };
  }, []);
  return on;
}

function YouTubeView({
  snap,
  item,
  preview,
}: {
  snap: LiveSnapshot;
  item: PlaylistItem;
  preview: boolean;
}) {
  const online = useOnline();
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (preview) return;
    frame.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func: snap.videoPlaying ? 'playVideo' : 'pauseVideo', args: [] }),
      '*'
    );
  }, [snap.videoPlaying, preview]);

  if (!item.youtubeId) return <Missing text="No YouTube video set" />;
  if (preview) return <Missing text={`▶ YouTube — ${item.title}`} />;
  if (!online) return <Missing text="YouTube needs internet — no connection right now" />;
  const src =
    `https://www.youtube-nocookie.com/embed/${item.youtubeId}` +
    `?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`;
  return (
    <iframe
      key={snap.videoNonce}
      ref={frame}
      className="media-full yt"
      src={src}
      title={item.title}
      allow="autoplay; encrypted-media; fullscreen"
      allowFullScreen
    />
  );
}

// ---------- Stage monitor ----------

/**
 * Stage monitor: clock first, then the current slide filling the remaining space with the
 * author's line breaks kept if at all possible (text shrinks before it wraps), then "next".
 * Has its own canvas shape and type settings, independent of Main.
 */
export function StageView({ snap, clock }: { snap: LiveSnapshot; clock: string }) {
  const { item, song, slideIndex, isBlack, isClear, next, position, stage } = snap;
  const { w, h } = snap.stageCanvas;

  let lines: string[] = [];
  if (item?.type === 'song' && song) {
    lines = getSlideAt(song.sections, slideIndex)?.slide.lines.map((l) => l.text) ?? [];
  } else if (item?.type === 'scripture' && item.scripture) {
    const g = scriptureSlides(item.scripture)[slideIndex] ?? [];
    lines = g.map((i) => `${item.scripture!.verses[i].number} ${item.scripture!.verses[i].text}`);
  } else if (item) {
    lines = [item.title];
  }
  const key = lines.join('\n') + `|${w}x${h}|${stage.fontSize}|${stage.fontFamily}|${stage.wordSpacing}|${stage.letterSpacing}`;

  const topH = Math.round(h * 0.14);
  const nextH = stage.showNext ? Math.round(h * 0.2) : 0;
  const padX = Math.round(w * 0.04);
  const mainMaxH = h - topH - nextH - 48;
  const mainMaxW = w - padX * 2;

  const typo: CSSProperties = {
    fontFamily: stage.fontFamily,
    wordSpacing: stage.wordSpacing ? `${stage.wordSpacing}em` : undefined,
    letterSpacing: stage.letterSpacing ? `${stage.letterSpacing}em` : undefined,
  };

  return (
    <div className="stage-canvas" style={typo}>
      <div className="stage-top" style={{ height: topH, padding: `0 ${padX}px` }}>
        <div className="stage-clock" style={{ fontSize: Math.round(topH * 0.62) }}>
          {clock}
        </div>
        <div className="stage-title" style={{ fontSize: Math.round(topH * 0.3) }}>
          {item?.title ?? '—'}
          {position && <span className="stage-pos"> · {position}</span>}
        </div>
        <div className="stage-flags">
          {isBlack && <span className="flag black">SCREEN BLACK</span>}
          {isClear && !isBlack && <span className="flag clear">SCREEN CLEAR</span>}
        </div>
      </div>
      <div className="stage-main" style={{ padding: `12px ${padX}px` }}>
        <FitText
          base={stage.fontSize}
          maxHeight={mainMaxH}
          maxWidth={mainMaxW}
          preferNoWrap
          minRatio={0.55}
          contentKey={key}
          className="stage-text"
          style={{ maxWidth: mainMaxW }}
        >
          {lines.map((t, i) => (
            <div key={i} className="lyric-line">
              {t || '\u00A0'}
            </div>
          ))}
        </FitText>
      </div>
      {stage.showNext && (
        <div className="stage-next" style={{ height: nextH, padding: `8px ${padX}px` }}>
          <div className="stage-next-label">NEXT</div>
          {next?.kind === 'slide' && (
            <FitText
              base={Math.round(stage.fontSize * 0.5)}
              maxHeight={nextH - 44}
              maxWidth={mainMaxW}
              preferNoWrap
              minRatio={0.6}
              contentKey={next.lines.join('\n') + key}
              className="stage-next-text"
              style={{ maxWidth: mainMaxW }}
            >
              {next.lines.map((t, i) => (
                <div key={i} className="lyric-line">
                  {t}
                </div>
              ))}
            </FitText>
          )}
          {next?.kind === 'item' && <div className="stage-next-item">{next.title}</div>}
          {!next && <div className="stage-next-item dim">— end —</div>}
        </div>
      )}
    </div>
  );
}
