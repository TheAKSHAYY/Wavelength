import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, AudioLines, Check, Loader2 } from "lucide-react";
import { useStore } from "../lib/store";
import { missingQuestions, voices } from "../lib/channelSetup";
import type { User } from "../types";

export default function ChannelSetup({ user }: { user: User }) {
  const { updateProfile, setState } = useStore();
  const [questions] = useState(() => missingQuestions(user));
  const [index, move] = useState(0);
  const [answers, setAnswers] = useState<Partial<User>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const question = questions[index];
  const field = question.field;
  const last = index === questions.length - 1;
  const answer = answers[field] || "";
  const select = (value: string) => setAnswers({ ...answers, [field]: value });
  const skip = () => setState({ channelSetupDone: true });
  useEffect(() => {
    heading.current?.focus();
  }, [index]);

  async function next() {
    if (saving || !answer.trim()) return;
    if (!last) return move(index + 1);
    setSaving(true);
    setError(false);
    try {
      await updateProfile(answers);
      skip();
    } catch {
      setError(true);
      setSaving(false);
    }
  }

  return (
    <main className="channel-setup">
      <div className="setup-shell">
        <aside className="setup-photo">
          <div>
            <AudioLines size={26} aria-hidden /> Wavelength
          </div>
          <p>
            Your channel,
            <br />
            <em>your voice.</em>
          </p>
        </aside>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void next();
          }}
        >
          <div className="setup-row">
            <span>
              Question {index + 1} of {questions.length}
            </span>
            <button type="button" disabled={saving} onClick={skip}>
              Skip setup
            </button>
          </div>
          <div className="setup-progress" aria-hidden>
            {questions.map((q, i) => (
              <i key={q.field} data-filled={i <= index} />
            ))}
          </div>
          <h1 tabIndex={-1} ref={heading} id="setup-question">
            {question.title}
          </h1>
          <p>{question.hint}</p>
          <div role="group" aria-labelledby="setup-question" className="setup-options" key={field}>
            {field === "tone" ? (
              voices.map(([id, label, description]) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={answer === id}
                  disabled={saving}
                  onClick={() => select(id)}
                >
                  <span>
                    {label}
                    <small>{description}</small>
                  </span>
                  {answer === id && <Check size={18} />}
                </button>
              ))
            ) : (
              <>
                {question.examples.map((item) => (
                  <button
                    type="button"
                    key={item}
                    aria-pressed={answer === item}
                    disabled={saving}
                    onClick={() => select(item)}
                  >
                    {item}
                  </button>
                ))}
                <input
                  className="input"
                  maxLength={200}
                  value={answer}
                  aria-label={question.title}
                  disabled={saving}
                  onChange={(event) => select(event.target.value)}
                  placeholder={question.placeholder}
                />
              </>
            )}
          </div>
          {error && (
            <p role="alert" className="setup-error">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>Couldn’t save your answers. Your choices are still here — try again or skip for now.</span>
            </p>
          )}
          <div className="setup-row">
            {index > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setError(false);
                  move(index - 1);
                }}
              >
                <ArrowLeft size={16} /> Back
              </button>
            )}
            <button className="btn btn-primary" type="submit" disabled={!answer.trim() || saving}>
              {saving ? "Saving…" : last ? "Save & continue" : "Continue"}
              {saving ? <Loader2 className="spin" size={18} /> : <ArrowRight size={18} />}
            </button>
          </div>
          <small>AI uses these answers for suggestions. Change them anytime in Creator Profile.</small>
        </form>
      </div>
    </main>
  );
}
