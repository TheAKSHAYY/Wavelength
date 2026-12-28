import { Finder, Cinema, Draft, Frames } from "../../lib/studioIcons";
import { Check } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Monitor, Smartphone } from "lucide-react";
import { getBackdropDataUrl, type BackdropPreset } from "../../lib/thumbnailBackdrops";

type StudioTab = "packaging" | "shorts" | "script";

interface DemoTopic {
  id: string;
  label: string;
  topic: string;
  title: string;
  framework: string;
  overlay: string;
  hook: string;
  scriptOpening: string;
  outline: string[];
  accentTag: string;
  backdrop: BackdropPreset;
  isLightThumb?: boolean;
}

const DEMO_TOPICS: DemoTopic[] = [
  {
    id: "upi",
    label: "UPI Business Model",
    topic: "How UPI works at zero transaction fee",
    title: "How India Runs Billions of Free Payments (And Who Actually Pays)",
    framework: "Curiosity Gap",
    overlay: "WHO PAYS ₹0?",
    hook: "Every time you scan a ₹20 chai QR code, banks still pay server costs — so why is UPI still free?",
    scriptOpening:
      "Start with a live coffee shop payment sound, cut straight to the cost chart, then reveal the three hidden incentives keeping UPI free at scale.",
    outline: [
      "0:00 — Pattern-interrupt hook (₹0 vs card fees)",
      "0:35 — The MDR cost banks quietly absorb",
      "2:40 — Merchant ecosystem & lending flywheel",
    ],
    accentTag: "Finance",
    backdrop: "cobalt-chart",
  },
  {
    id: "food",
    label: "Street Food Margin",
    topic: "How street food vendors price dishes for profit",
    title: "I Broke Down a Street Food Stall's Real Profit Margin",
    framework: "Personal Proof",
    overlay: "REAL PROFIT?",
    hook: "A ₹40 plate looks cheap — until you count rent, gas, and wastage at 9 PM.",
    scriptOpening:
      "Open on the sizzling pan close-up, overlay ingredient cost chips one by one, and land on the surprising net margin after wastage.",
    outline: [
      "0:00 — ₹40 plate teardown hook",
      "0:45 — Ingredient vs hidden overhead math",
      "3:10 — Turnover speed beats big margins",
    ],
    accentTag: "Business",
    backdrop: "coral-burst",
  },
  {
    id: "sleep",
    label: "Focus & Sleep",
    topic: "The morning habit ruining focus before noon",
    title: "Stop Doing This in Your First 15 Minutes Awake",
    framework: "Mistakes to Avoid",
    overlay: "FIRST 15 MIN",
    hook: "If you check notifications before drinking water, your focus peak already dropped before work started.",
    scriptOpening:
      "Contrast a frantic phone-scroll opening with a calm 3-step daylight routine backed by simple practical takeaways viewers can test tomorrow.",
    outline: [
      "0:00 — Scroll trap hook",
      "0:40 — Why novelty spikes crash deep focus",
      "2:20 — Simple 3-step reset to test tomorrow",
    ],
    accentTag: "Wellness",
    backdrop: "light-editorial",
    isLightThumb: true,
  },
];

const STUDIO_TABS: Array<{ id: StudioTab; label: string; icon: typeof Frames; route: string }> = [
  { id: "packaging", label: "Title & Thumbnail", icon: Frames, route: "packaging" },
  { id: "shorts", label: "Shorts Studio", icon: Cinema, route: "shorts" },
  { id: "script", label: "Script Studio", icon: Draft, route: "script" },
];

function InteractiveWorkbench({ onLaunch }: { onLaunch: (intent: StudioTab, topic: string) => void }) {
  const [activeTab, setActiveTab] = useState<StudioTab>("packaging");
  const [topicId, setTopicId] = useState<string>(DEMO_TOPICS[0].id);
  const [feedMode, setFeedMode] = useState<"desktop" | "mobile">("desktop");
  const shouldReduce = useReducedMotion();

  const current = DEMO_TOPICS.find((t) => t.id === topicId) || DEMO_TOPICS[0];

  return (
    <div className="wl-card" style={{ overflow: "hidden", textAlign: "left" }}>
      {/* Browser chrome + live studio tab bar */}
      <div
        style={{
          background: "var(--wl-elevated)",
          borderBottom: "1px solid var(--wl-border)",
          padding: "10px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", gap: 6 }} aria-hidden="true">
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#F87171", opacity: 0.85 }} />
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#FBBF24", opacity: 0.85 }} />
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#34D399", opacity: 0.85 }} />
          </div>
          <span className="wl-mono" style={{ fontSize: 11.5, color: "var(--wl-dim)" }}>
            wavelength / {activeTab}
          </span>
        </div>

        {/* Interactive mode switcher */}
        <div
          role="tablist"
          aria-label="Preview studio"
          style={{
            display: "inline-flex",
            background: "var(--wl-bg)",
            border: "1px solid var(--wl-border)",
            borderRadius: 8,
            padding: 3,
            gap: 2,
          }}
        >
          {STUDIO_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                aria-label={tab.label}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  position: "relative",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "6px 12px",
                  borderRadius: 6,
                  border: "none",
                  background: "transparent",
                  color: selected ? "var(--wl-select-ink)" : "var(--wl-muted)",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  zIndex: 1,
                  transition: "color 150ms ease",
                }}
              >
                {selected && (
                  <motion.span
                    layoutId="hero-tab-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: 6,
                      background: "var(--wl-select-dim)",
                      border: "1px solid var(--wl-select-border)",
                      zIndex: -1,
                    }}
                  />
                )}
                <Icon size={13} aria-hidden="true" />
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Topic chips strip */}
      <div
        style={{
          padding: "12px 16px",
          borderBottom: "1px solid var(--wl-border)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 10,
          background: "rgba(255, 255, 255, 0.01)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="wl-mono" style={{ fontSize: 11, color: "var(--wl-dim)", textTransform: "uppercase" }}>
            Try topic:
          </span>
          {DEMO_TOPICS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={topicId === t.id}
              onClick={() => setTopicId(t.id)}
              className={`wl-chip ${topicId === t.id ? "active" : ""}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === "packaging" && (
          <div
            style={{
              display: "inline-flex",
              gap: 4,
              background: "var(--wl-bg)",
              border: "1px solid var(--wl-border)",
              borderRadius: 8,
              padding: 2,
            }}
          >
            <button
              type="button"
              aria-pressed={feedMode === "desktop"}
              aria-label="Desktop feed preview"
              onClick={() => setFeedMode("desktop")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                padding: "4px 8px",
                borderRadius: 6,
                border: "none",
                background: feedMode === "desktop" ? "var(--wl-select-dim)" : "transparent",
                color: feedMode === "desktop" ? "var(--wl-select-ink)" : "var(--wl-dim)",
                fontSize: 11.5,
                cursor: "pointer",
              }}
            >
              <Monitor size={12} aria-hidden="true" /> Desktop
            </button>
            <button
              type="button"
              aria-pressed={feedMode === "mobile"}
              aria-label="Mobile feed preview"
              onClick={() => setFeedMode("mobile")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                padding: "4px 8px",
                borderRadius: 6,
                border: "none",
                background: feedMode === "mobile" ? "var(--wl-select-dim)" : "transparent",
                color: feedMode === "mobile" ? "var(--wl-select-ink)" : "var(--wl-dim)",
                fontSize: 11.5,
                cursor: "pointer",
              }}
            >
              <Smartphone size={12} aria-hidden="true" /> Mobile
            </button>
          </div>
        )}
      </div>

      {/* Live interactive canvas */}
      <div style={{ padding: "22px 20px", minHeight: 270 }}>
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeTab}-${topicId}`}
            initial={shouldReduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduce ? {} : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            {activeTab === "packaging" && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: feedMode === "mobile" ? "1fr" : "minmax(0, 1.15fr) minmax(0, 1fr)",
                  gap: 20,
                  alignItems: "center",
                  maxWidth: feedMode === "mobile" ? 380 : "100%",
                  margin: "0 auto",
                }}
                className="grid-cols-1 md:grid-cols-2"
              >
                {/* Real illustrated 16:9 thumbnail template preview */}
                <div
                  style={{
                    containerType: "inline-size",
                    aspectRatio: "16 / 9",
                    border: "1px solid rgba(255,255,255,0.14)",
                    borderRadius: 10,
                    position: "relative",
                    overflow: "hidden",
                    boxShadow: "0 16px 36px rgba(0,0,0,0.45)",
                  }}
                >
                  <img
                    src={getBackdropDataUrl(current.backdrop)}
                    alt={`${current.label} illustrated template`}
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
                      background: current.isLightThumb
                        ? "linear-gradient(90deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 65%)"
                        : "linear-gradient(90deg, rgba(5,5,8,0.72) 0%, rgba(5,5,8,0.4) 48%, rgba(5,5,8,0) 76%)",
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      top: "6%",
                      left: "4%",
                      padding: "0.7cqw 1.5cqw",
                      borderRadius: "0.6cqw",
                      background: current.isLightThumb ? "#0B0B0F" : "#FFE600",
                      color: current.isLightThumb ? "#FFE600" : "#0B0B0F",
                      fontSize: "2.1cqw",
                      fontWeight: 900,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                    }}
                    className="wl-mono"
                  >
                    {current.accentTag} · TEMPLATE
                  </div>
                  <div
                    style={{
                      position: "absolute",
                      left: "5%",
                      bottom: "14%",
                      maxWidth: "62%",
                      fontFamily: "'Anton', Impact, sans-serif",
                      fontSize: "8.8cqw",
                      letterSpacing: "0.03em",
                      color: current.isLightThumb ? "#0B0B0F" : "#FFE600",
                      WebkitTextStroke: current.isLightThumb ? "0.14cqw #FFFFFF" : "0.28cqw #000000",
                      paintOrder: "stroke fill",
                      textShadow: current.isLightThumb ? "none" : "0.3cqw 0.45cqw 0 rgba(0,0,0,0.75)",
                      lineHeight: 0.98,
                      textTransform: "uppercase",
                    }}
                  >
                    {current.overlay}
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <span
                    className="wl-mono"
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: "var(--wl-select-ink)",
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                    }}
                  >
                    Framework: {current.framework}
                  </span>
                  <div
                    style={{
                      fontFamily: "'Space Grotesk', sans-serif",
                      fontSize: 20,
                      fontWeight: 700,
                      lineHeight: 1.25,
                    }}
                  >
                    “{current.title}”
                  </div>
                  <p style={{ fontSize: 13.5, color: "var(--wl-muted)", lineHeight: 1.6 }}>
                    Pairs curiosity-driven phrasing with a short 2–3 word overlay pill exported server-side at 1280×720
                    JPEG.
                  </p>
                  <div>
                    <button
                      type="button"
                      className="wl-btn wl-btn-secondary"
                      onClick={() => onLaunch("packaging", current.topic)}
                    >
                      Sign up to try this title <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "shorts" && (
              <div
                style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}
                className="grid-cols-1 md:grid-cols-2"
              >
                <div
                  style={{
                    background: "var(--wl-bg)",
                    border: "1px solid var(--wl-border)",
                    borderRadius: 10,
                    padding: 18,
                  }}
                >
                  <div className="wl-mono" style={{ fontSize: 11, color: "var(--wl-select-ink)", marginBottom: 8 }}>
                    SELECTED HOOK (0–3s)
                  </div>
                  <p style={{ fontSize: 16, fontWeight: 600, color: "var(--wl-text)", lineHeight: 1.45 }}>
                    “{current.hook}”
                  </p>
                  <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <span className="wl-mono" style={{ fontSize: 11, color: "var(--wl-dim)" }}>
                      9:16 safe-zone ready
                    </span>
                    <span style={{ color: "var(--wl-border-hi)" }}>·</span>
                    <span className="wl-mono" style={{ fontSize: 11, color: "var(--wl-dim)" }}>
                      EN / Hinglish / HI
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    background: "var(--wl-bg)",
                    border: "1px solid var(--wl-border)",
                    borderRadius: 10,
                    padding: 18,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: 14,
                  }}
                >
                  <div>
                    <div className="wl-mono" style={{ fontSize: 11, color: "var(--wl-muted)", marginBottom: 8 }}>
                      PRODUCTION DIRECTION
                    </div>
                    <p style={{ fontSize: 13.5, color: "var(--wl-muted)", lineHeight: 1.6 }}>{current.scriptOpening}</p>
                  </div>
                  <div>
                    <button
                      type="button"
                      className="wl-btn wl-btn-secondary"
                      onClick={() => onLaunch("shorts", current.topic)}
                    >
                      Sign up to plan this Short <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "script" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 10,
                  }}
                >
                  <div>
                    <span className="wl-mono" style={{ fontSize: 11, color: "var(--wl-select-ink)" }}>
                      RETENTION OUTLINE
                    </span>
                    <div
                      style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700, marginTop: 2 }}
                    >
                      {current.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="wl-btn wl-btn-secondary"
                    onClick={() => onLaunch("script", current.topic)}
                  >
                    Sign up to draft this script <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
                  {current.outline.map((line) => (
                    <div
                      key={line}
                      style={{
                        background: "var(--wl-bg)",
                        border: "1px solid var(--wl-border)",
                        borderRadius: 8,
                        padding: "12px 14px",
                        fontSize: 13,
                        color: "var(--wl-text)",
                      }}
                    >
                      {line}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

const stages = [
  {
    icon: Finder,
    label: "Research",
    title: "Find a question worth filming.",
    description: "Explore what viewers want to know and choose an angle for your video.",
    intent: "research",
  },
  {
    icon: Frames,
    label: "Title & thumbnail",
    title: "See what viewers will see.",
    description: "Compare title and cover pairs before you shoot. Try both options below.",
    intent: "packaging",
  },
  {
    icon: Draft,
    label: "Script",
    title: "Write an opening that sounds like you.",
    description: "Go from an outline to full narration. Read the same opening in three languages.",
    intent: "script",
  },
  {
    icon: Cinema,
    label: "Shorts",
    title: "Know what to film next.",
    description: "Break your idea into timed shots, then rehearse the voiceover with the studio teleprompter.",
    intent: "shorts",
  },
] as const;

const titles = [
  "I Shot a Short Film in Bareilly With Just My Phone",
  "Can I Make Bareilly Look Cinematic in 20 Minutes?",
];
const openings = [
  [
    "English",
    "I had one phone and twenty minutes of daylight. My first shot looked flat. Then the shop lights came on.",
  ],
  [
    "Hindi",
    "मेरे पास एक फ़ोन था और सूरज ढलने में बीस मिनट बचे थे। पहला शॉट फीका लगा। फिर दुकानों की बत्तियाँ जल उठीं।",
  ],
  [
    "Hinglish",
    "Mere paas ek phone tha aur daylight ke sirf bees minute bache the. Pehla shot flat laga. Phir dukaanon ki lights jal gayin.",
  ],
];
const shots = [
  ["00–03s", "Show the finished shot.", "I filmed this on my phone."],
  ["03–08s", "Pull back to reveal the busy street.", "Twenty minutes ago, it looked like this."],
  [
    "08–15s",
    "Match the daylight frame to the lights at dusk.",
    "Same street. Same camera. I just waited for the lights.",
  ],
];

export default function ProductTour() {
  const [stage, setStage] = useState(1);
  const [choice, setChoice] = useState(0);
  const [language, setLanguage] = useState(0);
  const navigate = useNavigate();
  const current = stages[stage];
  const launch = (intent: string, topic: string) =>
    navigate("/auth?" + new URLSearchParams({ mode: "register", intent, topic }));
  return (
    <section className="wave-width wave-section" id="examples">
      <h2>One topic. <em>See what you can make.</em></h2>
      <div className="wave-tabs" role="group" aria-label="Sample project steps">
        {stages.map(({ label, icon: Icon }, i) => (
          <button key={label} aria-pressed={i === stage} aria-controls="tour-output" onClick={() => setStage(i)}>
            <Icon size={18} />
            {label}
          </button>
        ))}
      </div>
      <div className="wave-preview" id="tour-output">
        <div className="wave-instructions" key={stage}>
          <h3>{current.title}</h3>
          <p>{current.description}</p>
          {stage === 1 &&
            titles.map((title, i) => (
              <button className="wave-option" key={title} aria-pressed={choice === i} onClick={() => setChoice(i)}>
                <b>{i ? "B" : "A"}</b>
                {title}
                {choice === i && <Check size={18} aria-hidden />}
              </button>
            ))}
          {stage === 2 && (
            <div className="wave-languages">
              {openings.map(([name], i) => (
                <button key={name} aria-pressed={language === i} onClick={() => setLanguage(i)}>
                  {name}
                </button>
              ))}
            </div>
          )}
          <button className="wave-text" onClick={() => launch(current.intent, titles[choice])}>
            Start with this topic <ArrowRight size={17} />
          </button>
        </div>
        <div className="wave-output" key={stage + "-" + choice + "-" + language} aria-live="polite">
          {stage === 0 && (
            <>
              <div className="wave-label">Viewer question</div>
              <h3>How do I film a busy market without expensive gear?</h3>
              <hr />
              <div className="wave-label">Video angle</div>
              <p>
                Film the same street twice, twenty minutes apart. Show how the shop lights change the scene without
                changing the camera.
              </p>
            </>
          )}
          {stage === 1 && (
            <figure>
              <img
                src={choice === 0 ? "/covers/bareilly-phone.webp" : "/covers/bareilly-dusk.webp"}
                loading="lazy"
                alt={
                  choice === 0
                    ? "Phone Only — filming a sunlit market street through a phone."
                    : "20 Minutes — a cycle rickshaw in a glowing market at dusk."
                }
                width={1280}
                height={720}
                decoding="async"
              />
              <figcaption>{titles[choice]}</figcaption>
            </figure>
          )}
          {stage === 2 && (
            <>
              <div className="wave-label">Scene 01 · Voiceover</div>
              <blockquote lang={["en", "hi", "hi-Latn"][language]}>“{openings[language][1]}”</blockquote>
              <hr />
              <p>Wide shot · Follow the last light down a market street.</p>
            </>
          )}
          {stage === 3 && (
            <ol>
              {shots.map(([time, shot, voice]) => (
                <li key={time}>
                  <time>{time}</time>
                  <div>
                    <strong>{shot}</strong>
                    <p>“{voice}”</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
      <details className="wave-more">
        <summary>Explore three more sample projects</summary>
        <InteractiveWorkbench onLaunch={launch} />
      </details>
    </section>
  );
}

