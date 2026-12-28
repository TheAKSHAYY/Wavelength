import { Router } from "express";
import { config } from "../config.js";
import { findUserById } from "../db.js";
import { analyticsLimiter, asyncHandler, requireAuth, requireAuthOrToken, suggestLimiter } from "../middleware.js";
import { getYouTubeSuggestions } from "../services/youtubeResearch.js";

const router = Router();

interface VideoStats {
  title: string;
  views: number;
  publishedAt: string;
}

const CHANNEL_ID_RE = /^UC[\w-]{20,24}$/;

// YouTube Search Autocomplete Suggestions — authenticated + rate-limited
router.get(
  "/suggest",
  suggestLimiter,
  requireAuthOrToken,
  asyncHandler(async (req, res) => {
    const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
    if (!query) {
      return res.json({ suggestions: [] });
    }
    const suggestions = await getYouTubeSuggestions(query);
    return res.json({ suggestions });
  })
);

// Fetches public lifetime view counts for the user's configured YouTube channel
// (falling back to the server's YOUTUBE_CHANNEL_ID if the user hasn't set one).
router.get(
  "/analytics",
  analyticsLimiter,
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!config.youtubeApiKey) {
      return res.json({ configured: false, data: null, channelId: null });
    }

    const user = await findUserById(req.user!.id);
    const candidateChannel = (user?.youtube_channel_id || config.youtubeChannelId || "").trim();
    if (!candidateChannel || !CHANNEL_ID_RE.test(candidateChannel)) {
      return res.json({ configured: false, data: null, channelId: null });
    }

    const ytHeaders = { "X-Goog-Api-Key": config.youtubeApiKey };
    const channelRes = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${encodeURIComponent(
        candidateChannel
      )}`,
      { headers: ytHeaders, signal: AbortSignal.timeout(8000) }
    );
    if (!channelRes.ok) {
      console.warn("YouTube channels API error:", channelRes.status);
      return res.status(502).json({ error: "Unable to load channel data from YouTube." });
    }
    const channel = (await channelRes.json()) as {
      items?: Array<{ contentDetails?: { relatedPlaylists?: { uploads?: string } } }>;
    };
    const playlistId = channel?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!playlistId) {
      return res.status(404).json({ error: "Uploads playlist not found for this channel ID." });
    }

    const playRes = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=10&playlistId=${encodeURIComponent(
        playlistId
      )}`,
      { headers: ytHeaders, signal: AbortSignal.timeout(8000) }
    );
    if (!playRes.ok) {
      return res.status(502).json({ error: "Unable to load recent uploads from YouTube." });
    }
    const play = (await playRes.json()) as {
      items?: Array<{ snippet?: { resourceId?: { videoId?: string } } }>;
    };
    const videoIds = (play.items || [])
      .map((i) => i.snippet?.resourceId?.videoId)
      .filter((id): id is string => Boolean(id));
    if (videoIds.length === 0) {
      return res.json({ configured: true, data: [], channelId: candidateChannel });
    }

    const statsRes = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${encodeURIComponent(
        videoIds.join(",")
      )}`,
      { headers: ytHeaders, signal: AbortSignal.timeout(8000) }
    );
    if (!statsRes.ok) {
      return res.status(502).json({ error: "Unable to load video statistics from YouTube." });
    }
    const stats = (await statsRes.json()) as {
      items?: Array<{
        snippet?: { title?: string; publishedAt?: string };
        statistics?: { viewCount?: string };
      }>;
    };

    const data: VideoStats[] = (stats.items || [])
      .map((i) => ({
        title: i.snippet?.title || "Untitled",
        views: Number(i.statistics?.viewCount || 0),
        publishedAt: i.snippet?.publishedAt || "",
      }))
      .sort((a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime());

    return res.json({ configured: true, data, channelId: candidateChannel });
  })
);

export default router;
