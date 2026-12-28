import { createLucideIcon } from "lucide-react";

// Closed silhouettes with translucent ink, plus a separate layer of linework.
// Both layers follow the label color, including active and light theme states.
function glyph(name: string, body: string, detail: string) {
  return createLucideIcon(name, [
    ["path", { d: body, fill: "currentColor", fillOpacity: ".18", key: "body" }],
    ["path", { d: detail, key: "detail" }],
  ]);
}

export const StudioHome = glyph(
  "StudioHome",
  "M3 10 10.7 3.5Q12 2.4 13.3 3.5L21 10V19Q21 21 19 21H5Q3 21 3 19Z",
  "M8 14v2m4-5v7m4-5v3"
);
export const Library = glyph(
  "StudioLibrary",
  "M2 9h20l-2 10q-.2 1.5-2 1.5H6q-1.8 0-2-1.5Z",
  "M3 9V5q0-2 2-2h4l3 3h7q2 0 2 2v1M10 13h4"
);
export const Schedule = glyph(
  "StudioSchedule",
  "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Z",
  "M8 3v4m8-4v4M3 10h18M9 15l2 2 4-4"
);
export const Finder = glyph(
  "StudioFinder",
  "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z",
  "M17 7l-3.3 6.7L7 17l3.3-6.7Z"
);
export const Frames = glyph(
  "StudioFrames",
  "M7 3h13q2 0 2 2v10q0 2-2 2H7q-2 0-2-2V5q0-2 2-2Z",
  "M2 8v10q0 3 3 3h12M6 15l5-5 3 3 3-3 5 5M16.5 7h.1"
);
export const Cinema = glyph(
  "StudioCinema",
  "M4 10h11q2 0 2 2v7q0 2-2 2H4q-2 0-2-2v-7q0-2 2-2Zm13 4 5-3v9l-5-3Z",
  "M9 6.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Zm8 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM6 14h4"
);
export const Draft = glyph(
  "StudioDraft",
  "M5 3h12q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Z",
  "M7 8h7M7 12h5M7 16h3M15 18l1-4 5-5 2 2-5 5Z"
);
export const Metrics = glyph("StudioMetrics", "M3 21V11h4v10Zm7 0V4h4v17Zm7 0V8h4v13Z", "M2 21h20");
export const Copilot = glyph(
  "StudioCopilot",
  "M8 3h8q6 0 6 6v4q0 6-6 6h-6l-6 3v-5q-2-2-2-4V9q0-6 6-6Z",
  "M8 10v2m4-5v8m4-6v4"
);
export const Creator = glyph(
  "StudioCreator",
  "M4 20q0-6 8-6t8 6q0 1-1 1H5q-1 0-1-1ZM16.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0Z",
  "M10 17h4"
);
export const Controls = glyph(
  "StudioControls",
  "M11 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm8 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  "M2 7h3m6 0h11M2 17h11m6 0h3"
);
export const Envelope = glyph(
  "StudioEnvelope",
  "M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3Z",
  "M3 6l8 6q1 1 2 0l8-6"
);
export const Lock = glyph(
  "StudioLock",
  "M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Z",
  "M7 10V7a5 5 0 0 1 10 0v3m-5 4v3"
);
