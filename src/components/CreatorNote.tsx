import { SlidersHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import { projectPreferences } from "../lib/creator";
import { useStore } from "../lib/store";

export default function CreatorNote({ audience, tone, planning = false }: { audience?: string; tone?: string; planning?: boolean }) {
  const { user, activeProject } = useStore();
  const prefs = projectPreferences(user, planning ? null : activeProject);
  const details = [
    user?.niche,
    audience ?? prefs.audience,
    tone ?? prefs.tone,
    planning && user?.upload_goal,
    user?.creator_brief && "your AI brief",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="creator-note">
      <SlidersHorizontal size={15} aria-hidden="true" />
      {details ? (
        <span>
          <strong>Tailored to </strong>
          {details}
        </span>
      ) : (
        <Link to="/profile">Set your audience and voice in Creator Profile</Link>
      )}
    </div>
  );
}
