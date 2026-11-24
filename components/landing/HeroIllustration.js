// components/landing/HeroIllustration.js — LUMA's hero artwork, drawn by hand as SVG:
// a student hugging a stack of books, surrounded by floating study doodles.
// Style: black ink outlines + light-blue fills (no stock images, crisp at any size).
// The "float" / "sway" classes (globals.css) make the doodles drift gently.

const INK = "#111111";
const BLUE = "#A8D4F5";
const SOFT = "#DCEEFF";
const line = { stroke: INK, strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" };

function Star({ x, y, s = 1, className = "float d3" }) {
  return (
    <path
      className={className}
      d={`M${x} ${y - 10 * s} Q${x + 2 * s} ${y - 2 * s} ${x + 10 * s} ${y} Q${x + 2 * s} ${y + 2 * s} ${x} ${y + 10 * s} Q${x - 2 * s} ${y + 2 * s} ${x - 10 * s} ${y} Q${x - 2 * s} ${y - 2 * s} ${x} ${y - 10 * s} Z`}
      fill={BLUE}
      {...line}
      strokeWidth={2.4}
    />
  );
}

function Dot({ x, y, r = 4 }) {
  return <circle cx={x} cy={y} r={r} fill="none" {...line} strokeWidth={2.2} />;
}

export default function HeroIllustration({ className = "hero-illustration" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 600 620"
      role="img"
      aria-label="Illustration of a student holding books, surrounded by study doodles"
    >
      {/* soft spotlight behind the student */}
      <circle cx="300" cy="330" r="200" fill={SOFT} />
      <ellipse cx="300" cy="580" rx="110" ry="12" fill={INK} opacity="0.08" />

      {/* ---------- doodles ---------- */}
      {/* graduation cap */}
      <g className="float">
        <path d="M58 92 L120 64 L182 92 L120 120 Z" fill={BLUE} {...line} />
        <path d="M88 106 V132 Q120 150 152 132 V106" fill="#fff" {...line} />
        <path d="M120 92 L166 108 V138" fill="none" {...line} />
        <circle cx="166" cy="144" r="6" fill={BLUE} {...line} strokeWidth={2.4} />
      </g>

      {/* atom */}
      <g transform="translate(508 124)">
        <g className="float d2">
        <ellipse rx="50" ry="17" fill="none" {...line} />
        <ellipse rx="50" ry="17" fill="none" {...line} transform="rotate(60)" />
        <ellipse rx="50" ry="17" fill="none" {...line} transform="rotate(-60)" />
        <circle r="9" fill={BLUE} {...line} />
        </g>
      </g>

      {/* light bulb */}
      <g transform="translate(408 58)">
        <g className="float d4">
        <path d="M0 -26 C-18 -26 -26 -12 -24 0 C-22 12 -12 16 -10 28 H10 C12 16 22 12 24 0 C26 -12 18 -26 0 -26 Z" fill={BLUE} {...line} />
        <path d="M-9 34 H9 M-6 40 H6" {...line} />
        <path d="M-5 10 L0 0 L5 10" fill="none" {...line} strokeWidth={2.4} />
        </g>
      </g>

      {/* pi and maths */}
      <text x="128" y="250" fontFamily="var(--font-hand)" fontSize="60" fill={INK} className="float d2">π</text>
      <text x="470" y="250" fontFamily="var(--font-hand)" fontSize="44" fill={INK} className="float d3">x²</text>
      <text x="404" y="470" fontFamily="var(--font-hand)" fontSize="50" fill={INK} className="float">A+</text>
      <text x="78" y="574" fontFamily="var(--font-hand)" fontSize="40" fill={INK} className="float d4">∑</text>

      {/* pencil */}
      <g transform="rotate(-38 96 340)">
        <g className="float d3">
        <rect x="46" y="328" width="84" height="24" rx="3" fill={BLUE} {...line} />
        <rect x="34" y="328" width="14" height="24" rx="3" fill="#fff" {...line} />
        <path d="M130 328 L156 340 L130 352 Z" fill="#fff" {...line} />
        <path d="M148 336 L156 340 L148 344 Z" fill={INK} />
        <path d="M58 340 H120" {...line} strokeWidth={2} opacity="0.6" />
        </g>
      </g>

      {/* ruler */}
      <g transform="rotate(16 120 470)">
        <g className="float d2">
        <rect x="58" y="452" width="128" height="34" rx="4" fill="#fff" {...line} />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <path key={i} d={`M${72 + i * 15} 452 V${i % 2 ? 462 : 468}`} {...line} strokeWidth={2.2} />
        ))}
        </g>
      </g>

      {/* flask */}
      <g className="float d4">
        <path d="M496 296 V326 L470 374 Q464 388 480 388 H544 Q560 388 554 374 L528 326 V296" fill="#fff" {...line} />
        <path d="M480 356 H544 L554 374 Q560 388 544 388 H480 Q464 388 470 374 Z" fill={BLUE} {...line} />
        <path d="M488 296 H536" {...line} />
        <circle cx="502" cy="342" r="4" fill="none" {...line} strokeWidth={2} />
        <circle cx="514" cy="330" r="3" fill="none" {...line} strokeWidth={2} />
      </g>

      {/* DNA */}
      <g transform="translate(534 540)">
        <g className="float d3">
        <path d="M-18 -50 C18 -30 18 -10 -18 10 C-54 30 -18 50 18 60" fill="none" {...line} />
        <path d="M18 -50 C-18 -30 -18 -10 18 10 C54 30 18 50 -18 60" fill="none" {...line} />
        <path d="M-10 -38 H10 M-12 -2 H12 M-12 22 H12 M-6 46 H6" {...line} strokeWidth={2.4} />
        </g>
      </g>

      <Star x={214} y={62} />
      <Star x={566} y={226} s={0.8} />
      <Star x={60} y={210} s={0.9} />
      <Star x={404} y={588} s={0.8} />
      <Dot x={250} y={40} />
      <Dot x={560} y={420} />
      <Dot x={40} y={400} r={5} />
      <Dot x={196} y={420} />
      <Dot x={380} y={150} r={3} />

      {/* ---------- the student ---------- */}
      <g className="sway">
        {/* legs */}
        <path d="M264 404 L254 548 H286 L300 424 Z" fill={SOFT} {...line} />
        <path d="M300 424 L314 548 H346 L338 404 Z" fill={SOFT} {...line} />
        {/* shoes */}
        <path d="M248 548 H290 Q298 548 298 558 V564 H236 Q236 548 248 548 Z" fill={BLUE} {...line} />
        <path d="M310 548 H352 Q364 548 364 564 H302 V558 Q302 548 310 548 Z" fill={BLUE} {...line} />
        {/* sweater */}
        <path d="M240 252 Q300 228 360 252 L374 412 Q300 428 226 412 Z" fill={BLUE} {...line} />
        <path d="M232 396 Q300 410 368 396" fill="none" {...line} strokeWidth={2.4} />
        {/* neck + collar */}
        <path d="M288 214 V240 H312 V214" fill="#fff" {...line} />
        <path d="M274 240 Q300 262 326 240" fill="#fff" {...line} />
        {/* ears, head */}
        <circle cx="247" cy="178" r="10" fill="#fff" {...line} />
        <circle cx="353" cy="178" r="10" fill="#fff" {...line} />
        <circle cx="300" cy="172" r="54" fill="#fff" {...line} />
        {/* curly hair */}
        <g fill={INK}>
          <path d="M246 170 C238 120 268 100 300 106 C334 98 364 122 354 170 C348 150 338 140 322 136 C306 148 276 152 258 142 C252 152 249 160 246 170 Z" />
          <circle cx="258" cy="122" r="17" />
          <circle cx="282" cy="106" r="18" />
          <circle cx="311" cy="104" r="18" />
          <circle cx="337" cy="116" r="17" />
          <circle cx="352" cy="140" r="12" />
          <circle cx="248" cy="144" r="12" />
        </g>
        <path d="M286 100 Q296 94 306 98" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity="0.7" />
        {/* glasses, eyes, cheeks, smile */}
        <circle cx="280" cy="178" r="15" fill="#fff" {...line} />
        <circle cx="322" cy="178" r="15" fill="#fff" {...line} />
        <path d="M295 177 Q301 172 307 177" fill="none" {...line} strokeWidth={2.6} />
        <circle cx="281" cy="180" r="4" fill={INK} />
        <circle cx="321" cy="180" r="4" fill={INK} />
        <ellipse cx="264" cy="200" rx="8" ry="4.5" fill={BLUE} />
        <ellipse cx="338" cy="200" rx="8" ry="4.5" fill={BLUE} />
        <path d="M288 204 Q301 215 314 204" fill="none" {...line} />
        {/* sleeves */}
        <path d="M242 254 C220 288 220 322 240 346 L262 332 C250 314 250 292 262 270 Z" fill={BLUE} {...line} />
        <path d="M358 254 C380 288 380 322 360 346 L338 332 C350 314 350 292 338 270 Z" fill={BLUE} {...line} />
        {/* stack of books */}
        <rect x="244" y="320" width="112" height="28" rx="4" fill={BLUE} {...line} />
        <path d="M252 338 H348" {...line} strokeWidth={2} />
        <rect x="254" y="296" width="96" height="24" rx="4" fill="#fff" {...line} />
        <path d="M266 296 V320 M274 296 V320" {...line} strokeWidth={2} />
        <rect x="240" y="272" width="120" height="24" rx="4" fill={SOFT} {...line} />
        <path d="M334 272 V290 L340 285 L346 290 V272" fill={BLUE} {...line} strokeWidth={2.4} />
        {/* hands */}
        <ellipse cx="246" cy="334" rx="13" ry="15" fill="#fff" {...line} />
        <ellipse cx="354" cy="334" rx="13" ry="15" fill="#fff" {...line} />
      </g>
    </svg>
  );
}
