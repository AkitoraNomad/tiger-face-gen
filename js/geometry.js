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

/* Build an organic closed cubic-Bézier feline marking along an arbitrary
   multi-point spine with per-sample half-widths. Supports double-tapered
   teardrops/diamonds, curved cheek hooks, and sweeping sideburn bands. */
export function makeCurvedBlade(spine, widths, opts = {}) {
  if (!spine || spine.length < 2) return [];
  const n = spine.length;
  const sharpStart = opts.sharpStart ?? false;
  const sharpEnd = opts.sharpEnd ?? true;
  const flatRoot = opts.flatRoot ?? false;
  const tension = opts.tension ?? 0.86;
  const offsetBias = opts.bias ?? 0; // asymmetry between left/right sides (-0.4..0.4)

  const normals = [];
  for (let i = 0; i < n; i++) {
    const prev = spine[Math.max(0, i - 1)];
    const next = spine[Math.min(n - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    normals.push({ x: -dy / len, y: dx / len });
  }

  const leftSide = [];
  const rightSide = [];
  const startIdx = sharpStart ? 1 : 0;
  const endIdx = sharpEnd ? n - 2 : n - 1;

  for (let i = startIdx; i <= endIdx; i++) {
    const p = spine[i];
    const nm = normals[i];
    const hw = Math.max(0.35, (widths[i] ?? widths[widths.length - 1] ?? 4) * 0.5);
    const lScale = 1 + offsetBias;
    const rScale = 1 - offsetBias;
    leftSide.push({ x: p.x + nm.x * hw * lScale, y: p.y + nm.y * hw * lScale });
    rightSide.push({ x: p.x - nm.x * hw * rScale, y: p.y - nm.y * hw * rScale });
  }

  const contour = [];
  if (sharpStart) contour.push({ x: spine[0].x, y: spine[0].y });
  contour.push(...leftSide);
  if (sharpEnd) contour.push({ x: spine[n - 1].x, y: spine[n - 1].y });
  contour.push(...rightSide.slice().reverse());

  const clean = [];
  for (const pt of contour) {
    const last = clean[clean.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.35) {
      clean.push({ x: pt.x, y: pt.y });
    }
  }
  if (clean.length > 2) {
    const first = clean[0];
    const last = clean[clean.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) <= 0.35) clean.pop();
  }

  const nodes = fitClosedHandles(clean, tension);

  if (sharpStart && nodes[0]) {
    nodes[0].hIn.x *= 0.42;
    nodes[0].hIn.y *= 0.42;
    nodes[0].hOut.x *= 0.42;
    nodes[0].hOut.y *= 0.42;
  }
  if (sharpEnd) {
    const tipIndex = (sharpStart ? 1 : 0) + leftSide.length;
    const tipNode = nodes[tipIndex];
    if (tipNode) {
      tipNode.hIn.x *= 0.42;
      tipNode.hIn.y *= 0.42;
      tipNode.hOut.x *= 0.42;
      tipNode.hOut.y *= 0.42;
    }
  }
  if (flatRoot && nodes.length >= 3) {
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    first.hIn = { x: 0, y: 0 };
    last.hOut = { x: 0, y: 0 };
    first.smooth = false;
    last.smooth = false;
  }
  return nodes;
}

export function getNodeType(node) {
  if (!node) return 'smooth';
  const inLen = Math.hypot(node.hIn?.x || 0, node.hIn?.y || 0);
  const outLen = Math.hypot(node.hOut?.x || 0, node.hOut?.y || 0);
  if (node.straight === true || (inLen < 0.15 && outLen < 0.15)) return 'straight';
  return node.smooth !== false ? 'smooth' : 'corner';
}

/* Switch a node between 'smooth' (collinear curve), 'corner' (independent cusp handles),
   and 'straight' (zero handles, straight connection). Synthesizes grabbable handles
   whenever switching out of 'straight' so handles never stay missing. */
export function applyNodeType(nodes, idx, nextType, { closed = true, centerLocked = false } = {}) {
  const n = nodes?.length || 0;
  const node = nodes?.[idx];
  if (!node) return;
  const prev = closed ? nodes[(idx - 1 + n) % n] : nodes[idx - 1] || null;
  const next = closed ? nodes[(idx + 1) % n] : nodes[idx + 1] || null;

  const chordVec = (target, fallbackX, fallbackY) => {
    if (!target) return { x: fallbackX, y: fallbackY };
    const dx = target.x - node.x;
    const dy = target.y - node.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.5) return { x: fallbackX, y: fallbackY };
    const len = clamp(d * 0.3, 6, 22);
    return { x: (dx / d) * len, y: (dy / d) * len };
  };

  if (nextType === 'straight') {
    node.smooth = false;
    node.straight = true;
    node.hIn = { x: 0, y: 0 };
    node.hOut = { x: 0, y: 0 };
    return;
  }

  node.straight = false;

  if (nextType === 'corner') {
    node.smooth = false;
    const inLen = Math.hypot(node.hIn?.x || 0, node.hIn?.y || 0);
    const outLen = Math.hypot(node.hOut?.x || 0, node.hOut?.y || 0);
    if (inLen < 1.5) node.hIn = chordVec(prev, -8, 0);
    if (centerLocked) {
      node.hOut = { x: 0, y: 0 };
    } else if (outLen < 1.5) {
      node.hOut = chordVec(next, 8, 0);
    }
    return;
  }

  // 'smooth'
  node.smooth = true;
  if (centerLocked) {
    const curX = Math.abs(node.hIn?.x || 0);
    const len = curX >= 1.5 ? curX : clamp(Math.abs((prev?.x ?? 340) - node.x) * 0.32, 6, 20);
    node.hIn = { x: len, y: 0 };
    node.hOut = { x: 0, y: 0 };
    return;
  }

  const inLen = Math.hypot(node.hIn?.x || 0, node.hIn?.y || 0);
  const outLen = Math.hypot(node.hOut?.x || 0, node.hOut?.y || 0);
  if (outLen >= 1.5) {
    const len = Math.max(5, inLen >= 1.5 ? inLen : outLen * 0.85);
    const dx = node.hOut.x / outLen;
    const dy = node.hOut.y / outLen;
    node.hIn = { x: -dx * len, y: -dy * len };
  } else if (inLen >= 1.5) {
    const len = Math.max(5, outLen >= 1.5 ? outLen : inLen * 0.85);
    const dx = -node.hIn.x / inLen;
    const dy = -node.hIn.y / inLen;
    node.hOut = { x: dx * len, y: dy * len };
  } else if (prev && next) {
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.5) {
      const len = clamp(d / 6, 6, 22);
      const tx = (dx / d) * len;
      const ty = (dy / d) * len;
      node.hIn = { x: -tx, y: -ty };
      node.hOut = { x: tx, y: ty };
    } else {
      node.hIn = { x: -8, y: 0 };
      node.hOut = { x: 8, y: 0 };
    }
  } else {
    node.hIn = { x: -8, y: 0 };
    node.hOut = { x: 8, y: 0 };
  }
}

export function copyNode(n) {
  const hIn = { x: n.hIn?.x || 0, y: n.hIn?.y || 0 };
  const hOut = { x: n.hOut?.x || 0, y: n.hOut?.y || 0 };
  const isZero = Math.hypot(hIn.x, hIn.y) < 0.15 && Math.hypot(hOut.x, hOut.y) < 0.15;
  const straight = n.straight === true || isZero;
  return {
    x: n.x,
    y: n.y,
    hIn,
    hOut,
    smooth: straight ? false : n.smooth !== false,
    straight
  };
}

export function cloneMark(mark) {
  return {
    id: mark.id,
    groupId: mark.groupId,
    mirrored: mark.mirrored !== false,
    nodes: mark.nodes.map(copyNode)
  };
}

/* Mirror a closed cubic-Bézier node list horizontally across x = 320.
   Reverses winding order so hIn / hOut tangents stay geometrically exact. */
export function mirrorNodes(nodes) {
  return nodes
    .slice()
    .reverse()
    .map(n => {
      const hIn = { x: -(n.hOut?.x || 0), y: n.hOut?.y || 0 };
      const hOut = { x: -(n.hIn?.x || 0), y: n.hIn?.y || 0 };
      const straight =
        n.straight === true ||
        (Math.hypot(hIn.x, hIn.y) < 0.15 && Math.hypot(hOut.x, hOut.y) < 0.15);
      return {
        x: 640 - n.x,
        y: n.y,
        hIn,
        hOut,
        smooth: straight ? false : n.smooth !== false,
        straight
      };
    });
}

/* Ramer-Douglas-Peucker simplification for freehand brush strokes. */
export function simplifyPolyline(pts, epsilon = 4.2) {
  if (!pts || pts.length <= 2) return pts ? pts.slice() : [];
  const a = pts[0];
  const b = pts[pts.length - 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const denom = Math.hypot(dx, dy);
  let maxDist = -1;
  let splitIdx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const d =
      denom < 0.001
        ? Math.hypot(p.x - a.x, p.y - a.y)
        : Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / denom;
    if (d > maxDist) {
      maxDist = d;
      splitIdx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyPolyline(pts.slice(0, splitIdx + 1), epsilon);
    const right = simplifyPolyline(pts.slice(splitIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [a, b];
}

/* Resample a polyline to a clean count of evenly-spaced spine anchors. */
function resamplePolyline(pts, maxPts = 9) {
  if (pts.length <= 2) return pts;
  const dists = [0];
  for (let i = 1; i < pts.length; i++) {
    dists.push(dists[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  }
  const total = dists[dists.length - 1];
  if (total < 1) return [pts[0], pts[pts.length - 1]];
  const count = clamp(Math.round(total / 26) + 2, 3, maxPts);
  const out = [];
  for (let k = 0; k < count; k++) {
    const target = (total * k) / (count - 1);
    let idx = 1;
    while (idx < dists.length - 1 && dists[idx] < target) idx++;
    const segLen = Math.max(0.0001, dists[idx] - dists[idx - 1]);
    const t = (target - dists[idx - 1]) / segLen;
    out.push({
      x: lerp(pts[idx - 1].x, pts[idx].x, t),
      y: lerp(pts[idx - 1].y, pts[idx].y, t)
    });
  }
  return out;
}

/* Convert a freehand pointer polyline into a clean closed Bézier tiger stripe. */
export function buildBrushStroke(rawPts, size = 13, cap = 'taper-both') {
  if (!rawPts || rawPts.length < 2) return null;
  const simplified = simplifyPolyline(rawPts, 3.8);
  const spine = resamplePolyline(simplified, 9);
  if (spine.length < 2) return null;
  const n = spine.length;
  const widths = spine.map((_, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    if (cap === 'round') {
      return size * (0.86 + 0.14 * Math.sin(Math.PI * t));
    }
    if (cap === 'taper-end') {
      return Math.max(1.2, size * (0.95 * Math.pow(1 - t, 0.52) + 0.08));
    }
    // Default 'taper-both': sleek feline blade tapering sharply at both ends
    return Math.max(1.2, size * Math.pow(Math.sin(Math.PI * t), 0.58));
  });
  return makeCurvedBlade(spine, widths, {
    sharpStart: cap === 'taper-both',
    sharpEnd: cap !== 'round',
    tension: 0.88
  });
}

/* Build an editable closed Bézier primitive from a drag bounding box. */
export function buildShapeNodes(kind, x0, y0, x1, y1) {
  const cx = (x0 + x1) * 0.5;
  const cy = (y0 + y1) * 0.5;
  const rx = Math.max(4, Math.abs(x1 - x0) * 0.5);
  const ry = Math.max(4, Math.abs(y1 - y0) * 0.5);

  if (kind === 'oval') {
    const k = 0.55228475;
    return [
      { x: cx, y: cy - ry, hIn: { x: -rx * k, y: 0 }, hOut: { x: rx * k, y: 0 }, smooth: true },
      { x: cx + rx, y: cy, hIn: { x: 0, y: -ry * k }, hOut: { x: 0, y: ry * k }, smooth: true },
      { x: cx, y: cy + ry, hIn: { x: rx * k, y: 0 }, hOut: { x: -rx * k, y: 0 }, smooth: true },
      { x: cx - rx, y: cy, hIn: { x: 0, y: ry * k }, hOut: { x: 0, y: -ry * k }, smooth: true }
    ];
  }

  if (kind === 'crescent') {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const arch = len * 0.22;
    const spine = [
      { x: x0, y: y0 },
      { x: lerp(x0, x1, 0.35) + nx * arch * 0.78, y: lerp(y0, y1, 0.35) + ny * arch * 0.78 },
      { x: lerp(x0, x1, 0.68) + nx * arch * 0.82, y: lerp(y0, y1, 0.68) + ny * arch * 0.82 },
      { x: x1, y: y1 }
    ];
    const thick = clamp(len * 0.2, 6, 26);
    return makeCurvedBlade(spine, [1.2, thick, thick * 0.82, 1.2], {
      sharpStart: true,
      sharpEnd: true,
      tension: 0.88
    });
  }

  // Default: sleek feline diamond spear
  const nodes = fitClosedHandles(
    [
      { x: cx, y: cy - ry },
      { x: cx + rx, y: cy },
      { x: cx, y: cy + ry },
      { x: cx - rx, y: cy }
    ],
    0.42
  );
  nodes[0].smooth = false;
  nodes[2].smooth = false;
  nodes[0].hIn = { x: -rx * 0.14, y: ry * 0.18 };
  nodes[0].hOut = { x: rx * 0.14, y: ry * 0.18 };
  nodes[2].hIn = { x: rx * 0.14, y: -ry * 0.18 };
  nodes[2].hOut = { x: -rx * 0.14, y: -ry * 0.18 };
  return nodes;
}

/* Infer the best anatomical facial zone from a stroke's centroid. */
export function inferZoneFromNodes(nodes) {
  if (!nodes || !nodes.length) return 'cheek';
  let sx = 0;
  let sy = 0;
  for (const n of nodes) {
    sx += n.x;
    sy += n.y;
  }
  const cx = sx / nodes.length;
  const cy = sy / nodes.length;
  const distMid = Math.abs(cx - 320);
  if (cy < 326 && distMid < 82) return 'forehead';
  if (cy < 392 && distMid >= 82) return 'brow';
  if (cy >= 435 && cy <= 515 && distMid < 104) return 'muzzle';
  if (cy > 508) return 'jaw';
  return 'cheek';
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
  const straightSeg =
    Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.15 && Math.hypot(p2.x - p3.x, p2.y - p3.y) < 0.15;
  let newNode;
  if (straightSeg) {
    const ct = clamp(t, 0.04, 0.96);
    newNode = {
      x: lerp(p0.x, p3.x, ct),
      y: lerp(p0.y, p3.y, ct),
      hIn: { x: 0, y: 0 },
      hOut: { x: 0, y: 0 },
      smooth: false,
      straight: true
    };
    a.hOut = { x: 0, y: 0 };
    b.hIn = { x: 0, y: 0 };
  } else {
    const split = splitCubic(p0, p1, p2, p3, clamp(t, 0.04, 0.96));
    const newHIn = { x: split.p012.x - split.q.x, y: split.p012.y - split.q.y };
    const newHOut = { x: split.p123.x - split.q.x, y: split.p123.y - split.q.y };
    const isStraightSplit =
      Math.hypot(newHIn.x, newHIn.y) < 0.15 && Math.hypot(newHOut.x, newHOut.y) < 0.15;
    newNode = {
      x: split.q.x,
      y: split.q.y,
      hIn: isStraightSplit ? { x: 0, y: 0 } : newHIn,
      hOut: isStraightSplit ? { x: 0, y: 0 } : newHOut,
      smooth: !isStraightSplit,
      straight: isStraightSplit
    };
    a.hOut = { x: split.p01.x - p0.x, y: split.p01.y - p0.y };
    b.hIn = { x: split.p23.x - p3.x, y: split.p23.y - p3.y };
  }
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

/* Tight visual bounding box of a closed cubic-Bézier mark (sampling curves). */
export function markBounds(nodes) {
  if (!nodes || !nodes.length) {
    return { minX: 320, minY: 400, maxX: 320, maxY: 400, cx: 320, cy: 400, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const n = nodes.length;
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    const b = nodes[(i + 1) % n];
    const p0 = { x: a.x, y: a.y };
    const p1 = { x: a.x + (a.hOut?.x || 0), y: a.y + (a.hOut?.y || 0) };
    const p2 = { x: b.x + (b.hIn?.x || 0), y: b.y + (b.hIn?.y || 0) };
    const p3 = { x: b.x, y: b.y };
    for (let s = 0; s <= 10; s++) {
      const p = cubicPoint(p0, p1, p2, p3, s / 10);
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
    width: maxX - minX,
    height: maxY - minY
  };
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

/* ============================================================
   Facial Orange Fur Mask Layer (Fixed Top Crown + Editable Side/Bottom Edge)
   ============================================================ */

export function cloneFurMask(furMask) {
  return {
    visible: furMask.visible !== false,
    mirrored: furMask.mirrored !== false,
    nodes: furMask.nodes.map(copyNode)
  };
}

export function isFurNodePinned(furMask, index) {
  if (!furMask || !furMask.nodes.length) return true;
  if (index === 0) return true;
  if (furMask.mirrored === false && index === furMask.nodes.length - 1) return true;
  return false;
}

export function isFurNodeCenterLocked(furMask, index) {
  return Boolean(furMask && furMask.mirrored !== false && index === furMask.nodes.length - 1);
}

/* Expand a mirrored right-half open fur edge [rightTemple -> ... -> center(320)]
   into a single continuous open edge [rightTemple -> ... -> center -> ... -> leftTemple]. */
export function expandMirroredFurNodes(rightNodes) {
  if (!rightNodes || rightNodes.length < 2) return [];
  const right = rightNodes.map(copyNode);
  const n = right.length;
  const center = right[n - 1];
  center.x = 320;
  // Mirror center's incoming tangent symmetrically to outgoing tangent for smooth continuation
  center.hOut = { x: -(center.hIn?.x || 0), y: center.hIn?.y || 0 };

  const left = [];
  for (let i = n - 2; i >= 0; i--) {
    const src = rightNodes[i];
    const hIn = { x: -(src.hOut?.x || 0), y: src.hOut?.y || 0 };
    const hOut = { x: -(src.hIn?.x || 0), y: src.hIn?.y || 0 };
    const straight =
      src.straight === true ||
      (Math.hypot(hIn.x, hIn.y) < 0.15 && Math.hypot(hOut.x, hOut.y) < 0.15);
    left.push({
      x: 640 - src.x,
      y: src.y,
      hIn,
      hOut,
      smooth: straight ? false : src.smooth !== false,
      straight
    });
  }
  if (left.length) left[left.length - 1].hOut = { x: 0, y: 0 };
  return [...right, ...left];
}

function appendOpenCubicChain(nodes) {
  if (!nodes || nodes.length < 2) return '';
  let d = '';
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const c1x = a.x + (a.hOut?.x || 0);
    const c1y = a.y + (a.hOut?.y || 0);
    const c2x = b.x + (b.hIn?.x || 0);
    const c2y = b.y + (b.hIn?.y || 0);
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
  return d;
}

/* Closed SVG path for the facial orange fur mask:
   Fixed top crown arch (welded to top of head & clipped by HEAD_CLIP_PATH)
   + editable right/bottom/left lower boundary. */
export function buildFurMaskPath(furMask) {
  if (!furMask || !furMask.nodes || furMask.nodes.length < 2) return '';
  const openNodes =
    furMask.mirrored !== false ? expandMirroredFurNodes(furMask.nodes) : furMask.nodes;
  const rightStart = openNodes[0];
  const leftEnd = openNodes[openNodes.length - 1];
  const fixedTop =
    `M${round(leftEnd.x)},${round(leftEnd.y)}` +
    `L120,250L110,130L320,100L530,130L520,250` +
    `L${round(rightStart.x)},${round(rightStart.y)}`;
  return fixedTop + appendOpenCubicChain(openNodes) + 'Z';
}

/* Open SVG path for ONLY the editable side/bottom edge (for selection highlight). */
export function buildFurEditableEdgePath(nodes) {
  if (!nodes || nodes.length < 2) return '';
  return `M${round(nodes[0].x)},${round(nodes[0].y)}` + appendOpenCubicChain(nodes);
}

export function splitFurEdgeSegment(furMask, segmentIndex, t) {
  const nodes = furMask.nodes;
  if (segmentIndex < 0 || segmentIndex >= nodes.length - 1) return segmentIndex;
  const a = nodes[segmentIndex];
  const b = nodes[segmentIndex + 1];
  const p0 = { x: a.x, y: a.y };
  const p1 = { x: a.x + (a.hOut?.x || 0), y: a.y + (a.hOut?.y || 0) };
  const p2 = { x: b.x + (b.hIn?.x || 0), y: b.y + (b.hIn?.y || 0) };
  const p3 = { x: b.x, y: b.y };
  const straightSeg =
    Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.15 && Math.hypot(p2.x - p3.x, p2.y - p3.y) < 0.15;
  let newNode;
  if (straightSeg) {
    const ct = clamp(t, 0.04, 0.96);
    newNode = {
      x: lerp(p0.x, p3.x, ct),
      y: lerp(p0.y, p3.y, ct),
      hIn: { x: 0, y: 0 },
      hOut: { x: 0, y: 0 },
      smooth: false,
      straight: true
    };
    a.hOut = { x: 0, y: 0 };
    b.hIn = { x: 0, y: 0 };
  } else {
    const split = splitCubic(p0, p1, p2, p3, clamp(t, 0.04, 0.96));
    const newHIn = { x: split.p012.x - split.q.x, y: split.p012.y - split.q.y };
    const newHOut = { x: split.p123.x - split.q.x, y: split.p123.y - split.q.y };
    const isStraightSplit =
      Math.hypot(newHIn.x, newHIn.y) < 0.15 && Math.hypot(newHOut.x, newHOut.y) < 0.15;
    newNode = {
      x: split.q.x,
      y: split.q.y,
      hIn: isStraightSplit ? { x: 0, y: 0 } : newHIn,
      hOut: isStraightSplit ? { x: 0, y: 0 } : newHOut,
      smooth: !isStraightSplit,
      straight: isStraightSplit
    };
    a.hOut = { x: split.p01.x - p0.x, y: split.p01.y - p0.y };
    b.hIn = { x: split.p23.x - p3.x, y: split.p23.y - p3.y };
  }
  const insertAt = segmentIndex + 1;
  nodes.splice(insertAt, 0, newNode);
  return insertAt;
}

export function closestPointOnFurEdge(nodes, pt) {
  let best = { distance: Infinity, seg: 0, t: 0.5, point: null };
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const p0 = { x: a.x, y: a.y };
    const p1 = { x: a.x + (a.hOut?.x || 0), y: a.y + (a.hOut?.y || 0) };
    const p2 = { x: b.x + (b.hIn?.x || 0), y: b.y + (b.hIn?.y || 0) };
    const p3 = { x: b.x, y: b.y };
    const samples = 28;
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
