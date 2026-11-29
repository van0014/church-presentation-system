import type { AppSettings, PlaylistItem } from '../types';

/**
 * Fire external cues when an item goes live (Stream Deck via Companion/HTTP,
 * lighting, CaptionKit...). Browsers can't talk to a Stream Deck directly, but
 * Companion (or any bridge) exposes plain HTTP URLs, so we simply call one.
 * Calls are no-cors "fire and forget" so a local bridge needs no CORS setup.
 *
 * Inbound control works the other way round: map Stream Deck buttons to the
 * normal keyboard shortcuts (Space, arrows, B, C, PageUp/PageDown).
 */
export function fireCues(item: PlaylistItem | null, settings: AppSettings): string[] {
  if (!item?.cues) return [];
  const fired: string[] = [];
  const names: string[] = [];
  if (item.cues.streamDeckAction) names.push(item.cues.streamDeckAction);
  if (item.cues.startCaptions) names.push('captions/start');
  if (item.cues.lightingScene) names.push(`lights/${item.cues.lightingScene}`);
  const tpl = settings.cueWebhookUrl?.trim();
  if (!tpl) return names.map((n) => `${n} (no webhook set)`);
  for (const action of names) {
    const url = tpl
      .replaceAll('{action}', encodeURIComponent(action))
      .replaceAll('{title}', encodeURIComponent(item.title));
    fetch(url, { mode: 'no-cors' }).catch(() => {});
    fired.push(action);
  }
  return fired;
}
