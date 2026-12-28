import { Cinema, Draft, Finder, Frames } from "../lib/studioIcons";

const glyphs = { script: Draft, angle: Finder, package: Frames, short: Cinema };

export default function StudioPrint({ kind }: { kind: keyof typeof glyphs }) {
  const Icon = glyphs[kind];
  return (
    <span className="print-cover" aria-hidden="true">
      <span className="studio-print" />
      <Icon className="print-badge" size={18} />
    </span>
  );
}
