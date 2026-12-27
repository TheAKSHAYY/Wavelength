import { Link } from "react-router-dom";
import { Wordmark } from "./Navbar";
export default function Footer() {
  return (
    <footer className="wave-width wave-footer">
      <Wordmark />
      <nav aria-label="Footer">
        <a href="#examples">Product tour</a>
        <a href="#pricing">Pricing</a>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
      </nav>
      <small>© {new Date().getFullYear()} Wavelength</small>
    </footer>
  );
}
