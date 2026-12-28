import { useToast } from "../components/ui";
import { useState, type FormEvent } from "react";
import { clearUserLocalPhotos } from "../lib/localPhotoCache";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  AudioLines,
  SlidersHorizontal,
  LayoutGrid,
  type LucideIcon,
  CalendarDays,
  BarChart3,
  Copy,
  ExternalLink,
  Github,
  Globe,
  Link2,
  Linkedin,
  Loader2,
  Lock,
  MessageSquare,
  Pencil,
  Plus,
  ShieldCheck,
  Twitter,
  UserRound,
  X,
  Youtube,
} from "lucide-react";
import { useStore } from "../lib/store";
import { toneLabel } from "../lib/creator";
import { voices } from "../lib/channelSetup";
import type { User, SocialLinks } from "../types";
import CreatorAvatar from "../components/CreatorAvatar";
import Sunset from "../components/Sunset";
import StudioDialog from "../components/StudioDialog";
import "../styles/profile.css";

const AVATAR_COLORS = [
  { name: "Sunset", value: "#FF6B4A" },
  { name: "Indigo", value: "#6366f1" },
  { name: "Sky Blue", value: "#0ea5e9" },
  { name: "Emerald", value: "#10b981" },
  { name: "Amber", value: "#f59e0b" },
  { name: "Rose Pink", value: "#ec4899" },
  { name: "Purple", value: "#a855f7" },
  { name: "Crimson", value: "#ef4444" },
  { name: "Teal", value: "#14b8a6" },
];

const POPULAR_NICHES = [
  "Personal Finance & Investing",
  "Tech Reviews & Tutorials",
  "Health, Fitness & Nutrition",
  "Cooking & Food Stories",
  "Gaming & Esports",
  "Education & Exam Prep",
  "Travel & Filmmaking",
  "Business & Entrepreneurship",
];

const LINKS = [
  ["website", "Website", Globe, "https://yourwebsite.com"],
  ["twitter", "X / Twitter", Twitter, "@username or https://x.com/username"],
  ["linkedin", "LinkedIn", Linkedin, "https://linkedin.com/in/username"],
  ["github", "GitHub", Github, "https://github.com/username"],
  ["discord", "Discord", MessageSquare, "Username or invite link"],
  ["youtube", "YouTube", Youtube, "https://youtube.com/@channel"],
] as const;

const GOALS = [
  "1 video / week",
  "2 videos / week",
  "3+ videos / week",
  "Daily Shorts + Weekly Long",
  "Bi-weekly In-depth Project",
];
const EDITORS = { identity: "Edit profile", channel: "Channel preferences", links: "Edit links" };
type Editor = keyof typeof EDITORS;

function httpLink(value?: string) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol)) return url.href;
  } catch {
    return "";
  }
  return "";
}

function CardHeading({
  icon: Icon,
  title,
  editLabel,
  onEdit,
}: {
  icon: LucideIcon;
  title: string;
  editLabel?: string;
  onEdit?: () => void;
}) {
  return (
    <div className="profile-title">
      <h2>
        <Icon aria-hidden="true" size={19} />
        {title}
      </h2>
      {onEdit && (
        <button type="button" aria-label={editLabel} title={editLabel} onClick={onEdit}>
          <Pencil size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function ProfileEditor({
  user,
  section,
  onClose,
  onSaved,
}: {
  user: User;
  section: Editor;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { updateProfile } = useStore();
  const [name, setName] = useState(user.name);
  const [color, setColor] = useState(user.avatar_color || AVATAR_COLORS[0].value);
  const [preview, setPreview] = useState(user.avatar_url || "");
  const [photo, setPhoto] = useState(user.avatar_url || "");
  const [bio, setBio] = useState(user.bio || "");
  const [tone, setTone] = useState(user.tone || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const read = (key: string) => String(fields.get(key) ?? "").trim();
    let patch: Partial<User>;
    if (section === "identity") {
      if (!name.trim()) return setError("Enter your display name.");
      if (photo.trim() && !httpLink(photo.trim()))
        return setError("Use a photo URL starting with https:// or http://.");
      patch = {
        name: name.trim(),
        handle: read("handle").replace(/^@+/, ""),
        channel_name: read("channel_name"),
        bio: bio.trim(),
        avatar_url: photo.trim(),
        avatar_color: color,
      };
    } else if (section === "channel") {
      patch = {
        niche: read("niche"),
        target_audience: read("target_audience"),
        tone,
        upload_goal: read("upload_goal"),
        ...(read("creator_brief") !== (user.creator_brief || "") ? { creator_brief: read("creator_brief") } : {}),
        youtube_channel_id: read("youtube_channel_id"),
      };
    } else {
      const links: SocialLinks = {};
      for (const [key, label] of LINKS) {
        let value = read(key);
        if (!value) continue;
        if (key === "twitter" && /^@[a-zA-Z0-9_]+$/.test(value)) value = "https://x.com/" + value.slice(1);
        if (key !== "discord" && !httpLink(value))
          return setError("Enter a full " + label + " link starting with https:// or http://.");
        links[key] = value;
      }
      patch = { social_links: links };
    }
    setError("");
    setSaving(true);
    try {
      await updateProfile(patch);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save changes. Try again.");
      setSaving(false);
    }
  }
  return (
    <StudioDialog label={EDITORS[section]} onClose={onClose}>
      <form onSubmit={save} className="profile-form profile-editor" onChange={() => setError("")}>
        <header>
          <h2>{EDITORS[section]}</h2>
          <button type="button" className="icon-btn" aria-label="Close editor" onClick={onClose} disabled={saving}>
            <X size={18} />
          </button>
        </header>
        <div className="profile-editor-body">
          <fieldset disabled={saving}>
          {section === "identity" && (
            <>
              <div className="profile-palette">
                <span className="profile-face">
                  <CreatorAvatar user={{ name, avatar_color: color, avatar_url: preview }} />
                </span>
                <div>
                  <strong>Initials color</strong>
                  <div>
                    {AVATAR_COLORS.map((c) => (
                      <button
                        type="button"
                        key={c.value}
                        aria-label={c.name}
                        title={c.name}
                        aria-pressed={color.toLowerCase() === c.value.toLowerCase()}
                        style={{ backgroundColor: c.value }}
                        onClick={() => setColor(c.value)}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <label>
                Display name
                <input
                  name="name"
                  className="input"
                  autoComplete="name"
                  value={name}
                  required
                  maxLength={60}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <div className="profile-pair">
                <label>
                  Channel name
                  <input
                    name="channel_name"
                    className="input"
                    maxLength={100}
                    placeholder="Your YouTube channel"
                    defaultValue={user.channel_name}
                  />
                </label>
                <label>
                  Handle
                  <input
                    name="handle"
                    className="input"
                    placeholder="@yourhandle"
                    maxLength={60}
                    defaultValue={user.handle}
                  />
                </label>
              </div>
              <label>
                Bio
                <textarea
                  className="input"
                  placeholder="What do you create and who do you make it for?"
                  rows={3}
                  maxLength={500}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
                <small>{bio.length} / 500</small>
              </label>
              <label>
                Photo URL (optional)
                <input
                  className="input"
                  type="url"
                  maxLength={500}
                  value={photo}
                  placeholder="https://example.com/photo.jpg"
                  onChange={(e) => setPhoto(e.target.value)}
                  onBlur={() => setPreview(httpLink(photo))}
                />
                <small>Leave blank to use your initials.</small>
              </label>
            </>
          )}
          {section === "channel" && (
            <>
              <small>
                Saving updates defaults for new ideas, titles, thumbnails, and scripts. Existing project overrides stay intact.
              </small>
              <label>
                What do you make videos about?
                <input
                  name="niche"
                  className="input"
                  placeholder="e.g. Street photography on a phone"
                  list="channel-niches"
                  maxLength={200}
                  defaultValue={user.niche}
                />
              </label>
              <datalist id="channel-niches">
                {POPULAR_NICHES.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
              <label>
                Who are your videos for?
                <input
                  name="target_audience"
                  className="input"
                  maxLength={200}
                  defaultValue={user.target_audience}
                  placeholder="e.g. First-time filmmakers"
                />
              </label>
              <label>
                How should the video sound?
                <select className="input" value={tone} onChange={(e) => setTone(e.target.value)}>
                  <option value="">Choose a tone</option>
                  {tone && !voices.some(([id]) => id === tone) && <option value={tone}>{tone}</option>}
                  {voices.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
                <small>{voices.find(([id]) => id === tone)?.[2]}</small>
              </label>
              <label>
                How often do you want to post? (optional)
                <select className="input" name="upload_goal" defaultValue={user.upload_goal || ""}>
                  <option value="">Choose a schedule</option>
                  {user.upload_goal && !GOALS.includes(user.upload_goal) && <option>{user.upload_goal}</option>}
                  {GOALS.map((goal) => (
                    <option key={goal}>{goal}</option>
                  ))}
                </select>
              </label>
              <label>
                Anything AI should include or avoid? (optional)
                <textarea className="input" name="creator_brief" defaultValue={user.creator_brief} maxLength={500}
                  placeholder="Use examples from small Indian cities. Explain settings in everyday Hindi. Avoid clickbait." />
                <small>Shared with the AI when you generate content. Keep personal details out.</small>
              </label>
              <label>
                YouTube channel ID (optional)
                <input
                  name="youtube_channel_id"
                  className="input"
                  defaultValue={user.youtube_channel_id}
                  placeholder="UC…"
                  maxLength={100}
                />
                <small>Optional. Used to show your recent uploads in Analytics.</small>
              </label>
            </>
          )}
          {section === "links" &&
            LINKS.map(([key, label, Icon, example]) => (
              <label key={key}>
                <span>
                  <Icon size={16} />
                  {label}
                </span>
                <input
                  name={key}
                  className="input"
                  maxLength={300}
                  placeholder={example}
                  defaultValue={user.social_links?.[key]}
                />
              </label>
            ))}
          </fieldset>
        </div>
        <footer>
          {error && <p role="alert">{error}</p>}
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? (
              <>
                <Loader2 size={16} className="spin" />
                Saving…
              </>
            ) : (
              "Save changes"
            )}
          </button>
        </footer>
      </form>
    </StudioDialog>
  );
}

function Security({ user }: { user: User }) {
  const { updatePassword } = useStore();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [dataError, setDataError] = useState("");
  const [exportDone, setExportDone] = useState(false);

  async function handleExport() {
    setExporting(true);
    setDataError("");
    setExportDone(false);
    try {
      const resp = await fetch("/api/auth/export", { credentials: "include" });
      if (!resp.ok) throw new Error("Could not export your account data.");
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "wavelength-account-export.json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportDone(true);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : "Could not export your account data.");
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteAccount(e: FormEvent) {
    e.preventDefault();
    if (!deletePassword) return;
    if (!window.confirm("Permanently delete your Wavelength account and all saved projects? This cannot be undone.")) return;
    setDeleting(true);
    setDataError("");
    try {
      const resp = await fetch("/api/auth/account", {
        method: "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: deletePassword }),
      });
      const body = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) throw new Error(body.error || "Could not delete account.");
      await clearUserLocalPhotos(user.id);
      window.dispatchEvent(new Event("auth:expired"));
    } catch (err) {
      setDataError(err instanceof Error ? err.message : "Could not delete account.");
    } finally {
      setDeleting(false);
    }
  }
  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("new"));
    if (password !== data.get("confirm")) return setError("New passwords do not match.");
    setSaving(true);
    try {
      await updatePassword(String(data.get("current")), password);
      form.reset();
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="profile-columns">
      <form
        className="card profile-form"
        onSubmit={change}
        onChange={() => {
          setSaved(false);
          setError("");
        }}
      >
        <CardHeading title="Change password" icon={Lock} />
        <fieldset disabled={saving}>
          {[
            ["current", "Current password"],
            ["new", "New password"],
            ["confirm", "Confirm new password"],
          ].map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                className="input"
                type="password"
                required
                minLength={key === "current" ? 1 : 8}
                maxLength={128}
                name={key}
                autoComplete={key === "current" ? "current-password" : "new-password"}
              />
              {key === "new" && <small>Use at least 8 characters.</small>}
            </label>
          ))}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        {saved && <p role="status">Password updated.</p>}
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <Lock size={15} />
          {saving ? "Updating…" : "Update password"}
        </button>
      </form>
      <section className="card">
        <CardHeading title="Account details" icon={ShieldCheck} />
        <dl>
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Creator ID</dt>
            <dd>{user.id}</dd>
          </div>
          <div>
            <dt>Session</dt>
            <dd>Signed in</dd>
          </div>
        </dl>
      </section>
      <section className="card profile-form">
        <CardHeading title="Your data & account deletion" icon={ShieldCheck} />
        <p style={{ fontSize: 13.5, color: "var(--text-secondary)", margin: 0 }}>
          Download a JSON copy of your profile and workspace projects anytime, or permanently delete your account and cascaded workspace records.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleExport()} disabled={exporting}>
            {exporting ? "Exporting…" : "Export my data (.json)"}
          </button>
          {exportDone && <small role="status" style={{ color: "var(--accent-mint)" }}>Export downloaded.</small>}
        </div>
        <form onSubmit={(e) => void handleDeleteAccount(e)} style={{ display: "grid", gap: 8, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
          <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 600 }}>
            Confirm current password to permanently delete account
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Current password"
              maxLength={128}
            />
          </label>
          <button
            type="submit"
            className="btn btn-secondary btn-sm"
            disabled={!deletePassword || deleting}
            style={{ justifySelf: "start", color: "var(--accent-red)", borderColor: "var(--accent-red-border)" }}
          >
            {deleting ? "Deleting…" : "Delete my account"}
          </button>
        </form>
        {dataError && <p role="alert" style={{ color: "var(--accent-red)", fontSize: 13, margin: 0 }}>{dataError}</p>}
      </section>
    </div>
  );
}

const tabs = [
  ["Overview", UserRound],
  ["Activity", BarChart3],
  ["Security", ShieldCheck],
] as const;
export default function ProfilePage() {
  const { user, state } = useStore();
  const [tab, setTab] = useState<string>("Overview");
  const [editor, setEditor] = useState<Editor | null>(null);
  const { toast } = useToast();
  if (!user) return null;
  const profile = { ...user, niche: user.niche || state.niche };
  const channelId = user.youtube_channel_id?.trim();
  const handle = user.handle?.replace(/^@+/, "");
  const channelUrl = channelId
    ? "https://www.youtube.com/channel/" + encodeURIComponent(channelId)
    : httpLink(user.social_links?.youtube) || (handle ? "https://www.youtube.com/@" + encodeURIComponent(handle) : "");
  const joined = user.created_at && new Date(user.created_at);
  const links = LINKS.filter(([key]) => user.social_links?.[key]);
  const tone = voices.find(([id]) => id === user.tone)?.[1] || toneLabel(user.tone);
  const hasPreferences = Boolean(profile.niche || profile.target_audience || tone || user.upload_goal || user.creator_brief);
  const stats = [
    ["Projects", state.projects.length],
    ["Saved ideas", state.savedIdeas.length],
    ["Video ideas", state.ideas.length],
    ["Saved titles", state.titles.length],
    ["Calendar entries", state.calendar.length],
    ["Tracked channels", state.competitors.length],
    ["Keywords", state.keywords.length],
    ["Script drafts", state.script || Object.keys(state.planScripts || {}).length ? "Active" : "None"],
  ];
  function edit(section: Editor) {
    setEditor(section);
  }
  async function copyId() {
    if (!channelId) return;
    try {
      await navigator.clipboard.writeText(channelId);
      toast("Channel ID copied.");
    } catch {
      toast("Select the channel ID to copy it manually.", "error");
    }
  }
  return (
    <div className="creator-profile page-enter">
      <header className="profile-heading card">
        <div className="profile-cover">
          <Sunset />
          <span>Creator profile</span>
        </div>
        <div className="profile-identity">
          <span className="profile-face">
            <CreatorAvatar user={profile} />
          </span>
          <div className="profile-name">
            <h1>{user.name}</h1>
            <div>
              {user.channel_name && <strong>{user.channel_name}</strong>}
              {handle && <span>@{handle}</span>}
              {joined && Number.isFinite(joined.valueOf()) && (
                <span>
                  <CalendarDays size={14} />
                  Joined {joined.toLocaleDateString("en", { month: "short", year: "numeric" })}
                </span>
              )}
            </div>
          </div>
          <div className="profile-actions">
            {channelUrl && (
              <a href={channelUrl} target="_blank" rel="noreferrer" className="btn btn-secondary">
                <Youtube size={17} />
                View channel
                <ExternalLink size={14} />
              </a>
            )}
            <button className="btn btn-primary" onClick={() => edit("identity")}>
              <Pencil size={15} />
              Edit profile
            </button>
          </div>
        </div>
        <nav aria-label="Profile sections">
          {tabs.map(([label, Icon]) => (
            <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}>
              <Icon size={16} />
              {label}
            </button>
          ))}
        </nav>
      </header>
      {tab === "Overview" && (
        <div className="profile-columns">
          <section className="card voice-summary">
            <div>
              <h2>How your studio writes</h2>
              <p>{profile.niche ? "Topics around "+profile.niche : "Topics from your video idea"}{user.target_audience ? " for "+user.target_audience : ""}{tone ? " · "+tone : ""}.</p>
              <small>{user.creator_brief ? "Your creator brief also guides AI suggestions." : "Add a sample phrase or words to avoid in your creator brief."}</small>
            </div>
            <button className="btn btn-secondary" onClick={()=>edit("channel")}>Personalize results</button>
          </section>
          <div className="profile-stack">
            <section className="card">
              <CardHeading
                title="Channel preferences"
                icon={SlidersHorizontal}
                editLabel="Edit channel preferences"
                onEdit={hasPreferences ? () => edit("channel") : undefined}
              />
              {!hasPreferences ? (
                <>
                  <p>Tell us what you make and who watches it to get more relevant suggestions.</p>
                  <button className="profile-link" onClick={() => edit("channel")}>
                    <Plus size={16} />
                    Set preferences
                  </button>
                </>
              ) : (
                <dl className="profile-preferences">
                  {[
                    ["What do you make videos about?", profile.niche],
                    ["Who are your videos for?", user.target_audience],
                    ["How should the video sound?", tone],
                    ["Posting schedule (optional)", user.upload_goal],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value || <button onClick={() => edit("channel")}>Add answer</button>}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {user.creator_brief && <div className="profile-brief"><strong>Notes for AI</strong><p>{user.creator_brief}</p></div>}
              {hasPreferences && (
                <Link className="profile-link" to="/research">
                  Find ideas for your channel <ArrowUpRight size={15} />
                </Link>
              )}
            </section>
            <section className="card">
              <CardHeading
                title="About"
                icon={AudioLines}
                editLabel="Edit bio"
                onEdit={user.bio ? () => edit("identity") : undefined}
              />
              {user.bio ? (
                <p className="profile-bio">{user.bio}</p>
              ) : (
                <>
                  <p>Tell viewers what you create and what they’ll find on your channel.</p>
                  <button className="profile-link" onClick={() => edit("identity")}>
                    <Plus size={16} />
                    Add a bio
                  </button>
                </>
              )}
            </section>
          </div>
          <div className="profile-stack">
            <section className="card">
              <CardHeading
                title="YouTube"
                icon={Youtube}
                editLabel="Edit YouTube channel"
                onEdit={channelId ? () => edit("channel") : undefined}
              />
              {channelId ? (
                <>
                  <p className="profile-channel-label">Channel ID</p>
                  <div className="profile-channel">
                    <code>{channelId}</code>
                    <button aria-label="Copy channel ID" className="icon-btn" onClick={copyId}>
                      <Copy size={15} />
                    </button>
                  </div>
                  <Link to="/analytics" className="profile-link">
                    Open analytics <ArrowUpRight size={16} />
                  </Link>
                </>
              ) : (
                <>
                  <p>Add your channel ID to see recent uploads in Analytics.</p>
                  <button className="profile-link" onClick={() => edit("channel")}>
                    <Plus size={16} />
                    Add channel ID
                  </button>
                </>
              )}
            </section>
            <section className="card">
              <CardHeading
                title="Links"
                icon={Link2}
                editLabel="Edit links"
                onEdit={links.length ? () => edit("links") : undefined}
              />
              {links.length ? (
                <ul className="profile-links">
                  {links.map(([key, label, Icon]) => {
                    const value = user.social_links?.[key];
                    const href = httpLink(value);
                    return (
                      <li key={key}>
                        {href ? (
                          <a href={href} target="_blank" rel="noreferrer">
                            <Icon size={17} />
                            <span>
                              {label}
                              <small>{value}</small>
                            </span>
                            <ArrowUpRight size={15} />
                          </a>
                        ) : (
                          <span>
                            <Icon size={17} aria-hidden="true" />
                            <span>
                              {label}
                              <small>{value}</small>
                            </span>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <>
                  <p>Keep your website and social profiles together.</p>
                  <button className="profile-link" onClick={() => edit("links")}>
                    <Plus size={16} />
                    Add links
                  </button>
                </>
              )}
            </section>
          </div>
        </div>
      )}
      {tab === "Activity" && (
        <div className="profile-columns">
          <section className="card profile-activity">
            <CardHeading title="Workspace activity" icon={BarChart3} />
            <dl className="profile-metrics">
              {stats.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="card">
            <CardHeading title="Studio shortcuts" icon={LayoutGrid} />
            <ul className="profile-links">
              {[
                ["Projects", "/projects"],
                ["Find video ideas", "/research"],
                ["Titles & thumbnails", "/packaging"],
                ["Write a script", "/script"],
                ["Plan a Short", "/shorts"],
                ["Calendar", "/calendar"],
              ].map(([label, path]) => (
                <li key={path}>
                  <Link to={path}>
                    {label}
                    <ArrowUpRight size={16} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      {tab === "Security" && <Security user={user} />}
      {editor && (
        <ProfileEditor
          user={profile}
          section={editor}
          onClose={() => setEditor(null)}
          onSaved={() => {
            toast("Changes saved.");
            setEditor(null);
          }}
        />
      )}
    </div>
  );
}
