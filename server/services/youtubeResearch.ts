import { config } from "../config.js";

export interface YouTubeVideoInfo {
  id: string;
  title: string;
  channelTitle: string;
  channelId: string;
  publishedAt: string;
  views: number;
  likes: number;
  comments: number;
  tags: string[];
}

export interface YouTubeChannelInfo {
  id: string;
  name: string;
  subscriberCount: number;
  totalViews: number;
  videoCount: number;
  recentVideos: { title: string; views: number; publishedAt: string }[];
  avgRecentViews: number;
  uploadFrequencyDays: number;
}

const YT_TIMEOUT_MS = 8_000;

export async function searchYouTubeVideos(
  query: string,
  options: { order?: "relevance" | "viewCount" | "date"; maxResults?: number; signal?: AbortSignal } = {}
): Promise<YouTubeVideoInfo[]> {
  const apiKey = config.youtubeApiKey;
  if (!apiKey) return [];

  const { order = "relevance", maxResults = 10, signal } = options;
  const timeoutSignal = AbortSignal.timeout(YT_TIMEOUT_MS);
  const fetchSignal = signal ? AbortSignal.any([timeoutSignal, signal]) : timeoutSignal;

  try {
    const ytHeaders = { "X-Goog-Api-Key": apiKey };
    const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=${order}&q=${encodeURIComponent(
      query
    )}&maxResults=${Math.min(25, Math.max(1, maxResults))}`;

    const searchRes = await fetch(searchUrl, { headers: ytHeaders, signal: fetchSignal });
    if (!searchRes.ok) {
      console.warn("YouTube search HTTP", searchRes.status);
      return [];
    }

    const searchData = (await searchRes.json()) as {
      items?: Array<{ id?: { videoId?: string } }>;
    };
    const videoIds = (searchData.items || [])
      .map((i) => i.id?.videoId)
      .filter((id): id is string => Boolean(id));
    if (videoIds.length === 0) return [];

    const statsUrl = `https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${encodeURIComponent(
      videoIds.join(",")
    )}`;

    const statsRes = await fetch(statsUrl, { headers: ytHeaders, signal: fetchSignal });
    if (!statsRes.ok) return [];

    const statsData = (await statsRes.json()) as {
      items?: Array<{
        id?: string;
        snippet?: {
          title?: string;
          channelTitle?: string;
          channelId?: string;
          publishedAt?: string;
          tags?: string[];
        };
        statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
      }>;
    };

    return (statsData.items || []).map((v) => ({
      id: v.id || "",
      title: decodeHtmlEntities(v.snippet?.title || "Untitled"),
      channelTitle: v.snippet?.channelTitle || "Unknown Channel",
      channelId: v.snippet?.channelId || "",
      publishedAt: v.snippet?.publishedAt || "",
      views: Number(v.statistics?.viewCount || 0),
      likes: Number(v.statistics?.likeCount || 0),
      comments: Number(v.statistics?.commentCount || 0),
      tags: v.snippet?.tags || [],
    }));
  } catch (err) {
    console.warn("YouTube search error:", err instanceof Error ? err.message : "unknown");
    return [];
  }
}

export async function getYouTubeChannelIntel(channelQuery: string): Promise<YouTubeChannelInfo | null> {
  const apiKey = config.youtubeApiKey;
  if (!apiKey) return null;

  try {
    const ytHeaders = { "X-Goog-Api-Key": apiKey };
    const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=${encodeURIComponent(
      channelQuery
    )}&maxResults=1`;
    const searchRes = await fetch(searchUrl, { headers: ytHeaders, signal: AbortSignal.timeout(YT_TIMEOUT_MS) });
    if (!searchRes.ok) return null;

    const searchData = (await searchRes.json()) as {
      items?: Array<{ id?: { channelId?: string } }>;
    };
    const channelId = searchData.items?.[0]?.id?.channelId;
    if (!channelId) return null;

    const channelUrl = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&id=${encodeURIComponent(
      channelId
    )}`;
    const channelRes = await fetch(channelUrl, { headers: ytHeaders, signal: AbortSignal.timeout(YT_TIMEOUT_MS) });
    if (!channelRes.ok) return null;

    const channelData = (await channelRes.json()) as {
      items?: Array<{
        snippet?: { title?: string };
        statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string };
        contentDetails?: { relatedPlaylists?: { uploads?: string } };
      }>;
    };
    const channel = channelData.items?.[0];
    if (!channel) return null;

    const name = decodeHtmlEntities(channel.snippet?.title || channelQuery);
    const subscriberCount = Number(channel.statistics?.subscriberCount || 0);
    const totalViews = Number(channel.statistics?.viewCount || 0);
    const videoCount = Number(channel.statistics?.videoCount || 0);
    const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;

    let recentVideos: { title: string; views: number; publishedAt: string }[] = [];
    let avgRecentViews = 0;
    let uploadFrequencyDays = 7;

    if (uploadsPlaylistId) {
      const playlistUrl = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(
        uploadsPlaylistId
      )}&maxResults=8`;
      const playlistRes = await fetch(playlistUrl, { headers: ytHeaders, signal: AbortSignal.timeout(YT_TIMEOUT_MS) });
      if (playlistRes.ok) {
        const playlistData = (await playlistRes.json()) as {
          items?: Array<{ snippet?: { resourceId?: { videoId?: string } } }>;
        };
        const vIds = (playlistData.items || [])
          .map((i) => i.snippet?.resourceId?.videoId)
          .filter((id): id is string => Boolean(id));

        if (vIds.length > 0) {
          const statsUrl = `https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${encodeURIComponent(
            vIds.join(",")
          )}`;
          const statsRes = await fetch(statsUrl, { headers: ytHeaders, signal: AbortSignal.timeout(YT_TIMEOUT_MS) });
          if (statsRes.ok) {
            const statsData = (await statsRes.json()) as {
              items?: Array<{ snippet?: { title?: string; publishedAt?: string }; statistics?: { viewCount?: string } }>;
            };
            recentVideos = (statsData.items || []).map((v) => ({
              title: decodeHtmlEntities(v.snippet?.title || ""),
              views: Number(v.statistics?.viewCount || 0),
              publishedAt: v.snippet?.publishedAt || "",
            }));
            if (recentVideos.length > 0) {
              const total = recentVideos.reduce((acc, cur) => acc + cur.views, 0);
              avgRecentViews = Math.round(total / recentVideos.length);
              const dates = recentVideos
                .map((v) => new Date(v.publishedAt).getTime())
                .filter((t) => !Number.isNaN(t))
                .sort((a, b) => b - a);
              if (dates.length >= 2) {
                const dayDiff = (dates[0] - dates[dates.length - 1]) / (1000 * 60 * 60 * 24);
                uploadFrequencyDays = Math.max(1, Math.round(dayDiff / (dates.length - 1)));
              }
            }
          }
        }
      }
    }

    return {
      id: channelId,
      name,
      subscriberCount,
      totalViews,
      videoCount,
      recentVideos,
      avgRecentViews,
      uploadFrequencyDays,
    };
  } catch (err) {
    console.warn("YouTube channel intel error:", err instanceof Error ? err.message : "unknown");
    return null;
  }
}

export function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

export function formatViews(views: number): string {
  if (views >= 1_000_000) {
    return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, "")}M views`;
  }
  if (views >= 1_000) {
    return `${Math.round(views / 1_000)}K views`;
  }
  return `${views} views`;
}

export async function getYouTubeSuggestions(query: string): Promise<string[]> {
  const clean = query.trim();
  if (!clean) return [];

  try {
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as [string, string[]];
    return Array.isArray(data) && Array.isArray(data[1]) ? data[1].slice(0, 12) : [];
  } catch {
    return [];
  }
}
