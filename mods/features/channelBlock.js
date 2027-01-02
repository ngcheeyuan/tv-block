import { configRead, configWrite } from '../config.js';
import resolveCommand from '../resolveCommand.js';
import { showToast, showModal, buttonItem, overlayPanelItemListRenderer, MenuServiceItemRenderer } from '../ui/ytUI.js';
import { getVideoChannel, getFeedbackPanelTokens, sendFeedbackToken, findFeedbackToken } from '../utils/innerTubeCalls.js';
import { dropBlockedAutoplay, filterBlocked, isBlocked, isShortsCompilation, listedChannels, pageChannel } from '../utils/channelFilter.js';
import { addPreset, validChannels } from '../utils/presetBlocks.js';

const PIN_LENGTH = 4;
const TITLE = 'Channel blocker';
let digits = '';

// AiSList (CC BY-NC 4.0): channels its community says mainly publish AI-made videos, AI voices included.
const AI_LIST = 'https://raw.githubusercontent.com/Override92/AiSList/main/AiSList/aislist_blocklist_channelids.txt';
const AI_LIST_NAME = 'the AI channel list';
let filtered = false;

// Channels found by the nightly search job. Like the preset, each is added once, so an unblocked channel stays unblocked.
const NIGHTLY_LIST = 'https://raw.githubusercontent.com/ngcheeyuan/tv-block/blocklist/blocked.json';

// Returns whether any channel was new.
function addToBlocked(channels) {
  const seeded = configRead('seededChannels');
  const added = addPreset(configRead('blockedChannels'), seeded, channels);
  if (added.seeded.length === seeded.length) return false;
  configWrite('blockedChannels', added.blocked);
  configWrite('seededChannels', added.seeded);
  return true;
}
addToBlocked();

function loadNightlyList() {
  fetch(NIGHTLY_LIST).then((response) => (response.ok ? response.json() : Promise.reject(new Error(response.status))))
    .then((list) => {
      // A home page that arrived before the list did is fetched once more.
      if (addToBlocked(validChannels(list)) && filtered && isHome()) resolveCommand({ signalAction: { signal: 'SOFT_RELOAD_PAGE' } });
    })
    .catch((e) => console.error('Nightly block list not loaded:', e));
}
setTimeout(loadNightlyList);

function loadAiList() {
  if (!configRead('blockAiChannels')) return listedChannels.clear();
  fetch(AI_LIST).then((response) => (response.ok ? response.text() : Promise.reject(new Error(response.status))))
    .then((list) => {
      for (const id of list.match(/^UC[\w-]{22}/gm) || []) listedChannels.add(id);
      // A home page that arrived before the list did is fetched once more.
      if (filtered && isHome()) resolveCommand({ signalAction: { signal: 'SOFT_RELOAD_PAGE' } });
    })
    .catch((e) => console.error('AI channel list not loaded:', e));
}
setTimeout(loadAiList);

export function blockChannels(response) {
  if (!response || !(response.contents || response.continuationContents || response.onResponseReceivedActions)) return;
  const blocked = configRead('blockedChannels');
  filtered = true;
  dropBlockedAutoplay(response, blocked);
  // YouTube is only told about channels you blocked yourself, never about ones from the list.
  filterBlocked(response, blocked, pageChannel(response), addBlockButton,
    (item, channel) => listedChannels.has(channel.id) || tellYouTubeLater(item, channel));
}

// Rows on the home page and rows headed by a channel or topic can be blocked whole. Not the main row.
function canBlockRow(row) {
  if (!row || /^recommended$/i.test(row.name)) return false;
  return row.hasAvatar || isHome();
}

const isHome = () => /^(#\/?(\?.*)?)?$/.test(location.hash);

// What YouTube's own "Not interested" and "Don't recommend channel" buttons would send for this video.
// Home page only: the same menu on the History page removes videos from the history instead.
function feedbackOf(item) {
  if (!isHome()) return null;
  const command = item.tileRenderer ? item.tileRenderer.onLongPressCommand
    : item.lockupViewModel?.rendererContext?.commandContext?.onLongPress?.innertubeCommand;
  const panel = command?.showEngagementPanelEndpoint;
  if (panel?.identifier?.tag && panel.globalConfiguration?.params) {
    return { panelId: panel.identifier.tag, params: panel.globalConfiguration.params };
  }
  const tokens = [];
  for (const entry of command?.showMenuCommand?.menu?.menuRenderer?.items || []) {
    const button = entry.menuServiceItemRenderer || entry.menuNavigationItemRenderer;
    const endpoint = button?.serviceEndpoint || button?.navigationEndpoint;
    if (endpoint?.customAction?.action === 'DONT_RECOMMEND_CHANNEL') return endpoint.customAction.parameters;
    const label = button?.text?.simpleText || (button?.text?.runs || []).map((run) => run.text).join('');
    if (/not interested|don.t recommend/i.test(label)) tokens.push(findFeedbackToken(endpoint));
  }
  return tokens.some(Boolean) ? { tokens: tokens.filter(Boolean) } : null;
}

// Resolves to true only when YouTube says it processed the feedback.
async function tellYouTube(feedback, channel) {
  if (!feedback) return false;
  const tokens = feedback.tokens || (await getFeedbackPanelTokens(feedback.panelId, feedback.params)).slice(0, 2);
  let processed = tokens.length > 0;
  for (const token of tokens) {
    const response = await sendFeedbackToken(token);
    processed = processed && !!response?.feedbackResponses?.[0]?.isProcessed;
  }
  if (processed) {
    configWrite('blockedChannels', configRead('blockedChannels').map((b) => (isBlocked(channel, [b]) ? { ...b, told: true } : b)));
  }
  return processed;
}

// Channels blocked earlier: tell YouTube each time it still recommends one, one video at a time.
// ponytail: at most 20 videos per launch, so a full feed does not send a burst of requests.
const TOLD_PER_LAUNCH = 20;
const toldVideos = [];
let telling = Promise.resolve();
function tellYouTubeLater(item, channel) {
  const feedback = feedbackOf(item);
  const id = (item.tileRenderer || item.lockupViewModel).contentId;
  if (!feedback || toldVideos.includes(id) || toldVideos.length >= TOLD_PER_LAUNCH) return;
  toldVideos.push(id);
  telling = telling
    .then(() => new Promise((resolve) => setTimeout(resolve, 1500)))
    .then(() => tellYouTube(feedback, channel))
    .catch((e) => console.error('Channel feedback failed:', e));
}

function menuButton(label, parameters) {
  return MenuServiceItemRenderer(label, {
    clickTrackingParams: null,
    playlistEditEndpoint: { customAction: { action: 'BLOCK_CHANNEL', parameters } }
  });
}

function addBlockButton(item, row) {
  const tile = item.tileRenderer;
  const lockup = item.lockupViewModel;
  if (!/_(VIDEO|CHANNEL)$/.test((tile || lockup).contentType || '')) return;
  const isChannel = /_CHANNEL$/.test((tile || lockup).contentType);
  const id = (tile || lockup).contentId;
  if (!id) return;
  const title = tile ? tile.metadata?.tileMetadataRenderer?.title?.simpleText : lockup.metadata?.lockupMetadataViewModel?.title?.content;
  const buttons = [menuButton('Block channel', isChannel ? { channel: { id, name: title } } : { videoId: id, feedback: feedbackOf(item) })];
  if (canBlockRow(row)) buttons.push(menuButton(`Block whole row: ${row.name}`, { channel: { id: row.id, name: row.name } }));

  const context = lockup && ((lockup.rendererContext = lockup.rendererContext || {}).commandContext = lockup.rendererContext.commandContext || {});
  const command = tile ? tile.onLongPressCommand : context.onLongPress?.innertubeCommand;
  const items = command?.showMenuCommand?.menu?.menuRenderer?.items;
  if (items) {
    items.splice(1, 0, ...buttons);
    return;
  }
  const menu = {
    clickTrackingParams: null,
    showMenuCommand: {
      contentId: id,
      title: { simpleText: title || '' },
      menu: { menuRenderer: { items: buttons, trackingParams: null } }
    }
  };
  if (tile) tile.onLongPressCommand = menu;
  else context.onLongPress = { innertubeCommand: menu };
}

// Nothing reloads after a block. What is already on screen is faded out, and pages loaded from then on leave it out.
// ponytail: checks every tile twice a second once a block or unblock has happened; a MutationObserver if TVs lag.
const FADED = '0.07';
const FADE_EVERY_MS = 500;
let fading;

// Each piece of text on a tile by itself: the channel name can run straight into the view count.
function textPieces(element) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const pieces = [];
  while (walker.nextNode()) pieces.push(...walker.currentNode.textContent.split('\u00a0'));
  return pieces;
}

function fadeBlocked() {
  const blocked = configRead('blockedChannels');
  for (const element of document.querySelectorAll('ytlr-shelf-renderer, ytlr-tile-renderer, yt-lockup-view-model')) {
    const names = element.tagName === 'YTLR-SHELF-RENDERER'
      ? [element.querySelector('ytlr-shelf-header')?.innerText.split('\n')[0]] : textPieces(element);
    if (names.some((name) => isBlocked({ name }, blocked))) element.style.opacity = FADED;
    else if (element.style.opacity === FADED) element.style.removeProperty('opacity');
  }
}

function fadeNow() {
  fadeBlocked();
  fading = fading || setInterval(fadeBlocked, FADE_EVERY_MS);
}

async function block(channel, feedback) {
  const blocked = configRead('blockedChannels');
  if (!blocked.some((b) => b.id === channel.id && b.name === channel.name)) configWrite('blockedChannels', blocked.concat([{ id: channel.id, name: channel.name }]));
  showToast(TITLE, `Blocked ${channel.name}`);
  fadeNow();
  if (!configRead('parentPin')) showPinPad(null);
  if (await tellYouTube(feedback, channel).catch(() => false)) {
    showToast(TITLE, `YouTube was told not to recommend ${channel.name}`);
  }
}

function setAiList(on) {
  configWrite('blockAiChannels', on);
  loadAiList();
  showToast(TITLE, on ? 'AI channel list is on' : 'AI channel list is off');
}

function showBlockedList() {
  const blocked = configRead('blockedChannels');
  const on = configRead('blockAiChannels');
  const aiList = buttonItem(
    { title: `AI channel list: ${on ? 'on' : 'off'}`, subtitle: on ? `${listedChannels.size} channels hidden. Select to turn off.` : 'Select to turn on' },
    { icon: 'EYE_OFF' },
    [{ customAction: { action: 'AI_LIST_TOGGLE' } }]
  );
  const buttons = blocked.map((channel) => buttonItem(
    { title: channel.name, subtitle: channel.told ? 'YouTube told not to recommend it. Select to unblock.' : 'Select to unblock' },
    { icon: 'EYE_OFF' },
    [{ customAction: { action: 'UNBLOCK_CHANNEL', parameters: channel } }]
  ));
  if (!buttons.length) {
    buttons.push(buttonItem({ title: 'No channels blocked', subtitle: 'Hold OK on a video, then choose Block channel' }, null,
      [{ signalAction: { signal: 'POPUP_BACK' } }]));
  }
  showModal({ title: 'Blocked channels' }, overlayPanelItemListRenderer([aiList].concat(buttons), 0), 'tt-blocked-channels');
}

// channel is the one to unblock, or null when choosing the PIN for the first time.
function showPinPad(channel, update, selected) {
  if (!update) digits = '';
  const title = configRead('parentPin') ? channel.aiList ? 'Parent PIN to turn off the AI channel list' : `Parent PIN to unblock ${channel.name}` : 'Choose a 4-digit parent PIN';
  const subtitle = '●'.repeat(digits.length) + '○'.repeat(PIN_LENGTH - digits.length);
  const buttons = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => buttonItem({ title: String(digit) }, null,
    [{ customAction: { action: 'PIN_DIGIT', parameters: { digit, channel } } }]));
  showModal({ title, subtitle }, overlayPanelItemListRenderer(buttons, selected || 0), 'tt-parent-pin', update);
}

function pinDigit({ digit, channel }) {
  digits += digit;
  if (digits.length < PIN_LENGTH) return showPinPad(channel, true, digit);
  const entered = digits;
  digits = '';
  const pin = configRead('parentPin');
  if (!pin) {
    configWrite('parentPin', entered);
    showToast(TITLE, 'Parent PIN saved');
  } else if (pin === entered && channel.aiList) {
    setAiList(false);
  } else if (pin === entered) {
    configWrite('blockedChannels', configRead('blockedChannels').filter((b) => b.id !== channel.id || b.name !== channel.name));
    showToast(TITLE, `Unblocked ${channel.name}`);
    fadeNow();
  } else {
    showToast(TITLE, 'Wrong PIN');
    return showPinPad(channel, true, 0);
  }
  resolveCommand({ signalAction: { signal: 'POPUP_BACK' } });
}

export function channelBlockAction(action, parameters) {
  switch (action) {
    case 'BLOCK_CHANNEL':
      if (parameters.channel) block(parameters.channel);
      else getVideoChannel(parameters.videoId).then((channel) => block(channel, parameters.feedback), () => showToast(TITLE, 'Could not find the channel. Nothing was blocked.'));
      break;
    case 'BLOCKED_LIST':
      showBlockedList();
      break;
    case 'AI_LIST_TOGGLE':
      resolveCommand({ signalAction: { signal: 'POPUP_BACK' } });
      if (!configRead('blockAiChannels')) setAiList(true);
      else if (configRead('parentPin')) showPinPad({ aiList: true, name: AI_LIST_NAME });
      else setAiList(false);
      break;
    case 'UNBLOCK_CHANNEL':
      showPinPad(parameters);
      break;
    case 'PIN_DIGIT':
      pinDigit(parameters);
      break;
  }
}

// Stops Shorts and blocked channels however the video was started: autoplay, history, a link or casting from a phone.
let stoppedAt = 0;
document.addEventListener('playing', (event) => {
  const player = event.target.closest?.('.html5-video-player');
  const details = player?.getPlayerResponse?.()?.videoDetails;
  const channel = details ? { id: details.channelId, name: details.author } : { name: player?.getVideoData?.()?.author };
  const short = Object.values(player?.getVideoStats?.() || {}).includes('shortspage') || isShortsCompilation(details?.title);
  const hit = short || isBlocked(channel, configRead('blockedChannels'));
  event.target.style.visibility = hit ? 'hidden' : '';
  if (!hit) return;
  event.target.pause();
  // A preview on a list page is only paused: going back there would leave the page.
  if (/^(#\/?(\?.*)?)?$|^#\/(search|browse|channel)/.test(location.hash)) return;
  if (Date.now() - stoppedAt < 1000) return;
  stoppedAt = Date.now();
  showToast(TITLE, short ? 'Shorts are blocked' : `${channel.name} is blocked`);
  resolveCommand({ signalAction: { signal: 'HISTORY_BACK' } });
}, true);
