import { Link } from "react-router-dom";
import { ArrowRight, CirclePlay } from "lucide-react";
import Sunset from "../Sunset";
export default function Hero() {
  return (
    <section className="wave-hero" aria-labelledby="wave-title">
      <Sunset />
      <div className="wave-width">
        <div className="wave-copy">
          <div className="wave-label">AI studio for YouTube creators</div>
          <h1 id="wave-title">
            Your video idea,
            <br />
            <em>ready to shoot.</em>
          </h1>
          <p>
            Find a fresh angle, pair a title with a thumbnail, and write your script or Short in English, Hindi or
            Hinglish.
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
