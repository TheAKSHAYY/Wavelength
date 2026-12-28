import type { User } from "../types";

export const channelQuestions = [
  {
    field: "niche",
    title: "What do you make videos about?",
    hint: "This helps us suggest topics that fit your channel.",
    examples: ["Tech & coding", "Study tips", "Gaming", "Food", "Travel", "Daily vlogs"],
    placeholder: "Or type your topic, like street photography",
  },
  {
    field: "target_audience",
    title: "Who do you make videos for?",
    hint: "We’ll match the examples and level of detail to your viewers.",
    examples: ["Complete beginners", "College students", "Working professionals", "Other creators", "Everyone"],
    placeholder: "Or describe your viewers in a few words",
  },
  {
    field: "tone",
    title: "How do you like to sound?",
    hint: "This shapes the words we suggest for titles and scripts.",
    examples: [],
    placeholder: "",
  },
] as const;

export const voices = [
  ["casual-friendly", "Like a friend", "Keep it simple and relaxed"],
  ["step-by-step", "Like a teacher", "Show each step in order"],
  ["story-driven", "Like a storyteller", "Start with a moment or a memory"],
  ["energetic-fast", "Fast and lively", "Get to the point quickly"],
  ["deep-analytical", "Calm and detailed", "Explain how and why it works"],
] as const;

export function missingQuestions(user: Pick<User, "niche" | "target_audience" | "tone">) {
  return channelQuestions.filter((q) => !user[q.field]?.trim());
}
