import { useId } from "react";

const ink = "#1d1817";
const paper = "#fff1ce";

function Typewriter() {
  return (
    <g transform="rotate(-7 145 88)">
      <path d="M77 70h124l-5 35 20 29v15H64v-15l20-29z" fill={ink} />
      <rect x="61" y="69" width="160" height="9" rx="4" fill={ink} />
      <path className="sheet" d="M96 87l-8-64h94q12 23 10 64z" fill={paper} />
      <g className="sheet" stroke={ink} strokeWidth="2.5">
        <path d="M105 38h32M106 48h62M107 54h67M108 60h39" />
        <path d="M152 60h18" stroke="#dc4d2e" />
      </g>
      <rect x="75" y="76" width="132" height="32" rx="6" fill={ink} />
      <path d="M80 87h39l9 9h27l10-9h36l-3 18H84zM85 110h111l13 25H70z" fill="var(--tone)" />
      {[0, 1, 2].map((y) => (
        <g key={y}>
          {Array.from({ length: 13 }, (_, i) => (
            <circle key={i} cx={89 + i * 8.6 - y * 3 + i * y * 0.23} cy={115 + y * 7} r="3" fill={ink} />
          ))}
        </g>
      ))}
      <path d="M109 141h62" stroke={paper} strokeWidth="4" />
    </g>
  );
}

function Finder() {
  return (
    <g transform="translate(143 88) rotate(13)">
      <path d="M-6-62v-9h12v9M-8-71a11 11 0 1 1 16 0" fill="none" stroke={ink} strokeWidth="5" />
      <circle cy="6" r="64" fill={ink} />
      <circle r="60" fill={paper} stroke={ink} strokeWidth="5" />
      <circle r="51" fill="none" stroke={ink} strokeWidth="6" strokeDasharray="1.6 3.74" />
      <path fill={ink} d="M-45 0l38-7L0-45 7-7 45 0 7 7 0 45-7 7z" />
      <g className="needle">
        <path d="M-34 36L-10-10 34-36 10 10z" fill={ink} stroke={paper} strokeWidth="2" />
        <path d="M-10-10L34-36 10 10z" fill="#e54c22" />
        <circle r="6" fill={paper} stroke={ink} strokeWidth="3" />
      </g>
    </g>
  );
}

function Photographs() {
  return (
    <g>
      <g transform="rotate(-14 136 88)">
        <rect x="60" y="39" width="147" height="101" fill={ink} />
        <path d="M65 45h136v77H65z" fill="#ef8653" />
      </g>
      <g transform="rotate(9 151 83)">
        <g className="print-front">
          <rect x="80" y="32" width="148" height="103" fill={paper} />
          <path fill="#604373" d="M87 39h134v74H87z" />
          <circle cx="169" cy="72" r="24" fill="#ffbd62" />
          <path d="M87 92l32-35 28 28 23-13 27 19 24-20v42H87z" fill="#cb7563" />
          <path d="M87 92l19-11 34 19 27-13 12 2 42-32v56H87z" fill={ink} />
          <path d="M89 124h41m78 0h12" stroke={ink} strokeWidth="3" />
        </g>
      </g>
    </g>
  );
}

function Camera() {
  return (
    <g transform="rotate(-6 143 90)" fill={ink}>
      <path d="M121 120h24l22 42h-12l-21-35-8 35h-11z" />
      {[103, 162].map((x) => (
        <g key={x} transform={`translate(${x} 54)`}>
          <g className="reel-wheel">
            <circle r="31" />
            <circle r="26" stroke="var(--tone)" fill="none" />
            {[0, 1, 2, 3, 4].map((i) => (
              <circle key={i} cy="-16" r="7" transform={`rotate(${i * 72})`} fill="var(--tone)" />
            ))}
            <circle r="3" fill={paper} />
          </g>
        </g>
      ))}
      <rect x="74" y="81" width="117" height="51" rx="8" />
      <path d="M53 88h28v10H53zm132 9h15l28-15v48l-28-15h-15z" />
      <path stroke="var(--tone)" strokeWidth="2" d="M87 95h35m-35 6h35m-35 6h35m44-12v24" />
      <circle cx="144" cy="106" r="8" fill="#ff5d39" />
    </g>
  );
}

const objects = { script: Typewriter, angle: Finder, package: Photographs, short: Camera };

export default function StudioPrint({ kind }: { kind: keyof typeof objects }) {
  const Drawing = objects[kind];
  const lines = useId();
  return (
    <svg className="studio-print" aria-hidden="true" viewBox="0 0 280 166" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id={lines} width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 0h4" stroke={ink} strokeWidth="1.2" opacity=".4" />
        </pattern>
      </defs>
      <circle cx="141" cy="92" r="77" fill={paper} opacity=".33" />
      <path d="M-4 105l55-37 20 9 46-16 58 31 56-34 51 29v85H-4z" fill={ink} opacity=".16" />
      <path d="M-4 84l54 28 18-4 72 31 67-32 26-3 52-26v91H-4z" fill={`url(#${lines})`} />
      <path d="M0 129l29-7 56 19 74 12 70-17 51-26v61H0z" fill={ink} opacity=".34" />
      <g className="print-object">
        <Drawing />
      </g>
      <path d="M47 65l2 10 8 2-8 2-2 10-2-10-8-2 8-2zm179-40 2 8 7 2-7 2-2 9-2-9-7-2 7-2z" fill={paper} />
      <rect width="100%" height="100%" fill={`url(#${lines})`} opacity=".19" />
    </svg>
  );
}
