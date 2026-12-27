import { useState } from "react";
import { initials } from "../lib/format";
import type { User } from "../types";

export default function CreatorAvatar({ user }: { user: Partial<User> | null }) {
  const [failed, setFailed] = useState("");
  const url = user?.avatar_url?.trim();
  if (url && /^https?:\/\//i.test(url) && failed !== url) {
    return (
      <img
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }}
        onError={() => setFailed(url)}
      />
    );
  }
  const color = user?.avatar_color || "#FF6B4A";
  const hex = color.slice(1, 7);
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return (
    <span
      aria-hidden
      style={{
        display: "grid",
        width: "100%",
        height: "100%",
        placeItems: "center",
        borderRadius: "inherit",
        backgroundColor: color,
        color: 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#090705" : "#fff",
      }}
    >
      {initials(user?.name || user?.email || "Creator")}
    </span>
  );
}
