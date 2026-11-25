/* ============================================================
   Cubic Bézier path geometry & brush-stroke builders
   ============================================================ */

import { clamp, lerp, round, rr } from './utils.js';

export function cubicPoint(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y
  };
}

export function splitCubic(p0, p1, p2, p3, t) {
  const l = (a, b) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
  const p01 = l(p0, p1);
  const p12 = l(p1, p2);
  const p23 = l(p2, p3);
  const p012 = l(p01, p12);
  const p123 = l(p12, p23);
  const q = l(p012, p123);
  return { p01, p12, p23, p012, p123, q };
}

/* Turn contour points into smooth cubic-Bézier handles using a
   closed Catmull-Rom style tangent. */
export function fitClosedHandles(nodes, tension = 0.88) {
  const n = nodes.length;
  for (let i = 0; i < n; i++) {
    const prev = nodes[(i - 1 + n) % n];
    const next = nodes[(i + 1) % n];
    const tx = ((next.x - prev.x) / 6) * tension;
    const ty = ((next.y - prev.y) / 6) * tension;
    nodes[i].hIn = { x: -tx, y: -ty };
    nodes[i].hOut = { x: tx, y: ty };
    nodes[i].smooth = true;
  }
  return nodes;
}

export function buildPath(nodes) {
  if (!nodes || nodes.length < 2) return '';
  let d = `M${round(nodes[0].x)},${round(nodes[0].y)}`;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    const c1x = a.x + (a.hOut ? a.hOut.x : 0);
    const c1y = a.y + (a.hOut ? a.hOut.y : 0);
    const c2x = b.x + (b.hIn ? b.hIn.x : 0);
    const c2y = b.y + (b.hIn ? b.hIn.y : 0);
    const straight =
      Math.abs(c1x - a.x) < 0.01 &&
      Math.abs(c1y - a.y) < 0.01 &&
      Math.abs(c2x - b.x) < 0.01 &&
      Math.abs(c2y - b.y) < 0.01;
    if (straight) {
      d += `L${round(b.x)},${round(b.y)}`;
    } else {
      d += `C${round(c1x)},${round(c1y)} ${round(c2x)},${round(c2y)} ${round(b.x)},${round(b.y)}`;
    }
  }
  return d + 'Z';
}

/* A brush-shaped closed path. `root` is the anchor nearest the
   face's centre; it tapers toward the outer tip. */
export function makeStripe(root, angleDeg, length, width, curve, rng, opts = {}) {
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const nx = -dy;
  const ny = dx;
  const noise = opts.noise ?? 0.8;
  const wobble = (rng() - 0.5) * noise;
  const phase1 = rng() * Math.PI * 2;
  const phase2 = rng() * Math.PI * 2;
  const phase3 = rng() * Math.PI * 2;
  const c = curve + wobble * 0.28;
  const p0 = { x: root.x, y: root.y };
  const p1 = {
    x: p0.x + dx * length * 0.31 + nx * length * c * 0.17 + nx * rr(rng, -1.4, 1.4) * noise,
    y: p0.y + dy * length * 0.31 + ny * length * c * 0.17 + ny * rr(rng, -1.4, 1.4) * noise
  };
  const p2 = {
    x: p0.x + dx * length * 0.66 + nx * length * c * 0.46,
    y: p0.y + dy * length * 0.66 + ny * length * c * 0.46
  };
  const p3 = {
    x: p0.x + dx * length + nx * length * c * 0.78,
    y: p0.y + dy * length + ny * length * c * 0.78
  };
  const centerWiggle = (rng() - 0.5) * width * 0.18 * noise;
  const edgeWiggle = (rng() - 0.5) * width * 0.2 * noise;
  const ts = [0, 0.3, 0.62, 0.9];
  const top = [];
  const bottom = [];

  const widthAt = t => {
    const fullness = 0.66 + 0.34 * Math.sin(Math.PI * Math.pow(t, 0.7));
    const taper = Math.pow(1 - t, 0.36);
    const ripple =
      1 +
      noise * 0.055 * Math.sin(t * 17 + phase2) +
      noise * 0.03 * Math.sin(t * 31 + phase3);
    return Math.max(0.5, width * 0.5 * fullness * taper * ripple);
  };

  for (let k = 0; k < ts.length; k++) {
    const t = ts[k];
    const p = cubicPoint(p0, p1, p2, p3, t);
    const wig = Math.sin(t * Math.PI * 2.7 + phase1) * centerWiggle * Math.sin(Math.PI * t);
    const cx = p.x + nx * wig;
    const cy = p.y + ny * wig;
    const edge = 1 + noise * 0.05 * Math.sin(t * 12.5 + edgeWiggle);
    const hw = widthAt(t) * edge;
    top.push({ x: cx + nx * hw, y: cy + ny * hw });
    bottom.push({ x: cx - nx * hw, y: cy - ny * hw });
  }

  const tip = cubicPoint(p0, p1, p2, p3, 1);
  const contour = [...top, { x: tip.x, y: tip.y }, ...bottom.slice().reverse()];
  const clean = [];
  for (const pt of contour) {
    const last = clean[clean.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.18) {
      clean.push({ x: pt.x, y: pt.y });
    }
  }
  const nodes = fitClosedHandles(clean, 0.9);

  if (opts.flatRoot) {
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    first.hIn = { x: 0, y: 0 };
    last.hOut = { x: 0, y: 0 };
    first.smooth = false;
    last.smooth = false;
  }
  if (opts.sharpTip) {
    const tipNode = nodes[top.length];
    if (tipNode) {
      tipNode.hIn.x *= 0.52;
      tipNode.hIn.y *= 0.52;
      tipNode.hOut.x *= 0.52;
      tipNode.hOut.y *= 0.52;
    }
  }
  return nodes;
}

export function mirrorPoint(pt) {
  return { x: 640 - pt.x, y: pt.y };
}

export function copyNode(n) {
  return {
    x: n.x,
    y: n.y,
    hIn: { x: n.hIn?.x || 0, y: n.hIn?.y || 0 },
    hOut: { x: n.hOut?.x || 0, y: n.hOut?.y || 0 },
    smooth: n.smooth !== false
  };
}

export function cloneMark(mark) {
  return {
    id: mark.id,
    groupId: mark.groupId,
    nodes: mark.nodes.map(copyNode)
  };
}

export function splitNodeSegment(mark, segmentIndex, t) {
  const nodes = mark.nodes;
  const a = nodes[segmentIndex];
  const bIndex = (segmentIndex + 1) % nodes.length;
  const b = nodes[bIndex];
  const p0 = { x: a.x, y: a.y };
  const p1 = { x: a.x + (a.hOut?.x || 0), y: a.y + (a.hOut?.y || 0) };
  const p2 = { x: b.x + (b.hIn?.x || 0), y: b.y + (b.hIn?.y || 0) };
  const p3 = { x: b.x, y: b.y };
  const split = splitCubic(p0, p1, p2, p3, clamp(t, 0.04, 0.96));
  const newNode = {
    x: split.q.x,
    y: split.q.y,
    hIn: { x: split.p012.x - split.q.x, y: split.p012.y - split.q.y },
    hOut: { x: split.p123.x - split.q.x, y: split.p123.y - split.q.y },
    smooth: true
  };
  a.hOut = { x: split.p01.x - p0.x, y: split.p01.y - p0.y };
  b.hIn = { x: split.p23.x - p3.x, y: split.p23.y - p3.y };
  const insertAt = segmentIndex + 1;
  nodes.splice(insertAt, 0, newNode);
  return insertAt;
}

export function closestPointOnMark(mark, pt) {
  let best = { distance: Infinity, seg: 0, t: 0.5, point: null };
  for (let i = 0; i < mark.nodes.length; i++) {
    const a = mark.nodes[i];
    const b = mark.nodes[(i + 1) % mark.nodes.length];
    const p0 = { x: a.x, y: a.y };
    const p1 = { x: a.x + (a.hOut?.x || 0), y: a.y + (a.hOut?.y || 0) };
    const p2 = { x: b.x + (b.hIn?.x || 0), y: b.y + (b.hIn?.y || 0) };
    const p3 = { x: b.x, y: b.y };
    const samples = 34;
    for (let s = 0; s <= samples; s++) {
      const t = s / samples;
      const p = cubicPoint(p0, p1, p2, p3, t);
      const dx = p.x - pt.x;
      const dy = p.y - pt.y;
      const d = dx * dx + dy * dy;
      if (d < best.distance) best = { distance: d, seg: i, t, point: p };
    }
  }
  best.distance = Math.sqrt(best.distance);
  return best;
}

export function bestHandleNodeIndex(mark) {
  let best = 0;
  let bestScore = -1;
  mark.nodes.forEach((node, i) => {
    const score = Math.hypot(node.hIn.x, node.hIn.y) + Math.hypot(node.hOut.x, node.hOut.y);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

export function nearestNodeIndex(mark, pt) {
  let best = 0;
  let bestD = Infinity;
  mark.nodes.forEach((node, i) => {
    const d = (node.x - pt.x) ** 2 + (node.y - pt.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}
