import "server-only";
import { SaxesParser } from "saxes";

import type { FeedResult } from "@/lib/actions/feed";

const RUMBLE = "https://rumble.com";
const MEDIA_RSS = "http://search.yahoo.com/mrss/";
const RSS_CONTENT = "http://purl.org/rss/1.0/modules/content/";
const REVALIDATE_SECONDS = 2 * 60 * 60;
const MAX_CANDIDATES = 4;
// Rumble Studio can publish Shorts up to three minutes long.
const MAX_SHORT_SECONDS = 180;

type RumbleUpload = Pick<VideoDetails, "id" | "url"> & { publishedAt: string };

function watchUrl(link: string): URL | undefined {
  if (!URL.canParse(link)) return;
  const url = new URL(link);
  if (url.origin !== RUMBLE && url.origin !== "https://www.rumble.com") return;
  if (!/^\/v[a-z0-9]+(?:-[^/]+)?(?:\.html|\/)?$/.test(url.pathname)) return;
  return new URL(url.pathname, RUMBLE);
}

function findEpisodeLink(content: string): URL | undefined {
  for (const [, , href] of content.matchAll(/<a\b[^>]*?\shref\s*=\s*(["'])([^"']+)\1/gi)) {
    const url = watchUrl(href ?? "");
    if (url) return url;
  }
}

function readUploads(xml: string): RumbleUpload[] {
  const parser = new SaxesParser({ xmlns: true });
  const path: string[] = [];
  const uploads = new Map<string, RumbleUpload>();
  let isRss = false;
  let item: { link: string; player: string; pubDate: string; content: string } | undefined;
  let field: "link" | "pubDate" | "content" | undefined;

  parser.on("opentag", (tag) => {
    path.push(tag.name);
    if (path.length === 2 && path[0] === "rss" && tag.name === "channel") isRss = true;
    if (path.length === 3 && path[0] === "rss" && path[1] === "channel" && tag.name === "item") {
      item = { link: "", player: "", pubDate: "", content: "" };
    }
    if (!item) return;

    if (path.length === 4) {
      if (tag.name === "link" || tag.name === "pubDate") field = tag.name;
      if (tag.uri === RSS_CONTENT && tag.local === "encoded") field = "content";
    }
    if (tag.uri === MEDIA_RSS && tag.local === "player")
      item.player = tag.attributes.url?.value ?? "";
  });

  const appendText = (text: string) => {
    if (field && item) item[field] += text;
  };
  parser.on("text", appendText);
  parser.on("cdata", appendText);
  parser.on("closetag", () => {
    path.pop();
    if (path.length === 3) field = undefined;
    if (!item || path.length !== 2) return;

    const url =
      watchUrl(item.link.trim()) ?? watchUrl(item.player.trim()) ?? findEpisodeLink(item.content);
    const watchId = url?.pathname.match(/^\/(v[a-z0-9]+)/)?.[1];
    const publishedAt = Date.parse(item.pubDate);
    if (url && watchId && Number.isFinite(publishedAt)) {
      const id = `rumble-${watchId}`;
      if (!uploads.has(id))
        uploads.set(id, { id, url: url.href, publishedAt: new Date(publishedAt).toISOString() });
    }
    item = undefined;
  });
  parser.on("doctype", () => {
    throw new Error("Unexpected RSS document type");
  });
  parser.write(xml).close();
  if (!isRss) throw new Error("Expected an RSS feed");

  return [...uploads.values()]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, MAX_CANDIDATES);
}

function fetchCached(url: string): Promise<Response> {
  return fetch(url, {
    next: { revalidate: REVALIDATE_SECONDS },
    signal: AbortSignal.timeout(5000),
  });
}

async function fetchVideo(upload: RumbleUpload): Promise<VideoData | undefined> {
  const endpoint = new URL("/api/Media/oembed.json", RUMBLE);
  endpoint.searchParams.set("url", upload.url);
  const response = await fetchCached(endpoint.href);
  if (response.status === 404) return;
  if (!response.ok) throw new Error("Rumble oEmbed failed");

  const data = (await response.json()) as {
    type?: unknown;
    duration?: unknown;
    title?: unknown;
    thumbnail_url?: unknown;
    author_name?: unknown;
    html?: unknown;
  } | null;
  if (
    data?.type !== "video" ||
    typeof data.duration !== "number" ||
    !Number.isFinite(data.duration) ||
    data.duration <= MAX_SHORT_SECONDS ||
    typeof data.title !== "string" ||
    !data.title.trim() ||
    typeof data.thumbnail_url !== "string" ||
    !data.thumbnail_url.startsWith("https://") ||
    !URL.canParse(data.thumbnail_url) ||
    typeof data.html !== "string"
  )
    return;

  // Use only the verified iframe ID from oEmbed. The watch URL has its own ID.
  const rumbleEmbedId = /^\s*<iframe\s+src="https:\/\/rumble\.com\/embed\/(v[a-z0-9]+)\/"/.exec(
    data.html,
  )?.[1];
  if (!rumbleEmbedId) return;

  return {
    ...upload,
    rumbleEmbedId,
    title: data.title,
    thumbnail: data.thumbnail_url,
    author: typeof data.author_name === "string" ? data.author_name : "",
  };
}

export async function fetchRumbleVideos(feedUrl: string | undefined): Promise<FeedResult> {
  if (!feedUrl) return { videos: [], issues: [] };
  const issue = { source: "rumble", reason: "fetch-failed" } as const;
  try {
    const response = await fetchCached(feedUrl);
    if (!response.ok) throw new Error("Rumble feed failed");
    const uploads = readUploads(await response.text());
    const results = await Promise.allSettled(uploads.map(fetchVideo));
    return {
      videos: results.flatMap((result) =>
        result.status === "fulfilled" && result.value ? [result.value] : [],
      ),
      issues: results.some((result) => result.status === "rejected") ? [issue] : [],
    };
  } catch {
    return { videos: [], issues: [issue] };
  }
}
