import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { thumbnailFacts } from "../../data/landingData";
import { getBackdropDataUrl, type BackdropPreset } from "../../lib/thumbnailBackdrops";

interface FrameworkExample {
  id: string;
  label: string;
  title: string;
  overlay: string;
  zone: "bottom-left" | "bottom-right" | "top";
  note: string;
  backdrop: BackdropPreset;
  isLight?: boolean;
}

const FRAMEWORKS: FrameworkExample[] = [
  {
    id: "curiosity",
    label: "Curiosity Gap",
    title: "The Hidden Reason Most Videos Drop Off at 0:15",
    overlay: "AT 0:15?",
    zone: "bottom-left",
    note: "Withholds the exact flaw until the viewer clicks to verify their own videos.",
    backdrop: "cobalt-chart",
  },
  {
    id: "contrarian",
    label: "Contrarian",
    title: "Stop Spending 6 Hours Editing (Do This First)",
    overlay: "EDIT LESS",
    zone: "bottom-left",
    note: "Challenges default creator advice directly with a crisp two-word contrast hook.",
    backdrop: "coral-burst",
  },
  {
    id: "mistakes",
    label: "Mistakes to Avoid",
    title: "3 Thumbnail Mistakes Making Mobile Viewers Scroll Past",
    overlay: "FIX THESE 3",
    zone: "top",
    note: "Signals specific loss aversion and pairs tightly with uncluttered mobile text.",
    backdrop: "red-green-vs",
  },
  {
    id: "proof",
    label: "Case Study",
    title: "I Rewrote My Last 10 Titles Using One Simple Rule",
    overlay: "3X BETTER CTR",
    zone: "bottom-left",
    note: "Grounds the video in bright light-editorial packaging that pops on dark feeds.",
    backdrop: "light-editorial",
    isLight: true,
  },
];

function PackagingPreview() {
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState(FRAMEWORKS[0].id);
  const shouldReduce = useReducedMotion();
  const active = FRAMEWORKS.find((f) => f.id === selectedId) || FRAMEWORKS[0];

  const isRight = active.zone === "bottom-right";
  const isTop = active.zone === "top";

  return (
    <div className="wl-card" style={{ padding: 0, overflow: "hidden" }}>
      <div
        style={{
          padding: "12px 16px",
          borderBottom: "1px solid var(--wl-border)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <span className="wl-mono" style={{ fontSize: 11, color: "var(--wl-muted)", letterSpacing: "0.05em" }}>
          FRAMEWORK PREVIEW
        </span>
        <span className="wl-mono" style={{ fontSize: 11, color: "var(--wl-dim)" }}>
          Zone: {active.zone}
        </span>
      </div>

      {/* Interactive framework chips */}
      <div
        style={{
          padding: "12px 16px",
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          borderBottom: "1px solid var(--wl-border)",
        }}
      >
        {FRAMEWORKS.map((fw) => (
          <button
            key={fw.id}
            type="button"
            aria-pressed={selectedId === fw.id}
            onClick={() => setSelectedId(fw.id)}
            className={`wl-chip ${selectedId === fw.id ? "active" : ""}`}
          >
            {fw.label}
          </button>
        ))}
      </div>

      {/* Live Thumbnail + Feed Card */}
      <div style={{ padding: 16 }}>
        <AnimatePresence mode="wait">
          <motion.div
            key={active.id}
            initial={shouldReduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduce ? {} : { opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
          >
            <div
              style={{
                containerType: "inline-size",
                aspectRatio: "16 / 9",
                borderRadius: 10,
                border: "1px solid rgba(255,255,255,0.12)",
                position: "relative",
                overflow: "hidden",
              }}
            >
              <img
                src={getBackdropDataUrl(active.backdrop)}
                alt={`${active.label} illustrated thumbnail template`}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  display: "block",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: active.isLight
                    ? "linear-gradient(90deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 68%)"
                    : isTop
                      ? "linear-gradient(180deg, rgba(5,5,8,0.62) 0%, rgba(5,5,8,0) 56%)"
                      : "linear-gradient(90deg, rgba(5,5,8,0.68) 0%, rgba(5,5,8,0) 70%)",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  ...(isTop
                    ? { top: "7%", left: "50%", transform: "translateX(-50%)", textAlign: "center" }
                    : { bottom: "14%" }),
                  ...(!isTop && (isRight ? { right: "5%" } : { left: "5%" })),
                  fontFamily: "'Anton', Impact, sans-serif",
                  fontSize: "8.8cqw",
                  letterSpacing: "0.03em",
                  color: active.isLight ? "#0B0B0F" : "#FFE600",
                  WebkitTextStroke: active.isLight ? "0.14cqw #FFFFFF" : "0.28cqw #000000",
                  paintOrder: "stroke fill",
                  textShadow: active.isLight ? "none" : "0.3cqw 0.45cqw 0 rgba(0,0,0,0.75)",
                  lineHeight: 0.98,
                  whiteSpace: "nowrap",
                }}
              >
                {active.overlay}
              </div>
              <div
                className="wl-mono"
                style={{
                  position: "absolute",
                  left: 10,
                  top: 10,
                  fontSize: 10,
                  fontWeight: 700,
                  color: "#FFE600",
                  background: "rgba(11, 11, 15, 0.86)",
                  padding: "2px 7px",
                  borderRadius: 4,
                }}
              >
                TEMPLATE · NOT AI
              </div>
              <div
                className="wl-mono"
                style={{
                  position: "absolute",
                  right: 10,
                  bottom: 10,
                  fontSize: 10.5,
                  color: "#F5F5F7",
                  background: "rgba(11, 11, 15, 0.85)",
                  padding: "2px 6px",
                  borderRadius: 4,
                }}
              >
                1280×720
              </div>
            </div>

            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 15.5, fontWeight: 700, color: "var(--wl-text)", lineHeight: 1.35 }}>
                {active.title}
              </div>
              <p style={{ fontSize: 13, color: "var(--wl-muted)", marginTop: 6, lineHeight: 1.55 }}>{active.note}</p>
            </div>
          </motion.div>
        </AnimatePresence>

        <div
          style={{
            marginTop: 16,
            paddingTop: 14,
            borderTop: "1px solid var(--wl-border)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <span className="wl-mono" style={{ fontSize: 11, color: "var(--wl-dim)" }}>
            Matches Sharp JPEG export
          </span>
          <button
            type="button"
            className="wl-btn wl-btn-secondary"
            style={{ padding: "8px 14px", minHeight: 36, fontSize: 13 }}
            onClick={() => navigate(`/auth?mode=register&intent=packaging&topic=${encodeURIComponent(active.title)}`)}
          >
            Try in Studio <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ThumbnailStudio() {
  const shouldReduce = useReducedMotion();

  return (
    <section id="thumbnail-studio" className="wl-section wl-section-alt">
      <div className="wl-container">
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 56, alignItems: "center" }}
          className="grid-cols-1 md:grid-cols-2"
        >
          <motion.div
            initial={{ opacity: 0, y: shouldReduce ? 0 : 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: "easeOut" }}
            viewport={{ once: true, margin: "-80px" }}
          >
            <p
              className="wl-mono"
              style={{
                fontSize: 11.5,
                color: "var(--wl-select-ink)",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                marginBottom: 14,
              }}
            >
              Title & Thumbnail Studio
            </p>
            <h2
              style={{
                fontSize: "clamp(28px, 3.2vw, 38px)",
                fontWeight: 700,
                color: "var(--wl-text)",
                lineHeight: 1.12,
                marginBottom: 20,
              }}
            >
              Which cover would you click?
            </h2>
            <p style={{ fontSize: 15, color: "var(--wl-muted)", lineHeight: 1.7, marginBottom: 34, maxWidth: 440 }}>
              Choose a title style to see how it changes the words and layout on the cover.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
              {thumbnailFacts.map((fact) => (
                <div key={fact.label}>
                  <div
                    style={{
                      fontSize: 14.5,
                      fontWeight: 600,
                      color: "var(--wl-text)",
                      marginBottom: 4,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: "50%",
                        background: "var(--wl-select)",
                        flexShrink: 0,
                      }}
                    />
                    {fact.label}
                  </div>
                  <p style={{ fontSize: 13.5, color: "var(--wl-muted)", lineHeight: 1.6, paddingLeft: 13 }}>
                    {fact.detail}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: shouldReduce ? 0 : 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.06, ease: "easeOut" }}
            viewport={{ once: true, margin: "-80px" }}
          >
            <PackagingPreview />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
