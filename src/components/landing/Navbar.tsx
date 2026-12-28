import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X, AudioLines } from "lucide-react";
import { prepareAuth } from "./prepareAuth";

export function Wordmark() {
  return (
    <a href="#top" className="wave-brand">
      <AudioLines size={32} strokeWidth={2.6} aria-hidden />
      Wavelength
    </a>
  );
}

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [atTop, setAtTop] = useState(true);
  useEffect(() => {
    const update = () => setAtTop(window.scrollY < 24);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        document.getElementById("wave-menu")?.focus();
      }
    }
    if (open) window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  return (
    <header className="wave-header" data-overlay={atTop && !open}>
      <div className="wave-width">
        <Wordmark />
        <nav id="wave-links" data-open={open} aria-label="Main navigation" onClick={() => setOpen(false)}>
          <a href="#examples">Product tour</a>

          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="wave-actions">
          <Link to="/auth?mode=login" onPointerEnter={prepareAuth} onFocus={prepareAuth}>Log in</Link>
          <Link className="wave-small" to="/auth?mode=register" onPointerEnter={prepareAuth} onFocus={prepareAuth}>
            Start free
          </Link>
          <button
            type="button"
            id="wave-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="wave-links"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
