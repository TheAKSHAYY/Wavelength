import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

const pauseKey = "wavelength_pause_sunset";
const motionPreference = "(prefers-reduced-motion: reduce)";

function shouldStartPlaying() {
  if (window.matchMedia(motionPreference).matches) return false;
  try {
    return localStorage.getItem(pauseKey) !== "1";
  } catch {
    return true;
  }
}

export default function Sunset({ timeline = false }: { timeline?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const scrubber = useRef<HTMLInputElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  function syncTime() {
    const media = video.current;
    const slider = scrubber.current;
    if (!media || !slider || !Number.isFinite(media.duration) || !media.duration) return;
    slider.max = String(media.duration);
    slider.value = String(media.currentTime);
    slider.style.setProperty("--film-position", (100 * media.currentTime) / media.duration + "%");
    if (clock.current) clock.current.textContent = "00:" + String(Math.floor(media.currentTime)).padStart(2, "0");
  }
  const [playing, setPlaying] = useState(shouldStartPlaying);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia(motionPreference);
    const sync = () => setPlaying(shouldStartPlaying());
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (!playing) {
      el.pause();
      return;
    }

    // A successful play() alone doesn't guarantee the decoder advances.
    let active = true;
    let time = el.currentTime;
    const check = window.setInterval(() => {
      if (!document.hidden && time === el.currentTime) setFallback(true);
      time = el.currentTime;
    }, 4500);

    void el.play().catch(() => {
      if (active) setFallback(true);
    });
    return () => {
      active = false;
      window.clearInterval(check);
    };
  }, [playing, fallback]);

  function toggle() {
    setPlaying(!playing);
    try {
      localStorage.setItem(pauseKey, playing ? "1" : "0");
    } catch {
      // Storage is optional. Playback controls still work on this page.
    }
  }

  const label = playing ? "Pause video" : "Play video";
  return (
    <>
      <div className="sunset reel" data-playing={playing} aria-hidden="true">
        <div className="sunset-camera">
          <div className="sunset-frame">
            {fallback ? (
              <div className="sunset-scarf" />
            ) : (
              <video
                ref={video}
                poster="/covers/solar-drift.webp"
                src="/covers/solar-flight.webm"
                muted
                loop
                playsInline
                preload="none"
                onTimeUpdate={timeline ? syncTime : undefined}
                onLoadedMetadata={timeline ? syncTime : undefined}
                onError={() => setFallback(true)}
              />
            )}
          </div>
        </div>
      </div>
      {timeline && !fallback && (
        <div className="sunset-timeline">
          <span aria-hidden="true" ref={clock}>00:00</span>
          <input aria-label="Background video position in seconds" ref={scrubber} type="range"
            min="0" max="12" step="0.1" defaultValue="0"
            onChange={e => {
              if (!video.current) return;
              video.current.currentTime = Number(e.target.value);
              syncTime();
            }} />
        </div>
      )}
      <button className="sunset-toggle" type="button" aria-label={label} title={label} onClick={toggle}>
        {playing ? <Pause size={16} /> : <Play size={16} />}
      </button>
    </>
  );
}
