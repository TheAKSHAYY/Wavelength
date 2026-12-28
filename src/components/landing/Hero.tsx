import { Link } from "react-router-dom";
import { ArrowRight, ArrowDown } from "lucide-react";
import FilmmakerScene from "../FilmmakerScene";
import { prepareAuth } from "./prepareAuth";

export default function Hero() {
  return (
    <section className="wave-hero" aria-labelledby="wave-title">
      <FilmmakerScene />
      <div className="wave-width">
        <div className="wave-copy">
          <div className="wave-label">YouTube scripts, titles & thumbnails</div>
          <h1 id="wave-title">
            Your video idea,
            <br />
            <em>
              ready to shoot.
              <svg viewBox="0 0 460 25" preserveAspectRatio="none" aria-hidden="true">
                <path d="M5 21Q143 -6 451 9Q240 6 62 21L82 17Z" fill="currentColor" />
              </svg>
            </em>
          </h1>
          <p>Write your script, design the thumbnail and plan each shot in English, हिंदी or Hinglish.</p>
          <div className="wave-actions">
            <Link className="wave-primary" to="/auth?mode=register" onPointerEnter={prepareAuth} onFocus={prepareAuth}>
              Start for free <ArrowRight size={19} />
            </Link>
            <a className="wave-secondary" href="#examples">
              <ArrowDown size={18} />
              See an example
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
