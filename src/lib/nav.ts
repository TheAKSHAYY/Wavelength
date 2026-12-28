import type { LucideIcon } from "lucide-react";
import { StudioHome, Finder, Library, Frames, Draft, Cinema, Schedule, Metrics, Copilot, Creator, Controls } from "./studioIcons";

export interface NavItem {
  label: string;
  shortLabel?: string;
  path: string;
  icon: LucideIcon;
  desc?: string;
  group?: string;
  badge?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const navGroups: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { label: "Home", shortLabel: "Home", path: "/", icon: StudioHome, desc: "Recent projects and drafts", group: "Overview" },
      { label: "Projects", shortLabel: "Projects", path: "/projects", icon: Library, desc: "All video projects", group: "Overview" },
      { label: "Calendar", shortLabel: "Calendar", path: "/calendar", icon: Schedule, desc: "Upcoming publishing pipeline", group: "Overview" },
    ],
  },
  {
    label: "Production Flow",
    items: [
      { label: "Idea to Video", shortLabel: "Plan", path: "/workflow", icon: Draft, desc: "8-step guided video planner", group: "Production Flow" },
      { label: "Find video ideas", shortLabel: "Angles", path: "/research", icon: Finder, desc: "Research, keywords & content gaps", group: "Production Flow" },
      { label: "Titles & thumbnails", shortLabel: "Package", path: "/packaging", icon: Frames, desc: "Titles, backdrop & 1280×720 export", group: "Production Flow" },
      { label: "Write a script", shortLabel: "Scripts", path: "/script", icon: Draft, desc: "16:9 retention-structured scripts", group: "Production Flow" },
      { label: "Plan a Short", shortLabel: "Shorts", path: "/shorts", icon: Cinema, desc: "9:16 vertical script & teleprompter", group: "Production Flow" },
    ],
  },
  {
    label: "Growth & AI",
    items: [
      { label: "Analytics", shortLabel: "Stats", path: "/analytics", icon: Metrics, desc: "Channel uploads & view counts", group: "Growth & AI" },
      { label: "AI Copilot", shortLabel: "Copilot", path: "/chat", icon: Copilot, desc: "Multi-turn creator strategist chat", group: "Growth & AI" },
    ],
  },
  {
    label: "Account",
    items: [
      { label: "Creator Profile", shortLabel: "Profile", path: "/profile", icon: Creator, desc: "Channel details, audience and links", group: "Account" },
      { label: "Settings", shortLabel: "Settings", path: "/settings", icon: Controls, desc: "AI providers, theme & defaults", group: "Account" },
    ],
  },
];

export const allNavItems: NavItem[] = navGroups.flatMap((g) =>
  g.items.map((item) => ({ ...item, group: g.label }))
);
