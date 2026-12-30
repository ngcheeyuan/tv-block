// Pure functions: no TV or YouTube globals, so test/channelFilter.test.mjs runs them in Node.
// A channel is { id, name }. Search results carry only the name, so either may be missing.

const text = (t) => t?.simpleText ?? t?.content ?? (t?.runs || []).map((r) => r.text).join('');
// YouTube's own topic channels are called "Music - Topic", while their row is headed "Music".
const clean = (s) => (s || '').trim().toLowerCase().replace(/ - topic$/, '');

// Videos linked in a description sit inside a sectionRenderer.
const unwrap = (item) => item?.sectionRenderer || item;

export function channelOf(entry) {
  const item = unwrap(entry);
  const tile = item?.tileRenderer;
  if (tile) {
    const metadata = tile.metadata?.tileMetadataRenderer;
    if (tile.contentType === 'TILE_CONTENT_TYPE_CHANNEL') return { id: tile.contentId, name: text(metadata?.title) };
    const byline = metadata?.lines?.[0]?.lineRenderer?.items?.[0]?.lineItemRenderer?.text;
    return { id: byline?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId, name: text(byline) };
  }
  const lockup = item?.lockupViewModel;
  if (lockup) {
    const metadata = lockup.metadata?.lockupMetadataViewModel;
    if (lockup.contentType === 'LOCKUP_CONTENT_TYPE_CHANNEL') return { id: lockup.contentId, name: text(metadata?.title) };
    const part = metadata?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text;
    return { id: undefined, name: text(part) };
  }
  return null;
}

// The channel or topic a whole row is headed with.
export function rowOf(entry) {
  const shelf = entry?.shelfRenderer;
  const header = shelf?.headerRenderer?.shelfHeaderRenderer;
  const avatar = header?.avatarLockup?.avatarLockupRenderer;
  const title = avatar?.title || header?.title || shelf?.title;
  const name = text(title);
  if (!name) return null;
  const endpoint = title.runs?.[0]?.navigationEndpoint || shelf.endpoint;
  const id = endpoint?.browseEndpoint?.browseId;
  return { id: /^UC/.test(id) ? id : undefined, name, hasAvatar: !!avatar };
}

function isRowBlocked(row, blocked) {
  return blocked.some((b) => (b.id && b.id === row.id) || (!!clean(b.name) && clean(b.name) === clean(row.name)));
}

export function isShort(entry) {
  const item = unwrap(entry);
  const tile = item?.tileRenderer;
  const lockup = item?.lockupViewModel;
  return /_SHORTS?$/.test(lockup?.contentType || tile?.tvhtml5ShelfRendererType || tile?.contentType || '')
    || item?.shelfRenderer?.tvhtml5ShelfRendererType === 'TVHTML5_SHELF_RENDERER_TYPE_SHORTS'
    || !!tile?.onSelectCommand?.reelWatchEndpoint
    || !!lockup?.rendererContext?.commandContext?.onTap?.innertubeCommand?.reelWatchEndpoint;
}

// Joint videos list their channels as "A and B" or "A, B and C", so the name may be one part of the line.
// ponytail: blocking "Tom" also hides a channel called "Tom and Jerry" where YouTube sends no channel ID.
function namesChannel(line, name) {
  // The plain substring check comes first: this runs for every blocked name on every tile.
  if (!clean(name) || !clean(line).includes(clean(name))) return false;
  const escaped = clean(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|, | and | & )${escaped}($|, | and | & )`).test(clean(line));
}

// Channel IDs from a published list, filled in by the app. Matched by ID only: its 94,000 names would hit normal channels.
export const listedChannels = new Set();

export const isShortsCompilation = (title) => /#shorts?\b/i.test(title || '')
  || (/compilation/i.test(title || '') && /\b(shorts|tik ?toks?|reels)\b/i.test(title));

const titleOf = (entry) => {
  const item = unwrap(entry);
  return text(item?.tileRenderer?.metadata?.tileMetadataRenderer?.title
    || item?.lockupViewModel?.metadata?.lockupMetadataViewModel?.title);
};

export function isBlocked(channel, blocked) {
  if (!channel) return false;
  return listedChannels.has(channel.id) || blocked.some((b) => (b.id && channel.id)
    ? b.id === channel.id
    : namesChannel(channel.name, b.name));
}

// The channel whose own page this response is, if it is one. Its videos do not name their channel.
export function pageChannel(response) {
  for (const service of response?.responseContext?.serviceTrackingParams || []) {
    for (const param of service.params || []) {
      if (param.key === 'browse_id' && /^UC/.test(param.value)) return { id: param.value };
    }
  }
  return null;
}

// Autoplay and the Next button keep their video outside the lists. Without them the video just ends.
export function dropBlockedAutoplay(response, blocked) {
  const results = response?.contents?.singleColumnWatchNextResults;
  const overlay = response?.playerOverlays?.playerOverlayRenderer;
  const bylines = (results?.autoplay?.autoplay?.sets || [])
    .map((set) => set.nextVideoRenderer?.maybeHistoryEndpointRenderer?.item?.previewButtonRenderer?.byline)
    .concat([overlay?.autoplay?.playerOverlayAutoplayRenderer?.byline]);
  if (!bylines.some((byline) => isBlocked({ name: text(byline) }, blocked))) return;
  if (results) delete results.autoplay;
  if (overlay) delete overlay.autoplay;
}

// Removes Shorts and blocked channels' items from every list in the response, in place.
// Calls onDrop for each blocked channel's item it removes and onKeep for the items it leaves.
export function filterBlocked(node, blocked, page, onKeep, onDrop) {
  if (!node || typeof node !== 'object') return;
  if (!Array.isArray(node)) {
    for (const key of Object.keys(node)) filterBlocked(node[key], blocked, page, onKeep, onDrop);
    return;
  }
  for (let i = node.length - 1; i >= 0; i--) {
    if (isShort(node[i]) || isShortsCompilation(titleOf(node[i]))) {
      node.splice(i, 1);
      continue;
    }
    const channel = channelOf(node[i]);
    if (channel) {
      const known = channel.id || clean(channel.name) ? channel : page;
      if (isBlocked(known, blocked)) {
        const [item] = node.splice(i, 1);
        if (onDrop) onDrop(unwrap(item), known);
      } else if (onKeep) onKeep(unwrap(node[i]));
      continue;
    }
    const row = rowOf(node[i]);
    const before = node[i]?.shelfRenderer?.content?.horizontalListRenderer?.items?.length;
    filterBlocked(node[i], blocked, page, row && onKeep ? (item) => onKeep(item, row) : onKeep, onDrop);
    const emptied = before && !node[i].shelfRenderer.content.horizontalListRenderer.items.length;
    if (emptied || (row && isRowBlocked(row, blocked))) node.splice(i, 1);
  }
}
