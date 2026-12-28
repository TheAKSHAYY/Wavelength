import { useState } from "react";
import { useStore } from "../lib/store";
import type { Project } from "../types";

function ResultForm({ project }: { project: Project }) {
  const { updateProject } = useStore();
  const title = project.packaging!.selectedTitle!;
  const previous = project.firstWeek;
  const saved = previous?.title === title && previous.language === project.language ? previous : undefined;
  const [impressions, setImpressions] = useState(String(saved?.impressions ?? ""));
  const [ctr, setCtr] = useState(String(saved?.ctr ?? ""));
  return (
    <form
      style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap" }}
      onSubmit={(event) => {
        event.preventDefault();
        updateProject(project.id, {
          firstWeek: { title, language: project.language, impressions: Number(impressions), ctr: Number(ctr) },
        });
      }}
    >
      <label>
        Impressions
        <input
          className="input"
          type="number"
          min={1}
          max={Number.MAX_SAFE_INTEGER}
          required
          value={impressions}
          onChange={(e) => setImpressions(e.target.value)}
        />
      </label>
      <label>
        Impressions CTR (%)
        <input
          className="input"
          type="number"
          min={0}
          max={100}
          step="any"
          required
          value={ctr}
          onChange={(e) => setCtr(e.target.value)}
        />
      </label>
      <button className="btn btn-primary" type="submit">
        {saved ? "Update result" : "Add result"}
      </button>
      {previous && (
        <button
          className="btn"
          type="button"
          onClick={() => {
            updateProject(project.id, { firstWeek: undefined });
            setImpressions("");
            setCtr("");
          }}
        >
          Remove result
        </button>
      )}
      <small style={{ width: "100%" }} role="status">
        {saved
          ? "Recorded for this title · " + saved.impressions + " impressions · " + saved.ctr + "% CTR"
          : previous
            ? "Title or language changed. The previous result is excluded."
            : "Only enter results for the published title shown above."}
      </small>
    </form>
  );
}

export default function CreatorLearning() {
  const { state, setState } = useStore();
  const projects = state.projects.filter((p) => p.packaging?.selectedTitle?.trim() && p.language);
  const [id, choose] = useState("");
  const project = projects.find((p) => p.id === id) ?? projects[0];
  const enabled = state.creatorLearning !== false;
  return (
    <section className="card" style={{ display: "grid", gap: 14, padding: 20, minWidth: 0 }}>
      <h2 style={{ fontSize: 19, margin: 0 }}>Creator Brain</h2>
      <label>
        <input type="checkbox" checked={enabled} onChange={(e) => setState({ creatorLearning: e.target.checked })} />{" "}
        Personalize suggestions using my saved titles and results
      </label>
      <p style={{ fontSize: 14, color: "var(--text-secondary)", margin: 0 }}>
        After three different saved titles in a language, suggestions adapt to your typical length and style. AI
        receives a summary of patterns. Turn this off to use only your profile and current request.
      </p>
      {enabled &&
        (project ? (
          <>
            <details>
              <summary style={{ cursor: "pointer" }}>Add first-week CTR from YouTube Studio</summary>
              <p>
                Use the first seven days for each upload. Views alone cannot tell us CTR. We compare a style against
                others only with at least three videos on each side and 500+ impressions per video.
              </p>
              <label>
                Published title
                <select
                  className="input"
                  style={{ width: "100%", marginBlock: 10 }}
                  value={project.id}
                  onChange={(e) => choose(e.target.value)}
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.language} · {p.packaging?.selectedTitle}
                    </option>
                  ))}
                </select>
              </label>
              <ResultForm key={project.id} project={project} />
            </details>
          </>
        ) : (
          <small>Save a title in Titles &amp; thumbnails to start tracking results.</small>
        ))}
    </section>
  );
}
