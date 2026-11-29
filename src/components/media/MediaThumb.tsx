import { useMediaUrl } from '../../utils/media';

/** Thumbnail on a checkerboard so transparent PNGs are recognisable as transparent. */
export function MediaThumb({ id, kind, className = 'ml-thumb' }: { id?: string; kind: 'image' | 'video'; className?: string }) {
  const { url, missing } = useMediaUrl(id);
  if (missing) return <div className={`${className} checker missing`}>missing</div>;
  if (!url) return <div className={`${className} checker`} />;
  return kind === 'image' ? (
    <img className={`${className} checker`} src={url} alt="" style={{ objectFit: 'contain' }} />
  ) : (
    <video className={className} src={url} muted preload="metadata" />
  );
}
