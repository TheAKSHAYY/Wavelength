import { Finder, Cinema, Draft, Frames } from "../../lib/studioIcons";
import { ArrowRight, Check } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useNavigate } from "react-router-dom";

const InteractiveWorkbench = lazy(() => import("./InteractiveWorkbench"));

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
    title: "Which would you click?",
    description: "Pick A or B to preview the title and thumbnail together.",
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
  const [showExamples, setShowExamples] = useState(false);
  const [stage, setStage] = useState(1);
  const [choice, setChoice] = useState(0);
  const [language, setLanguage] = useState(0);
  const navigate = useNavigate();
  const current = stages[stage];
  const launch = (intent: string, topic: string) =>
    navigate("/auth?" + new URLSearchParams({ mode: "register", intent, topic }));
  return (
    <section className="wave-width wave-section" id="examples">
      <div className="tour-heading">
        <h2>From idea to <em>first take.</em></h2>
        <p>Sample project · Filming Bareilly on a phone</p>
      </div>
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
            {["Research this idea", "Design this thumbnail", "Write this script", "Plan this Short"][stage]} <ArrowRight size={17} />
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
            <figure className="sample-cover">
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
              <figcaption>
                <span className="sample-version">{choice === 0 ? "A" : "B"}</span>
                {titles[choice]}
              </figcaption>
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
      <details className="wave-more" onToggle={e => { if(e.currentTarget.open) setShowExamples(true); }}>
        <summary>Explore three more sample projects</summary>
        {showExamples && <Suspense fallback={<p role="status">Loading examples…</p>}><InteractiveWorkbench onLaunch={launch} /></Suspense>}
      </details>
    </section>
  );
}

