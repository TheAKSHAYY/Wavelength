import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
export default function Pricing() {
  return (
    <section className="wave-pricing" id="pricing">
      <svg className="wave-lines" viewBox="0 0 1440 400" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 20 }, (_, i) => (
          <path
            key={i}
            d={`M-40 ${120 + i * 12} C420 ${570 - i * 8} 630 ${-170 + i * 23} 910 ${120 + i * 8} S1300 ${400 - i * 18} 1500 ${50 + i * 15}`}
          />
        ))}
      </svg>
      <div className="wave-width">
        <div>
          <div className="wave-label">Creator Studio · Pricing</div>
          <h2>Free during early access.</h2>
          <p>Start a workspace without a credit card or a linked YouTube channel.</p>
          <Link to="/auth?mode=register&plan=creator" className="wave-primary">
            Create my workspace <ArrowRight size={18} />
          </Link>
        </div>
        <ul>
          {[
            "Topic research and AI copilot",
            "Title ideas and thumbnail exports",
            "Long-form scripts and Shorts storyboards",
            "Project library and content calendar",
          ].map((text) => (
            <li key={text}>
              <Check size={19} />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
