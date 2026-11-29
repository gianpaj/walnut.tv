# Agent Note: Rumble channel feeds

Status: proposed — Walker America's feed is configured on the Next.js rewrite.

## Problem

Walnut can play videos from curated YouTube channels. A Rumble channel needs a way to supply new uploads, and short clips should stay out of the feed.

## Proposal

The Crypto topic sets `rumbleFeed` in `channels.js` to [Walker America's public feed](https://walkeramerica.substack.com/feed). Items supply a `pubDate` and a Rumble watch URL through `link`, `media:player`, or a link in `content:encoded`. Walnut reads the four newest matching items. Rumble oEmbed supplies the iframe, thumbnail, and duration. Both requests use two-hour revalidation and require no Rumble key.

Rumble Studio can publish Shorts up to three minutes long. Walnut keeps Rumble videos with a confirmed duration over three minutes. The watch ID identifies the deep link. A prefixed embed ID identifies watched history without changing stored YouTube IDs.

Rumble uses the embedded player's controls. Viewers select the next episode in Walnut.

## Alternatives considered

- Rumble's `Media.Search` endpoint requires a token. The access process and support for listing uploads by channel are unverified.
- A curated list of video URLs can prove playback. It requires someone to add each new upload.

## Acceptance criteria

One topic shows long videos from a verified publisher feed alongside its YouTube results. A Rumble outage leaves YouTube available. The browser can open a Rumble video by its Walnut deep link and by the original watch URL.

The production build loaded the public feed in Chrome. Selecting a second episode changed the iframe and URL, and reloading restored the selection.

## Risks

A podcast feed may include only a channel homepage or audio links. Verify per-video watch links on fresh items before configuring the pilot. A Rumble iframe can show a playback restriction, with the video title linking to the original watch page.
