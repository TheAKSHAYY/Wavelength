import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import "../styles/landing.css";
import Navbar from "../components/landing/Navbar";
import Hero from "../components/landing/Hero";
import ProductTour from "../components/landing/ProductTour";

import FAQ from "../components/landing/FAQ";
import Footer from "../components/landing/Footer";

const Tools = lazy(() => import("../components/landing/ToolExamples"));

export default function LandingPage() {
  const [showTools, setShowTools] = useState(false);
  const { hash } = useLocation();
  const demos = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!hash) return;
    if (demos.current && ["#shorts-studio", "#thumbnail-studio"].includes(hash)) {
      demos.current.open = true;
      setShowTools(true);
    }
    const target = document.getElementById(hash === "#how-it-works" ? "examples" : hash.slice(1));
    if (target instanceof HTMLDetailsElement) target.open = true;
    target?.scrollIntoView();
  }, [hash]);
  return (
    <div className="wl-landing" id="top">
      <Navbar />
      <main>
        <Hero />
        <ProductTour />
        <details className="wave-width wave-more wave-tools" ref={demos} onToggle={e=>{if(e.currentTarget.open) setShowTools(true)}}>
          <summary>Try the thumbnail editor and Shorts storyboard</summary>
          {showTools && <Suspense fallback={<p role="status">Loading the editors…</p>}><Tools /></Suspense>}
        </details>
        <section id="pricing" className="wave-width early-pass">
          <h2>Free during early access.</h2>
          <Link className="wave-primary" to="/auth?mode=register">
            Start creating
          </Link>
        </section>
        <details className="wave-width wave-more" id="faq">
          <summary>Frequently asked questions</summary>
          <FAQ />
        </details>
      </main>
      <Footer />
    </div>
  );
}
