import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

export default function FinalCTA() {
  return (
    <section className="wave-closing">
      <div className="wave-width">
        <h2>What will you <em>film next?</em></h2>
        <p>Bring your first idea or start with a research question.</p>
        <div className="wave-actions">
          <Link className="wave-primary" to="/auth?mode=register">
            Plan my video <ArrowRight size={18} />
          </Link>
          <Link className="wave-secondary" to="/auth?mode=register&intent=research">
            Find a topic
          </Link>
        </div>
      </div>
    </section>
  );
}

