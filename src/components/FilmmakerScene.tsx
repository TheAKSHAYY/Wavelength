import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import "./FilmmakerScene.css";

const motion = "(prefers-reduced-motion: reduce)";
const preference = "wavelength_scene_paused";

function startPaused() {
  if (window.matchMedia(motion).matches) return true;
  try {
    return localStorage.getItem(preference) === "1";
  } catch {
    return false;
  }
}

export default function FilmmakerScene() {
  const frame = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(startPaused);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const query = window.matchMedia(motion);
    const sync = () => setPaused(startPaused());
    query.addEventListener("change", sync);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    if (frame.current) observer.observe(frame.current);
    return () => {
      query.removeEventListener("change", sync);
      observer.disconnect();
    };
  }, []);

  function toggle() {
    setPaused(!paused);
    try {
      localStorage.setItem(preference, paused ? "0" : "1");
    } catch {
      /* Session only. */
    }
  }

  return (
    <>
      <div className="film-view" ref={frame} aria-hidden="true" data-paused={paused || !visible}>
        <div className="film-landscape">
          <picture>
            <source type="image/avif" srcSet="/covers/blue-hour.avif" />
            <img fetchPriority="high" src="/covers/blue-hour.webp" width="1839" height="855" alt="" />
          </picture>
          <span className="film-glow" />
          <svg viewBox="0 0 1839 855" className="film-sky">
            {[
              [1023, 633],
              [1090, 671],
              [1053, 664],
              [1164, 614],
              [995, 686],
              [946, 633],
              [899, 710],
              [971, 766],
              [1147, 741],
              [825, 745],
            ].map(([cx, cy], i) => (
              <circle
                className="film-light"
                key={cx}
                cx={cx}
                cy={cy}
                r={2 + (i % 3)}
                style={{ animationDelay: -i * 0.71 + "s" }}
              />
            ))}
          </svg>
        </div>
        <svg className="scene-flock" viewBox="0 0 120 54" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M4 32q8-1 13 6q4-9 14-11" />
          <path d="M44 12q11 1 15 9q6-11 17-12" />
          <path d="M91 38q7 0 11 5q3-6 11-8" />
        </svg>
        <div className="scene-track">
          {Array.from({ length: 48 }, (_, i) => (
            <i key={i} style={{ height: 4 + Math.round(19 * Math.abs(Math.sin(i * .32) * Math.cos(i * 1.9))) }} />
          ))}
        </div>
      </div>
      <button
        className="sunset-toggle"
        type="button"
        aria-label={paused ? "Play scene" : "Pause scene"}
        onClick={toggle}
      >
        {paused ? <Play size={16} /> : <Pause size={16} />}
      </button>
    </>
  );
}
