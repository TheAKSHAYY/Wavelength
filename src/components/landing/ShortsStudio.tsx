import { Fragment, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { shortsFacts } from "../../data/landingData";

type Lang = "English" | "Hinglish" | "Hindi";

const HOOKS_BY_LANG: Record<Lang, Array<{ n: string; type: string; text: string }>> = {
  English: [
    {
      n: "01",
      type: "Contradiction",
      text: "Most creators skip this one 3-second check before posting Shorts — and lose half their viewers instantly.",
    },
    {
      n: "02",
      type: "Proof",
      text: "I tested three opening styles across 30 uploads. One format kept viewers past the 20-second mark every time.",
    },
    {
      n: "03",
      type: "Direct Question",
      text: "Are your Shorts stalling right after the hook because you start with context instead of conflict?",
    },
  ],
  Hinglish: [
    {
      n: "01",
      type: "Contradiction",
      text: "Zyadatar creators upload se pehle yeh 3-second check skip karte hain — aur retention turant gir jaata hai.",
    },
    {
      n: "02",
      type: "Proof",
      text: "Maine 3 alag opening styles test kiye. Ek simple twist ne viewers ko end tak rok kar rakha.",
    },
    {
      n: "03",
      type: "Direct Question",
      text: "Kya aapka Short bhi intro ke baad swipe ho jaata hai kyunki opening mein tension nahi hoti?",
    },
  ],
  Hindi: [
    {
      n: "01",
      type: "Contradiction",
      text: "ज़्यादातर क्रिएटर्स अपलोड से पहले यह 3-सेकंड चेक छोड़ देते हैं — और दर्शक तुरंत आगे बढ़ जाते हैं।",
    },
    {
      n: "02",
      type: "Proof",
      text: "मैंने तीन अलग ओपनिंग हुक परखे। एक ही तरीका बार-बार पूरा वीडियो दिखाने में कामयाब रहा।",
    },
    {
      n: "03",
      type: "Direct Question",
      text: "क्या आपके शॉर्ट्स भी शुरुआत में ही स्किप हो जाते हैं क्योंकि हुक में तुरंत सवाल नहीं बनता?",
    },
  ],
};

function InteractiveShortsPreview() {
  const navigate = useNavigate();
  const [lang, setLang] = useState<Lang>("Hinglish");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const shouldReduce = useReducedMotion();

  const hooks = HOOKS_BY_LANG[lang];
  const activeHook = hooks[selectedIdx] || hooks[0];

  const scenes = [
    { n: "01", label: "Hook", time: "0–3s", script: activeHook.text, note: "Tight close-up, zero intro" },
    {
      n: "02",
      label: "Payoff",
      time: "3–22s",
      script: "Break down the exact tension point with crisp visual B-roll and on-screen keyword pops.",
      note: "Cut every 1.8–2.5s",
    },
    {
      n: "03",
      label: "CTA",
      time: "22–30s",
      script: "End on a crisp takeaway that loops cleanly back into the opening line.",
      note: "9:16 safe-zone caption",
    },
  ];

  return (
    <div>
      <div className="wl-card" style={{ overflow: "hidden" }}>
        <div
          style={{
            padding: "12px 16px",
            borderBottom: "1px solid var(--wl-border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <span className="wl-mono" style={{ fontSize: 11, color: "var(--wl-muted)", letterSpacing: "0.05em" }}>
            PICK HOOK & LANGUAGE
          </span>
          <div style={{ display: "inline-flex", gap: 4 }}>
            {(["English", "Hinglish", "Hindi"] as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={lang === l}
                onClick={() => setLang(l)}
                className={`wl-chip ${lang === l ? "active" : ""}`}
                style={{ minHeight: 28, padding: "4px 10px", fontSize: 11.5 }}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div role="radiogroup" aria-label="Select Shorts hook variant">
          {hooks.map((hook, i) => {
            const selected = i === selectedIdx;
            return (
              <button
                key={`${lang}-${hook.n}`}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setSelectedIdx(i)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  display: "flex",
                  gap: 12,
                  alignItems: "flex-start",
                  padding: "14px 16px",
                  border: "none",
                  borderBottom: i < hooks.length - 1 ? "1px solid var(--wl-border)" : "none",
                  background: selected ? "var(--wl-elevated)" : "transparent",
                  position: "relative",
                  cursor: "pointer",
                  transition: "background 150ms ease",
                }}
              >
                {selected && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: 3,
                      background: "var(--wl-select)",
                    }}
                  />
                )}
                <span
                  className="wl-mono"
                  style={{ fontSize: 11, color: selected ? "var(--wl-select-ink)" : "var(--wl-dim)", paddingTop: 2 }}
                >
                  {hook.n}
                </span>
                <span
                  style={{
                    flex: 1,
                    fontSize: 13.5,
                    color: selected ? "var(--wl-text)" : "var(--wl-muted)",
                    lineHeight: 1.55,
                  }}
                >
                  {hook.text}
                </span>
                <span
                  className="wl-mono"
                  style={{
                    fontSize: 10.5,
                    color: selected ? "var(--wl-select-ink)" : "var(--wl-dim)",
                    whiteSpace: "nowrap",
                    paddingTop: 2,
                  }}
                >
                  {selected ? "Selected" : hook.type}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live-linked storyboard */}
      <div className="wl-card" style={{ overflow: "hidden", marginTop: 12 }}>
        <div
          style={{
            padding: "10px 16px",
            borderBottom: "1px solid var(--wl-border)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <span className="wl-mono" style={{ fontSize: 11, color: "var(--wl-muted)", letterSpacing: "0.05em" }}>
            LIVE STORYBOARD ({lang.toUpperCase()})
          </span>
          <button
            type="button"
            className="wl-btn wl-btn-secondary"
            style={{ padding: "5px 12px", minHeight: 30, fontSize: 12 }}
            onClick={() => navigate(`/auth?mode=register&intent=shorts&topic=${encodeURIComponent(activeHook.text)}`)}
          >
            Use hook {activeHook.n} <ArrowRight size={13} aria-hidden="true" />
          </button>
        </div>

        <div style={{ padding: 12, overflowX: "auto" }}>
          <div className="wave-storyboard" style={{ display: "flex", gap: 10 }}>
            {scenes.map((scene, i) => (
              <Fragment key={scene.n}>
                <div
                  style={{
                    flex: "1 1 160px",
                    background: "var(--wl-elevated)",
                    border: i === 0 ? "1px solid var(--wl-select-border)" : "1px solid var(--wl-border)",
                    borderRadius: 8,
                    padding: 12,
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    minWidth: 145,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "var(--wl-text)" }}>
                      <span className="wl-mono" style={{ color: "var(--wl-select-ink)", marginRight: 6, fontSize: 11 }}>
                        {scene.n}
                      </span>
                      {scene.label}
                    </span>
                    <span className="wl-mono" style={{ fontSize: 10, color: "var(--wl-dim)" }}>
                      {scene.time}
                    </span>
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={i === 0 ? `${lang}-${selectedIdx}` : scene.n}
                      initial={shouldReduce ? false : { opacity: 0.4 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.16 }}
                      style={{ fontSize: 12, color: "var(--wl-muted)", lineHeight: 1.5, flex: 1 }}
                    >
                      {scene.script}
                    </motion.p>
                  </AnimatePresence>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--wl-dim)",
                      paddingTop: 6,
                      borderTop: "1px solid var(--wl-border)",
                    }}
                  >
                    {scene.note}
                  </div>
                </div>
                {i < scenes.length - 1 && (
                  <div
                    aria-hidden="true"
                    style={{ display: "flex", alignItems: "center", color: "var(--wl-dim)", fontSize: 15 }}
                  >
                    →
                  </div>
                )}
              </Fragment>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ShortsStudio() {
  const shouldReduce = useReducedMotion();

  return (
    <section id="shorts-studio" className="wl-section" style={{ borderTop: "1px solid var(--wl-border)" }}>
      <div className="wl-container">
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 56, alignItems: "start" }}
          className="grid-cols-1 md:grid-cols-2"
        >
          <motion.div
            initial={{ opacity: 0, y: shouldReduce ? 0 : 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: "easeOut" }}
            viewport={{ once: true, margin: "-80px" }}
            className="order-2 md:order-1"
          >
            <InteractiveShortsPreview />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: shouldReduce ? 0 : 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.06, ease: "easeOut" }}
            viewport={{ once: true, margin: "-80px" }}
            className="order-1 md:order-2"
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
              Shorts Studio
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
              Try a different opening.
            </h2>
            <p style={{ fontSize: 15, color: "var(--wl-muted)", lineHeight: 1.7, marginBottom: 34 }}>
              Pick a language and an opening line. Watch the first scene change in the storyboard below.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
              {shortsFacts.map((fact) => (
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
        </div>
      </div>
    </section>
  );
}
