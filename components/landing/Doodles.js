// components/landing/Doodles.js — small hand-drawn SVG scenes used on the landing page
// (the three "How it works" steps, the CTA decorations) and in loading states.
const INK = "#111111";
const BLUE = "#A8D4F5";
const SOFT = "#DCEEFF";
const line = { stroke: INK, strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" };

/** Step 1: a PDF page with an upload arrow. */
export function UploadDoodle(props) {
  return (
    <svg viewBox="0 0 200 150" fill="none" aria-hidden="true" {...props}>
      <path d="M62 18 H118 L144 44 V132 H62 Z" fill="#fff" {...line} />
      <path d="M118 18 V44 H144" fill={SOFT} {...line} />
      <rect x="74" y="88" width="46" height="22" rx="5" fill={BLUE} {...line} strokeWidth={2.4} />
      <text x="97" y="104" textAnchor="middle" fontFamily="var(--font-heading)" fontWeight="800" fontSize="13" fill={INK}>PDF</text>
      <path d="M76 58 H126 M76 70 H112" {...line} strokeWidth={2.4} />
      <g className="float">
        <circle cx="160" cy="98" r="22" fill={BLUE} {...line} />
        <path d="M160 108 V88 M151 96 L160 87 L169 96" {...line} />
      </g>
    </svg>
  );
}

/** Step 2: a topic list with one topic picked. */
export function ChooseDoodle(props) {
  return (
    <svg viewBox="0 0 200 150" fill="none" aria-hidden="true" {...props}>
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x="34" y={22 + i * 38} width="132" height="28" rx="10" fill={i === 1 ? BLUE : "#fff"} {...line} strokeWidth={2.6} />
          <circle cx="52" cy={36 + i * 38} r="6" fill={i === 1 ? INK : "#fff"} {...line} strokeWidth={2.2} />
          <path d={`M66 ${36 + i * 38} H${i === 1 ? 140 : 124}`} {...line} strokeWidth={2.4} />
        </g>
      ))}
      <g className="float d2">
        <path d="M150 74 L176 100 L162 102 L170 118 L162 122 L154 106 L144 114 Z" fill="#fff" {...line} strokeWidth={2.6} />
      </g>
    </svg>
  );
}

/** Step 3: a whiteboard with a drawing and a play button. */
export function WatchDoodle(props) {
  return (
    <svg viewBox="0 0 200 150" fill="none" aria-hidden="true" {...props}>
      <rect x="22" y="16" width="156" height="104" rx="10" fill="#fff" {...line} />
      <path d="M60 120 L48 140 M140 120 L152 140" {...line} />
      <path className="draw-once" d="M42 92 C56 60 70 60 82 80 C94 100 108 98 120 64" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <circle cx="140" cy="44" r="12" fill={BLUE} {...line} strokeWidth={2.6} />
      <path d="M42 36 H96 M42 48 H80" {...line} strokeWidth={2.4} />
      <g className="float d3">
        <circle cx="160" cy="104" r="22" fill={BLUE} {...line} />
        <path d="M154 94 L170 104 L154 114 Z" fill={INK} {...line} strokeWidth={2} />
      </g>
    </svg>
  );
}

/** A hand-drawn arrow connecting the steps. */
export function ArrowDoodle(props) {
  return (
    <svg viewBox="0 0 64 30" fill="none" aria-hidden="true" {...props}>
      <path d="M4 20 C20 4 40 4 56 16" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeDasharray="5 6" />
      <path d="M48 8 L57 16 L46 20" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Light bulb (CTA decoration). */
export function BulbDoodle(props) {
  return (
    <svg viewBox="0 0 120 140" fill="none" aria-hidden="true" {...props}>
      <path d="M60 18 C30 18 18 42 22 62 C26 82 42 88 44 106 H76 C78 88 94 82 98 62 C102 42 90 18 60 18 Z" fill={BLUE} {...line} />
      <path d="M46 116 H74 M50 126 H70" {...line} />
      <path d="M50 76 L60 58 L70 76" {...line} strokeWidth={2.6} />
      <path d="M60 2 V8 M16 22 L22 28 M104 22 L98 28" {...line} />
    </svg>
  );
}

/** Stack of books (CTA decoration). */
export function BooksDoodle(props) {
  return (
    <svg viewBox="0 0 140 110" fill="none" aria-hidden="true" {...props}>
      <rect x="14" y="70" width="112" height="26" rx="4" fill={BLUE} {...line} />
      <rect x="24" y="46" width="96" height="24" rx="4" fill="#fff" {...line} />
      <rect x="10" y="22" width="116" height="24" rx="4" fill={SOFT} {...line} />
      <path d="M36 46 V70 M44 46 V70 M22 88 H118" {...line} strokeWidth={2.2} />
      <path d="M100 22 V40 L106 35 L112 40 V22" fill={BLUE} {...line} strokeWidth={2.4} />
    </svg>
  );
}

/** Pencil writing a squiggle — the looping "working on it" animation. */
export function WritingDoodle(props) {
  return (
    <svg viewBox="0 0 180 130" fill="none" aria-hidden="true" {...props}>
      <rect x="14" y="10" width="152" height="104" rx="14" fill="#fff" {...line} />
      <g className="draw-loop" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M34 40 H120" />
        <path d="M34 60 H140" />
        <path d="M34 80 C48 66 60 92 74 78 C88 64 98 90 112 76" />
        <circle cx="140" cy="86" r="10" stroke={INK} />
      </g>
      <g transform="rotate(30 150 40)">
        <g className="float d2">
          <rect x="128" y="30" width="44" height="14" rx="3" fill={BLUE} {...line} strokeWidth={2.4} />
          <path d="M128 30 L114 37 L128 44 Z" fill="#fff" {...line} strokeWidth={2.4} />
        </g>
      </g>
    </svg>
  );
}

/** A friendly PDF document icon for the upload area. */
export function PdfDoodle(props) {
  return (
    <svg viewBox="0 0 92 110" fill="none" aria-hidden="true" {...props}>
      <path d="M8 6 H60 L86 32 V104 H8 Z" fill="#fff" {...line} />
      <path d="M60 6 V32 H86" fill={SOFT} {...line} />
      <path d="M20 46 H64 M20 58 H56" {...line} strokeWidth={2.6} />
      <rect x="16" y="70" width="52" height="24" rx="6" fill={BLUE} {...line} strokeWidth={2.6} />
      <text x="42" y="87" textAnchor="middle" fontFamily="var(--font-heading)" fontWeight="800" fontSize="14" fill={INK}>PDF</text>
    </svg>
  );
}
