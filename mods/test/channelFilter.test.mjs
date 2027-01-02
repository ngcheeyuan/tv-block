import test from 'node:test';
import { addPreset, validChannels } from '../utils/presetBlocks.js';
import assert from 'node:assert/strict';
import { dropBlockedAutoplay, filterBlocked, isBlocked, pageChannel, listedChannels } from '../utils/channelFilter.js';

const BAD = { id: 'UCbad', name: 'Bad Channel' };
const tile = (contentId, name, id) => ({ tileRenderer: { contentId, contentType: 'TILE_CONTENT_TYPE_VIDEO', metadata: { tileMetadataRenderer: { lines: [{ lineRenderer: { items: [{ lineItemRenderer: { text: { runs: [{ text: name, navigationEndpoint: { browseEndpoint: { browseId: id } } }] } } }] } }] } } } });
const lockup = (contentId, name, kind) => ({ lockupViewModel: { contentId, contentType: 'LOCKUP_CONTENT_TYPE_' + kind, metadata: { lockupMetadataViewModel: { title: { content: name }, metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: name } }] }] } } } } } });
const shelf = (items) => ({ shelfRenderer: { content: { horizontalListRenderer: { items } } } });
const ids = (response) => JSON.stringify(response).match(/"contentId":"[^"]+"/g)?.map((m) => m.slice(13, -1)) || [];

test('removes the channel from tiles, search videos, Shorts and channel results', () => {
  const response = { contents: [shelf([tile('v1', 'Bad Channel', 'UCbad'), tile('v2', 'Good', 'UCgood')]),
    shelf([lockup('v3', ' bad channel ', 'VIDEO'), lockup('v4', 'Bad Channel', 'SHORT'), lockup('UCbad', 'Bad Channel', 'CHANNEL'), lockup('v5', 'Good', 'VIDEO')])] };
  filterBlocked(response, [BAD]);
  assert.deepEqual(ids(response), ['v2', 'v5']);
});

test('removes every Short, whoever made it, and Shorts rows', () => {
  const reel = tile('s2', 'Good', 'UCgood');
  reel.tileRenderer.onSelectCommand = { reelWatchEndpoint: {} };
  const row = shelf([tile('s3', 'Good', 'UCgood')]);
  row.shelfRenderer.tvhtml5ShelfRendererType = 'TVHTML5_SHELF_RENDERER_TYPE_SHORTS';
  const response = { contents: [shelf([lockup('s1', 'Good', 'SHORT'), reel, tile('v1', 'Good', 'UCgood')]), row] };
  filterBlocked(response, []);
  assert.deepEqual(ids(response), ['v1']);
});

test('removes videos linked in a description', () => {
  const response = { segments: [{ sectionRenderer: lockup('v1', 'Bad Channel', 'VIDEO') }, { sectionRenderer: lockup('v2', 'Good', 'VIDEO') }] };
  filterBlocked(response, [BAD]);
  assert.deepEqual(ids(response), ['v2']);
});

test('drops autoplay only when the next video is from a blocked channel', () => {
  const watch = (name) => ({ contents: { singleColumnWatchNextResults: { autoplay: { autoplay: { sets: [{ nextVideoRenderer: { maybeHistoryEndpointRenderer: { item: { previewButtonRenderer: { byline: { simpleText: name } } } } } }] } } } },
    playerOverlays: { playerOverlayRenderer: { autoplay: { playerOverlayAutoplayRenderer: { byline: { simpleText: name } } } } } });
  const bad = watch('Bad Channel');
  const good = watch('Good');
  dropBlockedAutoplay(bad, [BAD]);
  dropBlockedAutoplay(good, [BAD]);
  assert.equal(JSON.stringify(bad).includes('Bad Channel'), false);
  assert.deepEqual(good, watch('Good'));
});

test('finds a blocked name inside a joint video, but not inside a longer name', () => {
  const hit = (line, name = 'Bad (TV)') => isBlocked({ name: line }, [{ id: 'UCbad', name }]);
  assert.deepEqual(['Bad (TV) and Good', 'Good and bad (tv)', 'Good, Bad (TV) and 2 more', 'Good & Bad (TV)'].map((l) => hit(l)), [true, true, true, true]);
  assert.deepEqual([hit('Bad (TV) Clips'), hit('Not Bad (TV)'), hit('Karl Jobst', 'Karl'), hit('Bad TV')], [false, false, false, false]);
});

test('removes a blocked topic row and tells the menu which row a video is in', () => {
  const row = (name, id, items) => ({ shelfRenderer: { headerRenderer: { shelfHeaderRenderer: { avatarLockup: { avatarLockupRenderer: { title: { runs: [{ text: name, navigationEndpoint: { browseEndpoint: { browseId: id } } }] } } } } }, content: { horizontalListRenderer: { items } } } });
  const make = () => ({ contents: [row('Strategy video games', 'UCtopic', [tile('v1', 'A', 'UCa')]), row('Strategy', 'UCother', [tile('v2', 'B', 'UCb')])] });
  for (const blocked of [{ id: 'UCtopic', name: 'x' }, { name: 'Strategy video games' }, { name: 'Strategy video games - Topic' }]) {
    const response = make();
    const seen = [];
    filterBlocked(response, [blocked], null, (item, r) => seen.push(r.name));
    assert.deepEqual([ids(response), seen.includes('Strategy')], [['v2'], true]);
  }
});

test('reports the videos it drops for a blocked channel, also inside a blocked row', () => {
  const row = shelf([tile('v1', 'Bad Channel', 'UCbad'), tile('v2', 'Good', 'UCgood')]);
  row.shelfRenderer.title = { simpleText: 'Bad Channel' };
  const response = { contents: [row, shelf([lockup('s1', 'Bad Channel', 'SHORT'), tile('v3', 'Bad Channel', 'UCbad')])] };
  const dropped = [];
  filterBlocked(response, [BAD], null, null, (item) => dropped.push(item.tileRenderer.contentId));
  assert.deepEqual([ids(response), dropped.sort()], [[], ['v1', 'v3']]);
});

test('removes listed channels by ID only, and Shorts compilations by title', () => {
  const titled = (id, title) => { const t = tile(id, 'Someone', 'UCx'); t.tileRenderer.metadata.tileMetadataRenderer.title = { simpleText: title }; return t; };
  listedChannels.add('UClisted');
  const response = { contents: [shelf([tile('v1', 'Slop', 'UClisted'), tile('v2', 'Slop', 'UCother'), titled('v3', 'Funny TikTok Compilation'), titled('v4', 'lol #shorts'), titled('v5', 'Guitar compilation')])] };
  filterBlocked(response, []);
  listedChannels.clear();
  assert.deepEqual(ids(response), ['v2', 'v5']);
});

test('adds each preset channel once, so an unblocked one stays unblocked', () => {
  const preset = [{ id: 'UC1', name: 'One' }, { id: 'UC2', name: 'Two' }];
  const first = addPreset([{ id: 'UC2', name: 'Two', told: true }], [], preset);
  assert.deepEqual([first.blocked.map((c) => c.name), first.blocked[0].told, first.seeded], [['Two', 'One'], true, ['UC1', 'UC2']]);
  assert.deepEqual(addPreset([], first.seeded, preset).blocked, []);
});

test('the channel ID decides when both sides have one', () => {
  assert.equal(isBlocked({ id: 'UCbad', name: 'Renamed' }, [BAD]), true);
  assert.equal(isBlocked({ id: 'UCother', name: 'Bad Channel' }, [BAD]), false);
  assert.equal(isBlocked({ id: 'UCx', name: '' }, [{ id: 'UCbad', name: '' }]), false);
  assert.equal(isBlocked({ name: '' }, [{ name: '' }]), false);
});

test('drops a row left empty and keeps rows that were already empty', () => {
  const response = { contents: [shelf([tile('v1', 'Bad Channel', 'UCbad')]), shelf([])] };
  filterBlocked(response, [BAD]);
  assert.equal(response.contents.length, 1);
});

test('empties the blocked channel page, whose videos do not name the channel', () => {
  const page = (id) => ({ responseContext: { serviceTrackingParams: [{ params: [{ key: 'browse_id', value: id }] }] }, contents: [shelf([tile('v1', '')])] });
  const bad = page('UCbad');
  const good = page('UCgood');
  filterBlocked(bad, [BAD], pageChannel(bad));
  filterBlocked(good, [BAD], pageChannel(good));
  assert.deepEqual([ids(bad), ids(good)], [[], ['v1']]);
});

test('takes only well-formed channels from the published list', () => {
  const good = { id: 'UCyagEfIN1okQ-s996XAqCFQ', name: 'Zhong' };
  assert.deepEqual(validChannels([{ ...good, extra: 1 }, { id: 'UCshort', name: 'x' }, { id: good.id }, { id: good.id, name: ' ' }, null]), [good]);
  assert.deepEqual(validChannels({ message: 'Not Found' }), []);
});
