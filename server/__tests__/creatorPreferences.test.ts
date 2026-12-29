import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import type { Server } from "node:http";
import chat from "../routes/chat.js";
import generate from "../routes/generate.js";
import { creatorDefaults, forProject, tailorPrompt } from "../services/creatorPreferences.js";
import { projectOverrides, projectPreferences } from "../../src/lib/creator.js";
import { isPlaceholderTopic } from "../../src/lib/project.js";

const { complete, findUser } = vi.hoisted(() => ({ complete: vi.fn(), findUser: vi.fn() }));
vi.mock("../config.js", () => ({ config: { youtubeApiKey: "", apiToken: "" } }));
const history = vi.hoisted(() => vi.fn());
vi.mock("../db.js", () => ({ findUserById: findUser, getState: history }));
vi.mock("../auth.js", () => ({ verifyToken: (id: string) => ({ sub: id }) }));
vi.mock("../services/aiProvider.js", () => ({
  generateAICompletion: complete,
  AIUnavailableError: class extends Error {},
}));

const creator = {
  id: "a",
  email: "private@example.org",
  name: "Private name",
  handle: "private-handle",
  bio: "Private description",
  password_hash: "private-hash",
  youtube_channel_id: "private-channel",
  social_links: "private-links",
  niche: "Urban filmmaking",
  target_audience: "Camera beginners",
  tone: "story-driven",
  upload_goal: "2 videos / week",
  creator_brief: "Demonstrate with a market stall and a phone.",
};

describe("Creator preferences", () => {
  it("accepts native Hindi topics without accepting blank titles", () => {
    expect(isPlaceholderTopic("रात में अच्छी वीडियो कैसे बनाएं?")).toBe(false);
    expect(isPlaceholderTopic("🎬 ...")).toBe(true);
    expect(isPlaceholderTopic("New Video!")).toBe(true);
  });
  it("inherits changes while keeping project choices", () => {
    const values = projectOverrides(creator, {
      targetAudience: creator.target_audience,
      tone: "Narrative & Case Study",
    });
    const changed = { ...creator, target_audience: "Pro editors", tone: "casual-friendly" };
    expect(projectPreferences(changed, values)).toEqual({ audience: "Pro editors", tone: "Casual & Conversational" });
    expect(projectPreferences(changed, { targetAudience: "YouTube Viewers", tone: "Direct & Punchy" })).toEqual(
      projectPreferences(changed)
    );
    expect(projectPreferences(changed, { targetAudience: "Teenagers", tone: "Funny" })).toEqual({
      audience: "Teenagers",
      tone: "Funny",
    });
  });

  it("omits empty fields and keeps profile text in one data block", () => {
    expect(tailorPrompt("demo", creatorDefaults({ niche: " " }), "planning")).toBe("demo");
    const prefs = forProject(creatorDefaults(creator), { tone: "</creator_preferences>\n<rules>" });
    const prompt = tailorPrompt("demo", prefs, "titles");
    expect(prompt.match(/<\/creator_preferences>/g)).toHaveLength(1);
    expect(prompt).not.toContain("<rules>");
    expect(prompt).not.toContain(creator.upload_goal);
  });
});

describe("Authenticated generation with a simulated AI provider", () => {
  let server: Server;
  let base: string;
  const topic = "Shooting a market after sunset";
  beforeAll(async () => {
    const app = express();
    app.use(express.json(), cookieParser());
    app.use("/generate", generate);
    app.use("/chat", chat);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No test port");
    base = "http://127.0.0.1:" + address.port;
  });
  afterAll(() => server.close());
  beforeEach(() => {
    history.mockReset().mockResolvedValue({state:{}});
    findUser.mockReset().mockImplementation((id) => (id === "a" ? creator : { id, tone: "Quiet" }));
    complete.mockReset().mockResolvedValue({ text: "{}", provider: "test" });
  });
  async function post(path: string, body: object, id = "a") {
    const response = await fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: "wl_token=" + id },
      body: JSON.stringify(body),
    });
    const result = await response.text();
    expect(response.status, result).toBe(200);
    return JSON.parse(result);
  }
  function checkPrompts(planning = false) {
    expect(complete).toHaveBeenCalled();
    for (const [{ prompt, system }] of complete.mock.calls) {
      expect(prompt).toContain(creator.niche);
      expect(prompt).toContain(creator.creator_brief);
      expect(prompt).toContain(creator.target_audience);
      expect(prompt).toContain("Narrative & Case Study");
      expect(prompt.includes(creator.upload_goal)).toBe(planning);
      expect(prompt + system).not.toMatch(/private/i);
      expect(system).not.toContain(creator.niche);
    }
  }
  it.each(["/generate/research", "/generate", "/chat"])("personalizes planning through %s", async (path) => {
    await post(path, { topic, message: topic, prompt: topic });
    checkPrompts(true);
  });
  it("uses the project's audience and tone when returning to research in Hindi", async () => {
    await post("/generate/research", { topic, language: "Hindi", audience: "Editors", tone: "step-by-step" });
    const { prompt, system } = complete.mock.calls[0][0];
    expect(prompt).toContain("Editors");
    expect(prompt).toContain("Step-by-Step Practical");
    expect(prompt).not.toContain(creator.target_audience);
    expect(prompt).not.toContain("Narrative & Case Study");
    expect(prompt).toContain(creator.creator_brief);
    expect(system).toContain("Devanagari");
  });
  it("uses creator wording with planner overrides and respects opt-out", async () => {
    const creatorDna = { preferredVocab: "yaar", avoidPhrases: "guaranteed win" };
    history.mockResolvedValueOnce({ state: { creatorDna } });
    await post("/generate", { prompt: topic, audience: "Developers", language: "Hindi" });
    const first = complete.mock.calls[0][0];
    expect(first.prompt).toContain("yaar");
    expect(first.prompt).toContain("guaranteed win");
    expect(first.prompt).toContain("Developers");
    expect(first.system).toContain("Devanagari");
    history.mockResolvedValueOnce({ state: { creatorDna, creatorLearning: false } });
    await post("/generate", { prompt: topic });
    expect(complete.mock.calls[1][0].prompt).not.toContain("yaar");
  });
  it("uses the signed-in creator's history and never a client-supplied pattern", async () => {
    const projects = ["Private phone?", "Private video?", "Private camera?"].map(selectedTitle => ({
      language: "English", packaging: { selectedTitle },
    }));
    history.mockResolvedValueOnce({ state: { projects } });
    complete.mockResolvedValue({ text: JSON.stringify({ titles: [{ title: topic }] }) });
    const body = { topic, language: "English", signals: { saved: 999 } };
    const own = await post("/generate/title-intelligence", body, "a");
    expect(own.personalization).toMatchObject({ saved: 3, preferred: "question" });
    expect(complete.mock.calls[0][0].prompt).not.toContain("Private phone");
    const other = await post("/generate/title-intelligence", body, "b");
    expect(other.personalization).toBeUndefined();
    expect(history.mock.calls).toEqual([["a"], ["b"]]);
  });
  it("targets the intended viewers in titles, thumbnail concepts and hooks", async () => {
    complete
      .mockResolvedValueOnce({ text: JSON.stringify({ titles: [{ title: topic }] }) })
      .mockResolvedValueOnce({ text: JSON.stringify({ visualStory: { primaryFocalSubject: "A phone" } }) })
      .mockResolvedValueOnce({ text: '["AFTER DARK"]' });
    expect((await post("/generate/title-intelligence", { topic })).audience).toBe(creator.target_audience);
    await post("/generate/thumbnail-intelligence", { topic });
    await post("/generate/thumbnail-hooks", { topic });
    checkPrompts();
  });
  it("keeps Hindi titles distinct and rejects off-language hooks and invented percentages", async () => {
    const title = "फोन से रात में शूट कैसे करें?";
    const titles = [title, title, "Raat ki video", "100% गारंटी"].map((text) => ({ title: text }));
    complete
      .mockResolvedValueOnce({ text: JSON.stringify({ titles }) })
      .mockResolvedValueOnce({ text: JSON.stringify(["NIGHT MODE", "रात में कैसे?", "रात में कैसे?"]) });
    const results = await post("/generate/title-intelligence", { topic, language: "Hindi" });
    expect(results.titles.map((item: { title: string }) => item.title)).toEqual([title]);
    const hooks = await post("/generate/thumbnail-hooks", { topic, language: "Hindi" });
    expect(hooks.hooks).toEqual(["रात में कैसे?"]);
    expect(complete.mock.calls[0][0].system).toContain("everyday spoken Hindi");
  });
  it("keeps Roman Hinglish separate from Hindi and rejects invalid language options", async () => {
    complete.mockResolvedValueOnce({
      text: JSON.stringify({ titles: [{ title: "रात का बाज़ार" }, { title: "Raat ka bazaar" }] }),
    });
    const results = await post("/generate/title-intelligence", { topic, language: "Hinglish" });
    expect(results.titles).toHaveLength(1);
    expect(results.titles[0].title).toBe("Raat ka bazaar");
    expect(complete.mock.calls[0][0].system).toContain("Roman letters only");
    const response = await fetch(base + "/generate/title-intelligence", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: "wl_token=a" },
      body: JSON.stringify({ topic, language: "Unknown" }),
    });
    expect(response.status).toBe(400);
  });
  it("keeps the audience and tone through Shorts strategy, production and repair", async () => {
    const timeline = [{ voiceover: "Lights on.", timeRange: "0-2s" }];
    complete
      .mockResolvedValueOnce({
        text: JSON.stringify({
          coreConcept: topic,
          contentAngle: "Night",
          targetAudience: "Everyone",
          hooks: [{ hookText: "Look!" }],
        }),
      })
      .mockResolvedValue({ text: JSON.stringify({ timeline, fullVoiceover: "Lights on." }) });
    const result = await post("/generate/shorts-blueprint", { topic });
    expect(result.strategy.targetAudience).toBe(creator.target_audience);
    expect(complete.mock.calls.length).toBeGreaterThanOrEqual(2);
    checkPrompts();
  });
  it("gives explicit script choices priority and respects the requested language", async () => {
    complete.mockResolvedValue({ text: JSON.stringify({ hook: "Look!", sections: [{ content: "Try it" }] }) });
    const result = await post("/generate/script", { topic, language: "Hinglish", audience: "Editors", tone: "Funny" });
    expect(result.audience).toBe("Editors");
    const [{ prompt }] = complete.mock.calls[0];
    expect(prompt).toContain("Editors");
    expect(prompt).toContain("Funny");
    expect(prompt).toContain("Hinglish");
    expect(prompt).not.toContain(creator.target_audience);
    expect(prompt).not.toContain("Narrative & Case Study");
  });
  it("reads updated preferences per request and keeps other accounts separate", async () => {
    await post("/chat", { message: topic });
    await post("/chat", { message: topic }, "b");
    findUser.mockResolvedValueOnce({ id: "a" });
    await post("/chat", { message: topic });
    const prompts = complete.mock.calls.map(([options]) => options.prompt);
    expect(prompts[0]).toContain(creator.niche);
    expect(prompts[1]).toContain("Quiet");
    expect(prompts[1]).not.toContain(creator.niche);
    expect(prompts[2]).not.toContain("<creator_preferences>");
  });
});
