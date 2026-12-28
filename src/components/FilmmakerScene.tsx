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
          <span className="film-tally" />
          <svg viewBox="0 0 1839 855" className="film-sky">
            <g className="film-flock">
              {[
                [0, 0, 1],
                [36, 8, 0.75],
                [65, 18, 0.6],
                [26, -16, 0.78],
                [51, -26, 0.5],
              ].map(([x, y, scale], i) => (
                <g key={i} transform={`translate(${x} ${y}) scale(${scale})`}>
                  <path
                    className="film-wings"
                    style={{ animationDelay: -i * 0.37 + "s", animationDuration: 1.2 + i * 0.14 + "s" }}
                    d="M-13 -5Q-5 -6 0 0Q5 -6 13 -5Q5 -4 1 2H-1Q-5 -4 -13 -5Z"
                  />
                </g>
              ))}
            </g>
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
