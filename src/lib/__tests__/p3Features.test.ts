import { describe, expect, it } from "vitest";
import { buildAnalyticsEvidence, findContentGaps } from "../evidenceTools.js";
import { humanizeSpokenText } from "../creativeTools.js";
import type { CompetitorSample, Project } from "../../types.js";

function proj(id: string, topic: string, contentType: Project["contentType"], firstWeek?: Project["firstWeek"]): Project {
  return {
    id,
    title: topic,
    topic,
    contentType,
    status: "Published",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-10T00:00:00.000Z",
    progressPercent: 100,
    packaging: { selectedTitle: topic },
    firstWeek,
  };
}

describe("P3: Competitor Samples & Content Gap Finder", () => {
  it("labels small samples as Hypothesis and counts matching library projects honestly", () => {
    const samples: CompetitorSample[] = [
      { id: "1", channel: "Chan A", url: "https://youtube.com/watch?v=1", format: "Full Video", topic: "Python vs Java beginners", recurringQuestion: "Which gives better first semester projects?", observedDate: "2026-12-20" },
      { id: "2", channel: "Chan B", format: "Full Video", topic: "Crispy dosa at home", recurringQuestion: "Why does dosa stick?", observedDate: "2026-12-21" },
    ];
    const library = [proj("p1", "Crispy dosa at home", "Full Video")];
    const gaps = findContentGaps(samples, library);
    expect(gaps[0].topic).toBe("Python vs Java beginners");
    expect(gaps[0].matchingLibraryCount).toBe(0);
    expect(gaps[0].confidence).toBe("Hypothesis");
    expect(gaps[1].matchingLibraryCount).toBe(1);
    expect(gaps[0].sources[0].url).toBe("https://youtube.com/watch?v=1");
  });
});

describe("P3: Advanced Analytics Evidence (no fake zeros, format separation)", () => {
  it("keeps missing public and OAuth metrics as null and separates Full Video vs Short CTR", () => {
    const ev = buildAnalyticsEvidence(
      [
        proj("1", "Video A", "Full Video", { title: "Video A", impressions: 1000, ctr: 4.5 }),
        proj("2", "Video B", "Full Video", { title: "Video B", impressions: 1200, ctr: 5.5 }),
        proj("3", "Short A", "Short", { title: "Short A", impressions: 2000, ctr: 8.0 }),
      ],
      null,
      new Date("2026-12-28T00:00:00.000Z")
    );
    expect(ev.publicTotalViews).toBeNull();
    expect(ev.watchTimeMinutes).toBeNull();
    expect(ev.retentionPercent).toBeNull();
    expect(ev.ctrByFormat.find((f) => f.format === "Full Video")?.medianCtr).toBe(5);
    expect(ev.ctrByFormat.find((f) => f.format === "Short")?.medianCtr).toBe(8);
    expect(ev.experiment.reviewDate).toBe("2027-01-11");
    expect(ev.experiment.caveat).toMatch(/causation/i);
  });
});

describe("P2 Polish: Humanizer capitalizes sentence start after removing leading filler", () => {
  it("capitalizes 'compare' after stripping 'In today's video we are going to'", () => {
    const res = humanizeSpokenText("In today's video we are going to compare Python and Java without further ado.");
    expect(res.revised).toBe("Compare Python and Java.");
  });
});
