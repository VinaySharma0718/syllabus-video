"use client";
// components/MindMap.js — draws a course as a whiteboard-style mind map (SVG): the course in the
// middle, main themes branching left and right, ideas and details further out. Lines "draw in".
// Layout: a two-sided tree. Each subtree gets vertical space in proportion to how many leaves
// it has, so nothing overlaps; node widths are estimated from their text length.

const INK = "#111111";
const BRANCH_COLORS = ["#2f7fc1", "#111111", "#2f7fc1", "#111111", "#2f7fc1", "#111111", "#2f7fc1", "#111111"];
const ROW = 44; // vertical space per leaf
const GAP = 64; // horizontal gap between columns
const FONT = [24, 19, 17, 15];

const leaves = (n) => (n.children?.length ? n.children.reduce((sum, c) => sum + leaves(c), 0) : 1);
const textWidth = (label, depth) => label.length * FONT[depth] * (depth === 0 ? 0.62 : 0.5) + (depth <= 1 ? 34 : 20);

/** Lays out one side's branches top-to-bottom. Returns positioned nodes and edges. */
function layoutSide(branches, side, branchOffset) {
  const nodes = [];
  const edges = [];
  const total = branches.reduce((sum, b) => sum + leaves(b) + 0.6, -0.6);
  let cursor = -(total * ROW) / 2;

  function place(node, depth, top, color, parent) {
    const height = leaves(node) * ROW;
    const y = top + height / 2;
    const w = textWidth(node.label, depth);
    const me = { label: node.label, depth, x: 0, y, w, side, color }; // x is set once widths are known
    nodes.push(me);
    if (parent) edges.push({ from: parent, to: me, color });
    let childTop = top;
    for (const child of node.children || []) {
      place(child, depth + 1, childTop, color, me);
      childTop += leaves(child) * ROW;
    }
  }

  branches.forEach((b, i) => {
    place(b, 1, cursor, BRANCH_COLORS[(branchOffset + i) % BRANCH_COLORS.length], null);
    cursor += (leaves(b) + 0.6) * ROW;
  });
  return { nodes, edges };
}

/** Where a line leaves a node (its outer edge, towards the next level). */
function anchor(n, towardsChild) {
  if (n.depth === 0) return { x: n.x + (towardsChild ? Math.sign(towardsChild) * n.w / 2 : 0), y: n.y };
  const outward = n.side * (n.w / 2);
  return { x: n.x + (towardsChild ? outward : -outward), y: n.y };
}

export default function MindMap({ map, className = "" }) {
  const branches = map.children || [];
  const rightCount = Math.ceil(branches.length / 2);
  const right = layoutSide(branches.slice(0, rightCount), 1, 0);
  const left = layoutSide(branches.slice(rightCount), -1, rightCount);
  const root = { label: map.label, depth: 0, x: 0, y: 0, w: textWidth(map.label, 0), side: 0 };
  // Columns: each level sits just beyond the widest label of the level before it.
  for (const sideNodes of [right.nodes, left.nodes]) {
    const maxW = [root.w, 0, 0, 0];
    for (const n of sideNodes) maxW[n.depth] = Math.max(maxW[n.depth], n.w);
    const colX = [0];
    for (let d = 1; d <= 3; d++) colX[d] = colX[d - 1] + maxW[d - 1] / 2 + GAP + maxW[d] / 2;
    for (const n of sideNodes) n.x = n.side * colX[n.depth];
  }
  const nodes = [root, ...right.nodes, ...left.nodes];
  const edges = [...right.edges, ...left.edges];
  // Main branches connect to the centre.
  for (const n of nodes) if (n.depth === 1) edges.push({ from: root, to: n, color: n.color });

  // Fit the drawing.
  const pad = 30;
  const minX = Math.min(...nodes.map((n) => n.x - n.w / 2)) - pad;
  const maxX = Math.max(...nodes.map((n) => n.x + n.w / 2)) + pad;
  const minY = Math.min(...nodes.map((n) => n.y)) - 40;
  const maxY = Math.max(...nodes.map((n) => n.y)) + 40;

  return (
    <svg
      className={`mindmap ${className}`}
      viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
      role="img"
      aria-label={`Mind map of ${map.label}`}
    >
      {edges.map((e, i) => {
        const a = anchor(e.from, e.to.side || 1);
        const b = anchor(e.to, 0);
        const mid = (a.x + b.x) / 2;
        return (
          <path
            key={`e${i}`}
            className={`mm-edge d${e.to.depth}`}
            d={`M${a.x} ${a.y} C${mid} ${a.y} ${mid} ${b.y} ${b.x} ${b.y}`}
            pathLength="1"
            fill="none"
            stroke={e.color}
            strokeWidth={e.to.depth === 1 ? 3 : e.to.depth === 2 ? 2.2 : 1.6}
            strokeLinecap="round"
          />
        );
      })}
      {nodes.map((n, i) => (
        <g key={`n${i}`} className={`mm-node d${n.depth}`} transform={`translate(${n.x} ${n.y})`}>
          {n.depth <= 2 && (
            <rect
              x={-n.w / 2}
              y={n.depth === 0 ? -24 : n.depth === 1 ? -18 : -15}
              width={n.w}
              height={n.depth === 0 ? 48 : n.depth === 1 ? 36 : 30}
              rx={n.depth === 0 ? 24 : 12}
              fill={n.depth === 0 ? "#A8D4F5" : n.depth === 1 ? "#DCEEFF" : "#ffffff"}
              stroke={n.depth === 0 ? INK : n.color}
              strokeWidth={n.depth === 0 ? 2.5 : 1.8}
            />
          )}
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily={n.depth === 0 ? "var(--font-heading)" : "var(--font-hand)"}
            fontWeight={n.depth === 0 ? 800 : 400}
            fontSize={FONT[n.depth]}
            fill={INK}
          >
            {n.label}
          </text>
          {n.depth === 3 && (
            <line x1={-n.w / 2 + 6} x2={n.w / 2 - 6} y1={11} y2={11} stroke={n.color} strokeWidth="1.2" opacity="0.5" />
          )}
        </g>
      ))}
    </svg>
  );
}

/** A free mind map for syllabus courses, built from their topics (no AI call). */
export function mindmapFromTopics(courseTitle, topics) {
  const phrases = (summary) =>
    String(summary || "")
      .replace(/\.$/, "")
      .split(/,|;| and | including | such as /i)
      .map((p) => p.trim().split(/\s+/).slice(0, 5).join(" "))
      .filter((p) => p.length > 3)
      .slice(0, 2);
  const asBranch = (t) => ({ label: t.title, children: phrases(t.summary).map((label) => ({ label })) });
  let children;
  if (topics.length <= 8) {
    children = topics.map(asBranch);
  } else {
    // Many topics: group them into parts so the map stays readable.
    const size = Math.ceil(topics.length / 6);
    children = [];
    for (let i = 0; i < topics.length; i += size) {
      const group = topics.slice(i, i + size);
      children.push({ label: `Part ${children.length + 1}`, children: group.map((t) => ({ label: t.title })) });
    }
  }
  return { label: courseTitle || "Course", children };
}
