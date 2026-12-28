import { Link } from "react-router-dom";
import { ArrowRight, CirclePlay } from "lucide-react";
import Sunset from "../Sunset";
export default function Hero() {
  return (
    <section className="wave-hero" aria-labelledby="wave-title">
      <Sunset timeline />
      <div className="wave-width">
        <div className="wave-copy">
          <div className="wave-label">AI studio for YouTube creators</div>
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
          <p>
            Plan your shots, write a script and design a thumbnail in English, हिंदी or Hinglish.
          </p>
          <div className="wave-actions">
            <Link className="wave-primary" to="/auth?mode=register">
              Plan my video <ArrowRight size={19} />
            </Link>
            <a className="wave-secondary" href="#examples">
              <CirclePlay size={19} />
              See an example
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
