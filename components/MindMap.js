"use client";
// components/MindMap.js — an interactive, whiteboard-style mind map (SVG).
//   • Two-sided tree: the course in the middle, themes left and right, then concepts,
//     sub-concepts and examples further out (up to 4 levels).
//   • Click a node to open/close its branch and see its explanation (and "Open lesson").
//   • Zoom (buttons, Ctrl+scroll, pinch) and pan (drag). Search finds and reveals a node.
//   • Dashed cross-links connect related ideas on different branches.
// With `staticMode` it draws everything expanded, with no controls (used for PDFs).
import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Maximize2, Minus, Plus, Search, X } from "lucide-react";

const INK = "#111111";
const COLORS = ["#2f7fc1", "#111111", "#c2410c", "#2f7fc1", "#111111", "#c2410c", "#2f7fc1", "#111111"];
const ROW = 42;
const GAP = 56;
const FONT = [24, 19, 17, 15.5, 14];
const BOX_H = [50, 38, 32, 28, 0];

const textWidth = (label, depth) =>
  label.length * FONT[depth] * (depth === 0 ? 0.62 : 0.5) + (depth === 0 ? 40 : depth <= 2 ? 30 : 20);

/** Give every node a stable id ("0", "0.2", "0.2.1", …) and remember parents (for search). */
function indexTree(map) {
  const byId = new Map();
  (function walk(node, id, depth, parentId) {
    byId.set(id, { node, id, depth, parentId });
    (node.children || []).forEach((c, i) => walk(c, `${id}.${i}`, depth + 1, id));
  })(map, "0", 0, null);
  return byId;
}

/** Lay out the visible part of the tree. */
function layout(map, isOpen) {
  const root = { id: "0", label: map.label, note: map.note, depth: 0, x: 0, y: 0, w: textWidth(map.label, 0), side: 0, hidden: 0 };
  const nodes = [root];
  const edges = [];
  const visibleKids = (node, id) => (isOpen(id) ? (node.children || []).map((c, i) => [c, `${id}.${i}`]) : []);
  const leaves = (node, id) => {
    const kids = visibleKids(node, id);
    return kids.length ? kids.reduce((s, [c, cid]) => s + leaves(c, cid), 0) : 1;
  };

  const themes = (map.children || []).map((c, i) => [c, `0.${i}`]);
  const rightCount = Math.ceil(themes.length / 2);
  const sides = [
    [themes.slice(0, rightCount), 1, 0],
    [themes.slice(rightCount), -1, rightCount],
  ];
  for (const [branches, side, offset] of sides) {
    const sideNodes = [];
    const total = branches.reduce((s, [b, bid]) => s + leaves(b, bid) + 0.5, -0.5);
    let cursor = -(total * ROW) / 2;
    const place = (node, id, depth, top, color, parent) => {
      const height = leaves(node, id) * ROW;
      const kidsAll = node.children || [];
      const kids = visibleKids(node, id);
      const me = {
        id, label: node.label, note: node.note, depth, side, color,
        y: top + height / 2, x: 0, w: textWidth(node.label, Math.min(depth, 4)),
        hidden: kids.length ? 0 : kidsAll.length, total: kidsAll.length,
      };
      sideNodes.push(me);
      edges.push({ from: parent, to: me, color });
      let childTop = top;
      for (const [c, cid] of kids) {
        place(c, cid, depth + 1, childTop, color, me);
        childTop += leaves(c, cid) * ROW;
      }
    };
    branches.forEach(([b, bid], i) => {
      place(b, bid, 1, cursor, COLORS[(offset + i) % COLORS.length], root);
      cursor += (leaves(b, bid) + 0.5) * ROW;
    });
    // Columns: each level starts just beyond the widest label of the level before it.
    const maxW = [root.w, 0, 0, 0, 0];
    for (const n of sideNodes) maxW[n.depth] = Math.max(maxW[n.depth], n.w);
    const colX = [0];
    for (let d = 1; d <= 4; d++) colX[d] = colX[d - 1] + maxW[d - 1] / 2 + GAP + maxW[d] / 2;
    for (const n of sideNodes) n.x = side * colX[n.depth];
    nodes.push(...sideNodes);
  }
  return { nodes, edges };
}

const edgePoint = (n, outward) => ({ x: n.x + (n.depth === 0 ? Math.sign(outward) * n.w / 2 : (outward ? 1 : -1) * n.side * n.w / 2), y: n.y });

/** Which course topic (if any) a node is about — so it can link to the lesson. */
function topicIndexFor(label, topics) {
  if (!topics?.length) return -1;
  const l = label.toLowerCase();
  let i = topics.findIndex((t) => t.title.toLowerCase() === l);
  if (i === -1 && l.length > 5) i = topics.findIndex((t) => t.title.toLowerCase().includes(l) || l.includes(t.title.toLowerCase()));
  return i;
}

export default function MindMap({ map, topics = [], onOpenTopic, staticMode = false, className = "" }) {
  const byId = useMemo(() => indexTree(map), [map]);
  const [open, setOpen] = useState(() => new Set(["0", ...(map.children || []).map((_, i) => `0.${i}`)]));
  const [selected, setSelected] = useState(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [query, setQuery] = useState("");
  const drag = useRef(null);
  const svgRef = useRef(null);

  const isOpen = (id) => staticMode || open.has(id);
  const { nodes, edges } = layout(map, isOpen);
  const pos = new Map(nodes.map((n) => [n.label.toLowerCase(), n]));

  const pad = 40;
  const minX = Math.min(...nodes.map((n) => n.x - n.w / 2)) - pad;
  const maxX = Math.max(...nodes.map((n) => n.x + n.w / 2)) + pad;
  const minY = Math.min(...nodes.map((n) => n.y)) - 50;
  const maxY = Math.max(...nodes.map((n) => n.y)) + 50;
  const vbW = maxX - minX;
  const vbH = maxY - minY;
  // Small maps fit the frame; big (expanded) ones keep a readable size and scroll instead.
  const big = vbW > 1800;
  const frameRef = useRef(null);
  useEffect(() => {
    // When a big map opens, scroll so the course (the centre) is in view.
    const f = frameRef.current;
    if (f) f.scrollLeft = (f.scrollWidth - f.clientWidth) * ((0 - minX) / vbW);
  }, [big, vbW, minX]);

  function toggle(id) {
    const info = byId.get(id);
    setSelected(id);
    if (!info?.node.children?.length) return;
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        for (const key of [...next]) if (key === id || key.startsWith(`${id}.`)) next.delete(key);
        next.add("0");
      } else next.add(id);
      return next;
    });
  }

  function expandAll() {
    setOpen(new Set(byId.keys()));
  }
  function collapseAll() {
    setOpen(new Set(["0", ...(map.children || []).map((_, i) => `0.${i}`)]));
    setSelected(null);
  }

  function find(text) {
    const q = text.trim().toLowerCase();
    if (!q) return;
    const hit = [...byId.values()].find((v) => v.node.label.toLowerCase().includes(q));
    if (!hit) return;
    setOpen((prev) => {
      const next = new Set(prev);
      for (let p = hit.parentId; p; p = byId.get(p).parentId) next.add(p);
      return next;
    });
    setSelected(hit.id);
  }

  // Zoom around the centre of the view; pan by dragging.
  const zoom = (factor) => setView((v) => ({ ...v, k: Math.min(4, Math.max(0.4, v.k * factor)) }));
  function onWheel(e) {
    if (!e.ctrlKey) return; // plain scrolling scrolls the page; Ctrl+scroll (or pinch) zooms
    e.preventDefault();
    zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12);
  }
  function onPointerDown(e) {
    if (e.target.closest?.(".mm-node")) return;
    drag.current = { x: e.clientX, y: e.clientY, start: view };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e) {
    if (!drag.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scale = vbW / rect.width; // screen pixels → map units
    setView({ ...drag.current.start, x: drag.current.start.x + (e.clientX - drag.current.x) * scale, y: drag.current.start.y + (e.clientY - drag.current.y) * scale });
  }
  const onPointerUp = () => (drag.current = null);

  const sel = selected ? byId.get(selected) : null;
  const selTopic = sel ? topicIndexFor(sel.node.label, topics) : -1;
  const crumbs = [];
  for (let p = sel?.parentId; p; p = byId.get(p).parentId) crumbs.unshift(byId.get(p).node.label);

  const svg = (
    <svg
      ref={svgRef}
      className={`mindmap ${staticMode ? "static" : ""} ${className}`}
      viewBox={`${minX} ${minY} ${vbW} ${vbH}`}
      // Big (expanded) maps keep a readable size and scroll inside their frame instead of shrinking.
      style={staticMode ? undefined : { width: big ? `${Math.round(vbW * 0.74)}px` : "100%" }}
      role="img"
      aria-label={`Mind map of ${map.label}`}
      onWheel={staticMode ? undefined : onWheel}
      onPointerDown={staticMode ? undefined : onPointerDown}
      onPointerMove={staticMode ? undefined : onPointerMove}
      onPointerUp={staticMode ? undefined : onPointerUp}
      onPointerLeave={staticMode ? undefined : onPointerUp}
    >
      <g transform={`translate(${view.x} ${view.y}) translate(${(minX + vbW / 2) * (1 - view.k)} ${(minY + vbH / 2) * (1 - view.k)}) scale(${view.k})`}>
        {edges.map((e) => {
          const a = edgePoint(e.from, e.from.depth === 0 ? e.to.side : true);
          const b = edgePoint(e.to, false);
          const mid = (a.x + b.x) / 2;
          return (
            <path key={`e${e.to.id}`} className={`mm-edge d${Math.min(e.to.depth, 4)}`}
              d={`M${a.x} ${a.y} C${mid} ${a.y} ${mid} ${b.y} ${b.x} ${b.y}`} pathLength="1" fill="none"
              stroke={e.color} strokeWidth={Math.max(1.3, 3.4 - e.to.depth * 0.6)} strokeLinecap="round" />
          );
        })}

        {(map.links || []).map((l, i) => {
          const a = pos.get(l.from.toLowerCase());
          const b = pos.get(l.to.toLowerCase());
          if (!a || !b) return null; // one end is folded away
          const midX = (a.x + b.x) / 2;
          const midY = (a.y + b.y) / 2 - Math.max(40, Math.abs(a.x - b.x) * 0.12);
          return (
            <g key={`l${i}`} className="mm-link">
              <path d={`M${a.x} ${a.y} Q${midX} ${midY} ${b.x} ${b.y}`} fill="none" stroke="#7c3aed" strokeWidth="1.6" strokeDasharray="6 6" opacity="0.7" />
              {l.label && (
                <text x={midX} y={(a.y + b.y) / 4 + midY / 2} textAnchor="middle" fontFamily="var(--font-hand)" fontSize="14" fill="#7c3aed">{l.label}</text>
              )}
            </g>
          );
        })}

        {nodes.map((n) => {
          const d = Math.min(n.depth, 4);
          const isSel = selected === n.id;
          return (
            <g key={n.id} className={`mm-node d${d} ${isSel ? "selected" : ""}`} transform={`translate(${n.x} ${n.y})`}
              onClick={staticMode ? undefined : () => toggle(n.id)} role={staticMode ? undefined : "button"}
              tabIndex={staticMode ? undefined : 0}
              onKeyDown={staticMode ? undefined : (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), toggle(n.id))}
              aria-label={staticMode ? undefined : `${n.label}${n.hidden ? `, ${n.hidden} more ideas` : ""}`}>
              {d <= 3 ? (
                <rect x={-n.w / 2} y={-BOX_H[d] / 2} width={n.w} height={BOX_H[d]} rx={d === 0 ? 25 : 12}
                  fill={d === 0 ? "#A8D4F5" : d === 1 ? "#DCEEFF" : "#ffffff"}
                  stroke={isSel ? "#7c3aed" : d === 0 ? INK : n.color} strokeWidth={isSel ? 3 : d === 0 ? 2.6 : 1.8} />
              ) : (
                <line x1={-n.w / 2 + 4} x2={n.w / 2 - 4} y1={12} y2={12} stroke={isSel ? "#7c3aed" : n.color} strokeWidth="1.4" opacity="0.6" />
              )}
              <text textAnchor="middle" dominantBaseline="central"
                fontFamily={d === 0 ? "var(--font-heading)" : "var(--font-hand)"} fontWeight={d === 0 ? 800 : 400}
                fontSize={FONT[d]} fill={INK}>{n.label}</text>
              {n.hidden > 0 && !staticMode && (
                <g transform={`translate(${n.side * (n.w / 2 + 14)} 0)`} className="mm-more">
                  <circle r="11" fill="#fff" stroke={n.color} strokeWidth="1.6" />
                  <text textAnchor="middle" dominantBaseline="central" fontSize="11" fontWeight="700" fill={n.color}>+{n.hidden}</text>
                </g>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );

  if (staticMode) return svg;

  return (
    <div className="mm-wrap">
      <div className="mm-toolbar">
        <form className="mm-search" onSubmit={(e) => { e.preventDefault(); find(query); }}>
          <Search size={16} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an idea…" aria-label="Find an idea in the mind map" />
        </form>
        <div className="mm-buttons">
          <button type="button" className="btn btn-sm btn-ghost" onClick={expandAll}>Expand all</button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={collapseAll}>Collapse</button>
          <span className="mm-zoom">
            <button type="button" className="icon-btn" onClick={() => zoom(1 / 1.2)} aria-label="Zoom out"><Minus size={17} /></button>
            <button type="button" className="icon-btn" onClick={() => setView({ x: 0, y: 0, k: 1 })} aria-label="Fit to screen"><Maximize2 size={16} /></button>
            <button type="button" className="icon-btn" onClick={() => zoom(1.2)} aria-label="Zoom in"><Plus size={17} /></button>
          </span>
        </div>
      </div>

      <div className="mindmap-frame" ref={frameRef}>{svg}</div>
      <p className="mm-hint">Click an idea to open it and read more · drag to move · Ctrl + scroll or pinch to zoom</p>

      {sel && (
        <div className="mm-detail" role="region" aria-label="Selected idea">
          <button type="button" className="icon-btn mm-close" aria-label="Close" onClick={() => setSelected(null)}><X size={16} /></button>
          {crumbs.length > 0 && <p className="mm-crumbs">{crumbs.join(" › ")}</p>}
          <h3>{sel.node.label}</h3>
          {sel.node.note ? <p>{sel.node.note}</p> : <p className="muted">{sel.depth === 0 ? "The whole course." : "No extra explanation for this idea."}</p>}
          {sel.node.children?.length > 0 && (
            <p className="muted" style={{ fontSize: "0.88rem" }}>{sel.node.children.length} ideas inside: {sel.node.children.map((c) => c.label).join(", ")}</p>
          )}
          {selTopic !== -1 && onOpenTopic && (
            <button type="button" className="btn btn-sm btn-primary" onClick={() => onOpenTopic(selTopic)}>
              <BookOpen size={16} /> Open lesson: {topics[selTopic].title}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The map as an indented outline (readable in PDFs, however big the map is). */
export function MindMapOutline({ map }) {
  // Keyed by position ("0.2.1"), not by label: two sibling ideas can share a name, and
  // duplicate keys make React duplicate or drop elements.
  const render = (node, depth, path) => (
    <li key={path} className={`mmo-d${depth}`}>
      <strong>{node.label}</strong>
      {node.note && <span> — {node.note}</span>}
      {node.children?.length > 0 && <ul>{node.children.map((c, i) => render(c, depth + 1, `${path}.${i}`))}</ul>}
    </li>
  );
  return (
    <article className="sheet mm-outline">
      <header className="sheet-header">
        <span className="sheet-kind">Mind map outline</span>
        <h2 className="sheet-title">{map.label}</h2>
      </header>
      <ul>{(map.children || []).map((c, i) => render(c, 1, String(i)))}</ul>
      {map.links?.length > 0 && (
        <section className="sheet-section">
          <h3>Connections</h3>
          <ul>{map.links.map((l, i) => <li key={i}>{l.from} ↔ {l.to}{l.label ? ` (${l.label})` : ""}</li>)}</ul>
        </section>
      )}
      <footer className="sheet-footer">Made with LUMa</footer>
    </article>
  );
}

/** A free mind map for courses without a detailed one, built from their topics (no AI call). */
export function mindmapFromTopics(courseTitle, topics) {
  const phrases = (summary) =>
    String(summary || "")
      .replace(/\.$/, "")
      .split(/,|;| and | including | such as /i)
      .map((p) => p.trim().split(/\s+/).slice(0, 5).join(" "))
      .filter((p) => p.length > 3)
      .slice(0, 3);
  const asBranch = (t) => ({ label: t.title, note: t.summary, children: phrases(t.summary).map((label) => ({ label })) });
  let children;
  if (topics.length <= 8) {
    children = topics.map(asBranch);
  } else {
    const size = Math.ceil(topics.length / 6);
    children = [];
    for (let i = 0; i < topics.length; i += size) {
      const group = topics.slice(i, i + size);
      children.push({ label: `Part ${children.length + 1}`, children: group.map(asBranch) });
    }
  }
  return { label: courseTitle || "Course", children };
}
