import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { fittedThumbnailOverlaySvg } from "../routes/export.js";

describe("thumbnail type layout", () => {
  it("fits mixed Hindi headlines and badges without colliding with the next line", async () => {
    const templates = ["split-left", "top-banner", "pill-pop", "impact-corner"] as const;
    for (const template of templates) {
      const svg = await fittedThumbnailOverlaySvg({
        text: "YouTube के लिए बेहतरीन वीडियो बनाना कैसे शुरू करें?",
        badgeText: "हिन्दी में सीखें",
        fontFamily: "Anton",
        baseSize: 132,
        template,
        theme: "yellow-dark",
      });
      expect(svg).toContain("Noto Sans Devanagari");
      expect(svg).toContain("हिन्दी में सीखें");
      // Render each foreground line alone so its actual ink (including matras) can be measured.
      const lines = svg.match(/<text [^>]*stroke-width="[^>]*>[^<]*<\/text>/g) ?? [];
      expect(lines.length).toBeGreaterThan(1);
      expect(lines.length).toBeLessThanOrEqual(3);
      let bottom = 0;
      for (const line of lines) {
        const layer = `<svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg">${line}</svg>`;
        const { info } = await sharp(Buffer.from(layer)).trim().png().toBuffer({ resolveWithObject: true });
        const x = -(info.trimOffsetLeft ?? 0);
        const y = -(info.trimOffsetTop ?? 0);
        expect(x).toBeGreaterThan(24);
        expect(x + info.width).toBeLessThan(1256);
        expect(y).toBeGreaterThan(bottom);
        bottom = y + info.height;
        expect(bottom).toBeLessThan(700);
      }
    }
  }, 90_000);
});
