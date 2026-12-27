import { CalendarDays, Mic2, NotebookPen } from "lucide-react";

const steps = [
  {
    icon: NotebookPen,
    title: "Give your idea context",
    text: "Start a project with a topic, a format and your audience. Set your channel’s tone so the AI has a starting point for each draft.",
  },
  {
    icon: Mic2,
    title: "Make the draft yours",
    text: "Choose a hook, edit the script and ask the AI copilot for a tighter opening. For Shorts, rehearse each line in the teleprompter.",
  },
  {
    icon: CalendarDays,
    title: "Prepare for upload",
    text: "Download your thumbnail as a 1280 × 720 JPEG, export your production notes and put the upload date on your content calendar.",
  },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="wave-section wave-width">
      <div className="wave-label">How it works</div>
      <h2>Keep the whole video in <em>one project.</em></h2>
      <div className="wave-steps">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <article key={title}>
            <div>
              <Icon size={26} />
              <span>0{i + 1}</span>
            </div>
            <h3>{title}</h3>
            <p>{text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

