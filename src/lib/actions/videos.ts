import "server-only";
import type { FeedIssue, FeedResult } from "@/lib/actions/feed";
import { fetchRedditVideos } from "@/lib/actions/reddit";
import { fetchRumbleVideos } from "@/lib/actions/rumble";
import { fetchYouTubeVideos } from "@/lib/actions/youtube";
import type { Channel } from "@/lib/data";
import { dedupeVideos, interleaveArrays, newestFirst } from "@/lib/videoService";

/** Fetch enabled sources independently so one failure does not discard the other feed. */
export async function fetchChannelVideos(channel: Channel): Promise<FeedResult> {
  const [reddit, youtube, rumble] = await Promise.allSettled([
    fetchRedditVideos(channel),
    fetchYouTubeVideos(channel),
    fetchRumbleVideos(channel.rumbleFeed),
  ]);

  const issues: FeedIssue[] = [];
  if (reddit.status === "rejected") {
    issues.push({ source: "reddit", reason: "fetch-failed" });
  }
  if (youtube.status === "rejected") {
    issues.push({ source: "youtube", reason: "fetch-failed" });
  } else {
    issues.push(...youtube.value.issues);
  }
  if (rumble.status === "rejected") {
    issues.push({ source: "rumble", reason: "fetch-failed" });
  } else {
    issues.push(...rumble.value.issues);
  }

  const youtubeVideos = youtube.status === "fulfilled" ? youtube.value.videos : [];
  const rumbleVideos = rumble.status === "fulfilled" ? rumble.value.videos : [];
  const uploads = interleaveArrays([youtubeVideos, rumbleVideos]);
  if (rumbleVideos.length > 0 && channel.sortBy === "new") uploads.sort(newestFirst);

  const videos = dedupeVideos(
    interleaveArrays([reddit.status === "fulfilled" ? reddit.value : [], uploads]),
  );

  return {
    videos,
    issues,
  };
}
