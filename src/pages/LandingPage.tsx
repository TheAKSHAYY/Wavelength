import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import "../styles/landing.css";
import Navbar from "../components/landing/Navbar";
import Hero from "../components/landing/Hero";
import ProductTour from "../components/landing/ProductTour";
import ThumbnailStudio from "../components/landing/ThumbnailStudio";
import ShortsStudio from "../components/landing/ShortsStudio";
import FAQ from "../components/landing/FAQ";
import Footer from "../components/landing/Footer";

export default function LandingPage() {
  const { hash } = useLocation();
  const demos = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!hash) return;
    if (demos.current && ["#shorts-studio", "#thumbnail-studio"].includes(hash)) demos.current.open = true;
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
        <details className="wave-width wave-more wave-tools" ref={demos}>
          <summary>Try the thumbnail editor and Shorts storyboard</summary>
          <ThumbnailStudio />
          <ShortsStudio />
        </details>
        <section id="pricing" className="wave-width early-pass">
          <h2>Free during early access.</h2>
          <a className="wave-primary" href="/auth?mode=register">
            Start creating
          </a>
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
