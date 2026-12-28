import { NavLink, useLocation } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { StudioHome, Cinema, Frames, Finder, Library } from "../lib/studioIcons";

interface BottomNavItem {
  path: string;
  aliases: string[];
  label: string;
  icon: LucideIcon;
}

const BOTTOM_NAV_ITEMS: BottomNavItem[] = [
  { path: "/", aliases: ["/app"], label: "Home", icon: StudioHome },
  { path: "/shorts", aliases: ["/shorts-studio"], label: "Shorts", icon: Cinema },
  { path: "/packaging", aliases: ["/titles", "/thumbnails"], label: "Thumbnail", icon: Frames },
  { path: "/research", aliases: ["/ideas", "/trends"], label: "Research", icon: Finder },
  { path: "/projects", aliases: ["/calendar"], label: "Library", icon: Library },
];

export default function BottomNav() {
  const { pathname } = useLocation();

  return (
    <nav
      className="bottom-nav show-on-mobile"
      aria-label="Mobile navigation"
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        height: "calc(58px + env(safe-area-inset-bottom, 0px))",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        background: "var(--surface-1)",
        borderTop: "1px solid var(--border)",
        zIndex: 75,
        alignItems: "stretch",
        justifyContent: "space-around",
      }}
    >
      {BOTTOM_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = pathname === item.path || item.aliases.includes(pathname);
        return (
          <NavLink
            key={item.path}
            to={item.path}
            aria-current={isActive ? "page" : undefined}
            className={`bottom-nav-item ${isActive ? "active" : ""}`}
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 3,
              textDecoration: "none",
              color: isActive ? "var(--accent)" : "var(--text-secondary)",
              transition: "color 150ms cubic-bezier(0, 0, 0.2, 1)",
              minWidth: 0,
              minHeight: 44,
              padding: "4px 2px",
              position: "relative",
            }}
          >
            {isActive && (
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  top: 0,
                  left: "50%",
                  transform: "translateX(-50%)",
                  width: 24,
                  height: 2,
                  background: "var(--accent)",
                  borderRadius: "0 0 2px 2px",
                }}
              />
            )}
            <Icon size={18} strokeWidth={isActive ? 2.5 : 2} aria-hidden="true" />
            <span
              style={{
                fontSize: "11px",
                fontWeight: isActive ? 700 : 500,
                letterSpacing: "0.02em",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {item.label}
            </span>
          </NavLink>
        );
      })}
    </nav>
  );
}
