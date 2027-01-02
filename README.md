# tv-block

A parental-control build of [TizenTube](https://github.com/reisxd/TizenTube) by Reis Can and contributors, for Samsung TVs with [TizenBrew](https://github.com/reisxd/TizenBrew).

Modified on 2026-12-30:

- Hold OK on a video and choose **Block channel**. That channel's videos are removed from lists and stopped if opened.
- **Block whole row** in the same menu removes a topic row, such as "Strategy video games", from the home page.
- For blocked channels in the home feed, sends YouTube its own "Not interested" and "Don't recommend channel" signals.
- Blocking does not restart the app: the videos on screen fade out, and pages loaded later leave them out.
- Hides channels on [AiSList](https://github.com/Override92/AiSList)'s blocklist of AI-made content (CC BY-NC 4.0), by channel ID, and videos titled as Shorts or TikTok compilations. Search results carry no channel ID, so listed channels still show there but do not play. The switch is in Blocked channels.
- Starts with a block list (mods/utils/presetBlocks.js). Each channel on it can be unblocked in Blocked channels.
- Adds the channels in `blocked.json` on this repository's `blocklist` branch each time it starts. A nightly keyword search updates that list.
- Unblocking needs a 4-digit parent PIN. The list and PIN are stored on the TV.
- Shorts are always removed.
- Ad blocking, SponsorBlock and DeArrow are off by default.

In the TizenBrew module manager, choose **Add GitHub Module** and enter `ngcheeyuan/tv-block`. After editing `mods/`, run `npm run build` there and commit `dist/`.

Tests: `cd mods && node --test test/`

Licensed under GPL-3.0, like TizenTube. See `LICENSE`.
