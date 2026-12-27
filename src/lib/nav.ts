import {
  LayoutGrid,
  Compass,
  FolderGit2,
  Layers,
  FileText,
  Clapperboard,
  CalendarDays,
  LineChart,
  MessageSquare,
  User,
  Settings,
  type LucideIcon,
} from "lucide-react";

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
      { label: "Home", shortLabel: "Home", path: "/", icon: LayoutGrid, desc: "Recent projects and drafts", group: "Overview" },
      { label: "Projects", shortLabel: "Projects", path: "/projects", icon: FolderGit2, desc: "All video projects", group: "Overview" },
      { label: "Calendar", shortLabel: "Calendar", path: "/calendar", icon: CalendarDays, desc: "Upcoming publishing pipeline", group: "Overview" },
    ],
  },
  {
    label: "Production Flow",
    items: [
      { label: "Find video ideas", shortLabel: "Angles", path: "/research", icon: Compass, desc: "Research, keywords & content gaps", group: "Production Flow" },
      { label: "Titles & thumbnails", shortLabel: "Package", path: "/packaging", icon: Layers, desc: "Titles, backdrop & 1280×720 export", group: "Production Flow" },
      { label: "Plan a Short", shortLabel: "Shorts", path: "/shorts", icon: Clapperboard, desc: "9:16 vertical script & teleprompter", group: "Production Flow" },
      { label: "Write a script", shortLabel: "Scripts", path: "/script", icon: FileText, desc: "16:9 retention-structured scripts", group: "Production Flow" },
    ],
  },
  {
    label: "Growth & AI",
    items: [
      { label: "Analytics", shortLabel: "Stats", path: "/analytics", icon: LineChart, desc: "Channel uploads & view counts", group: "Growth & AI" },
      { label: "AI Copilot", shortLabel: "Copilot", path: "/chat", icon: MessageSquare, desc: "Multi-turn creator strategist chat", group: "Growth & AI" },
    ],
  },
  {
    label: "Account",
    items: [
      { label: "Creator Profile", shortLabel: "Profile", path: "/profile", icon: User, desc: "Channel details, audience and links", group: "Account" },
      { label: "Settings", shortLabel: "Settings", path: "/settings", icon: Settings, desc: "AI providers, theme & defaults", group: "Account" },
    ],
  },
];

export const allNavItems: NavItem[] = navGroups.flatMap((g) =>
  g.items.map((item) => ({ ...item, group: g.label }))
);
