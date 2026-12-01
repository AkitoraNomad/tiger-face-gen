/* ============================================================
   SVG importer: parses both Tiger Mark Studio round-trip SVGs
   and external vector SVGs (paths, polygons, ellipses, rects,
   transforms & viewBox mapping) into editable Bézier marks.
   ============================================================ */

import { GROUPS } from './config.js';
import { clamp } from './utils.js';
import { fitClosedHandles, inferZoneFromNodes } from './geometry.js';

const IDENTITY = [1, 0, 0, 1, 0, 0];

export function mulMatrix(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
  ];
}

export function parseTransform(str) {
  if (!str) return IDENTITY;
  let m = IDENTITY;
  const re = /([a-z]+)\s*\(([^)]*)\)/gi;
  let match;
  while ((match = re.exec(str))) {
    const fn = match[1].toLowerCase();
    const nums = match[2]
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (nums.some(Number.isNaN)) continue;

    let t = IDENTITY;
    if (fn === 'translate') {
      t = [1, 0, 0, 1, nums[0] || 0, nums[1] || 0];
    } else if (fn === 'scale') {
      const sx = nums[0] ?? 1;
      const sy = nums.length > 1 ? nums[1] : sx;
      t = [sx, 0, 0, sy, 0, 0];
    } else if (fn === 'rotate') {
      const rad = ((nums[0] || 0) * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      if (nums.length >= 3) {
        const cx = nums[1];
        const cy = nums[2];
        t = mulMatrix(
          [1, 0, 0, 1, cx, cy],
          mulMatrix([cos, sin, -sin, cos, 0, 0], [1, 0, 0, 1, -cx, -cy])
        );
      } else {
        t = [cos, sin, -sin, cos, 0, 0];
      }
    } else if (fn === 'skewx') {
      t = [1, 0, Math.tan(((nums[0] || 0) * Math.PI) / 180), 1, 0, 0];
    } else if (fn === 'skewy') {
      t = [1, Math.tan(((nums[0] || 0) * Math.PI) / 180), 0, 1, 0, 0];
    } else if (fn === 'matrix' && nums.length >= 6) {
      t = nums.slice(0, 6);
    }
    m = mulMatrix(m, t);
  }
  return m;
}

function applyPoint(m, x, y) {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5]
  };
}

function applyVec(m, dx, dy) {
  return {
    x: m[0] * dx + m[2] * dy,
    y: m[1] * dx + m[3] * dy
  };
}

export function applyMatrixToNodes(nodes, m) {
  return nodes.map(n => {
    const p = applyPoint(m, n.x, n.y);
    const hIn = applyVec(m, n.hIn?.x || 0, n.hIn?.y || 0);
    const hOut = applyVec(m, n.hOut?.x || 0, n.hOut?.y || 0);
    return {
      x: clamp(p.x, 2, 638),
      y: clamp(p.y, 4, 796),
      hIn,
      hOut,
      smooth: n.straight ? false : n.smooth !== false,
      straight: Boolean(n.straight)
    };
  });
}

/* Convert an SVG elliptical arc segment into 1–4 cubic Bézier curves. */
function arcToCubics(x1, y1, rxIn, ryIn, phiDeg, largeArc, sweep, x2, y2) {
  if (Math.hypot(x2 - x1, y2 - y1) < 1e-4) return [];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx < 1e-4 || ry < 1e-4) {
    return [[x1, y1, x2, y2, x2, y2]];
  }
  const phi = (phiDeg * Math.PI) / 180;
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);
  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosP * dx2 + sinP * dy2;
  const y1p = -sinP * dx2 + cosP * dy2;

  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) {
    const s = Math.sqrt(lam);
    rx *= s;
    ry *= s;
  }
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1p * y1p - ry2 * x1p * x1p);
  const den = rx2 * y1p * y1p + ry2 * x1p * x1p || 1e-9;
  const coef = (largeArc === sweep ? -1 : 1) * Math.sqrt(num / den);
  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;

  const cx = cosP * cxp - sinP * cyp + (x1 + x2) / 2;
  const cy = sinP * cxp + cosP * cyp + (y1 + y2) / 2;

  const vecAngle = (ux, uy, vx, vy) => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1;
    const sign = ux * vy - uy * vx < 0 ? -1 : 1;
    return sign * Math.acos(clamp(dot / len, -1, 1));
  };

  const theta1 = vecAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = vecAngle(
    (x1p - cxp) / rx,
    (y1p - cyp) / ry,
    (-x1p - cxp) / rx,
    (-y1p - cyp) / ry
  );
  if (!sweep && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweep && dTheta < 0) dTheta += Math.PI * 2;

  const segs = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2)));
  const delta = dTheta / segs;
  const alpha = (4 / 3) * Math.tan(delta / 4);
  const out = [];

  for (let i = 0; i < segs; i++) {
    const t1 = theta1 + i * delta;
    const t2 = t1 + delta;
    const c1 = Math.cos(t1);
    const s1 = Math.sin(t1);
    const c2 = Math.cos(t2);
    const s2 = Math.sin(t2);

    const p1x = c1 - alpha * s1;
    const p1y = s1 + alpha * c1;
    const p2x = c2 + alpha * s2;
    const p2y = s2 - alpha * c2;

    const map = (ux, uy) => [
      cosP * rx * ux - sinP * ry * uy + cx,
      sinP * rx * ux + cosP * ry * uy + cy
    ];
    const [cp1x, cp1y] = map(p1x, p1y);
    const [cp2x, cp2y] = map(p2x, p2y);
    const [ex, ey] = map(c2, s2);
    out.push([cp1x, cp1y, cp2x, cp2y, ex, ey]);
  }
  return out;
}

/* Tokenize & parse an SVG `d` string into an array of closed cubic-Bézier node lists. */
export function parsePathDataToSubpaths(d) {
  if (!d) return [];
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];

  const subpaths = [];
  let idx = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCpX = 0;
  let lastCpY = 0;
  let lastCmd = '';
  let current = null; // Array of { x, y, hIn, hOut, smooth }

  const isCmd = t => /^[a-zA-Z]$/.test(t);
  const nextNum = () => (idx < tokens.length && !isCmd(tokens[idx]) ? parseFloat(tokens[idx++]) : 0);

  const finalizeSubpath = () => {
    if (!current || current.length < 2) {
      current = null;
      return;
    }
    // Merge closing duplicate point if last anchor coincides with first anchor
    if (current.length > 2) {
      const first = current[0];
      const last = current[current.length - 1];
      if (Math.hypot(first.x - last.x, first.y - last.y) < 0.35) {
        first.hIn = { x: last.hIn.x, y: last.hIn.y };
        current.pop();
      }
    }
    if (current.length >= 3) {
      for (const n of current) {
        const inL = Math.hypot(n.hIn.x, n.hIn.y);
        const outL = Math.hypot(n.hOut.x, n.hOut.y);
        if (inL < 0.15 && outL < 0.15) {
          n.smooth = false;
          n.straight = true;
        } else if (inL > 0.15 && outL > 0.15) {
          const dot = (n.hIn.x * n.hOut.x + n.hIn.y * n.hOut.y) / (inL * outL);
          n.smooth = dot < -0.96;
          n.straight = false;
        } else {
          n.smooth = false;
          n.straight = false;
        }
      }
      subpaths.push(current);
    }
    current = null;
  };

  const addCubicTo = (c1x, c1y, c2x, c2y, ex, ey) => {
    if (!current) {
      current = [{ x: cx, y: cy, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false }];
    }
    const prev = current[current.length - 1];
    prev.hOut = { x: c1x - prev.x, y: c1y - prev.y };
    current.push({
      x: ex,
      y: ey,
      hIn: { x: c2x - ex, y: c2y - ey },
      hOut: { x: 0, y: 0 },
      smooth: false
    });
    cx = ex;
    cy = ey;
  };

  const addLineTo = (ex, ey) => {
    if (!current) {
      current = [{ x: cx, y: cy, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false }];
    }
    const prev = current[current.length - 1];
    if (Math.hypot(ex - prev.x, ey - prev.y) < 0.05) {
      cx = ex;
      cy = ey;
      return;
    }
    prev.hOut = { x: 0, y: 0 };
    current.push({
      x: ex,
      y: ey,
      hIn: { x: 0, y: 0 },
      hOut: { x: 0, y: 0 },
      smooth: false
    });
    cx = ex;
    cy = ey;
  };

  while (idx < tokens.length) {
    if (isCmd(tokens[idx])) {
      cmd = tokens[idx++];
    } else if (!cmd) {
      break;
    }

    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();

    if (C === 'M') {
      finalizeSubpath();
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      cx = sx = x;
      cy = sy = y;
      current = [{ x, y, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false }];
      lastCmd = 'M';
      cmd = rel ? 'l' : 'L';
    } else if (C === 'L') {
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      addLineTo(x, y);
      lastCmd = 'L';
    } else if (C === 'H') {
      const x = nextNum() + (rel ? cx : 0);
      addLineTo(x, cy);
      lastCmd = 'H';
    } else if (C === 'V') {
      const y = nextNum() + (rel ? cy : 0);
      addLineTo(cx, y);
      lastCmd = 'V';
    } else if (C === 'C') {
      const x1 = nextNum() + (rel ? cx : 0);
      const y1 = nextNum() + (rel ? cy : 0);
      const x2 = nextNum() + (rel ? cx : 0);
      const y2 = nextNum() + (rel ? cy : 0);
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      addCubicTo(x1, y1, x2, y2, x, y);
      lastCpX = x2;
      lastCpY = y2;
      lastCmd = 'C';
    } else if (C === 'S') {
      const x1 = lastCmd === 'C' || lastCmd === 'S' ? 2 * cx - lastCpX : cx;
      const y1 = lastCmd === 'C' || lastCmd === 'S' ? 2 * cy - lastCpY : cy;
      const x2 = nextNum() + (rel ? cx : 0);
      const y2 = nextNum() + (rel ? cy : 0);
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      addCubicTo(x1, y1, x2, y2, x, y);
      lastCpX = x2;
      lastCpY = y2;
      lastCmd = 'S';
    } else if (C === 'Q') {
      const qx = nextNum() + (rel ? cx : 0);
      const qy = nextNum() + (rel ? cy : 0);
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      const c1x = cx + (2 / 3) * (qx - cx);
      const c1y = cy + (2 / 3) * (qy - cy);
      const c2x = x + (2 / 3) * (qx - x);
      const c2y = y + (2 / 3) * (qy - y);
      addCubicTo(c1x, c1y, c2x, c2y, x, y);
      lastCpX = qx;
      lastCpY = qy;
      lastCmd = 'Q';
    } else if (C === 'T') {
      const qx = lastCmd === 'Q' || lastCmd === 'T' ? 2 * cx - lastCpX : cx;
      const qy = lastCmd === 'Q' || lastCmd === 'T' ? 2 * cy - lastCpY : cy;
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      const c1x = cx + (2 / 3) * (qx - cx);
      const c1y = cy + (2 / 3) * (qy - cy);
      const c2x = x + (2 / 3) * (qx - x);
      const c2y = y + (2 / 3) * (qy - y);
      addCubicTo(c1x, c1y, c2x, c2y, x, y);
      lastCpX = qx;
      lastCpY = qy;
      lastCmd = 'T';
    } else if (C === 'A') {
      const rx = nextNum();
      const ry = nextNum();
      const rot = nextNum();
      const large = nextNum() !== 0;
      const sweep = nextNum() !== 0;
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      const cubics = arcToCubics(cx, cy, rx, ry, rot, large, sweep, x, y);
      for (const [c1x, c1y, c2x, c2y, ex, ey] of cubics) {
        addCubicTo(c1x, c1y, c2x, c2y, ex, ey);
      }
      lastCmd = 'A';
    } else if (C === 'Z') {
      finalizeSubpath();
      cx = sx;
      cy = sy;
      lastCmd = 'Z';
      cmd = '';
    } else {
      cmd = '';
    }
  }
  finalizeSubpath();
  return subpaths;
}

function ellipseToNodes(cx, cy, rx, ry) {
  const k = 0.55228475;
  return [
    { x: cx, y: cy - ry, hIn: { x: -rx * k, y: 0 }, hOut: { x: rx * k, y: 0 }, smooth: true },
    { x: cx + rx, y: cy, hIn: { x: 0, y: -ry * k }, hOut: { x: 0, y: ry * k }, smooth: true },
    { x: cx, y: cy + ry, hIn: { x: rx * k, y: 0 }, hOut: { x: -rx * k, y: 0 }, smooth: true },
    { x: cx - rx, y: cy, hIn: { x: 0, y: ry * k }, hOut: { x: 0, y: -ry * k }, smooth: true }
  ];
}

function rectToNodes(x, y, w, h, rxIn = 0, ryIn = 0) {
  const rx = clamp(rxIn || 0, 0, w / 2);
  const ry = clamp(ryIn || rx, 0, h / 2);
  if (rx < 0.2 && ry < 0.2) {
    return [
      { x, y, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false },
      { x: x + w, y, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false },
      { x: x + w, y: y + h, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false },
      { x, y: y + h, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false }
    ];
  }
  const d =
    `M${x + rx},${y}H${x + w - rx}A${rx},${ry} 0 0 1 ${x + w},${y + ry}` +
    `V${y + h - ry}A${rx},${ry} 0 0 1 ${x + w - rx},${y + h}` +
    `H${x + rx}A${rx},${ry} 0 0 1 ${x},${y + h - ry}` +
    `V${y + ry}A${rx},${ry} 0 0 1 ${x + rx},${y}Z`;
  return parsePathDataToSubpaths(d)[0] || [];
}

function polygonToNodes(pointsAttr) {
  const nums = String(pointsAttr || '')
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  const pts = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    if (!Number.isNaN(nums[i]) && !Number.isNaN(nums[i + 1])) {
      pts.push({ x: nums[i], y: nums[i + 1] });
    }
  }
  if (pts.length < 3) return [];
  return fitClosedHandles(pts, 0.01).map(n => ({
    ...n,
    hIn: { x: 0, y: 0 },
    hOut: { x: 0, y: 0 },
    smooth: false
  }));
}

function parseViewBox(svgEl) {
  const vb = svgEl.getAttribute('viewBox');
  if (vb) {
    const parts = vb.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every(n => !Number.isNaN(n)) && parts[2] > 0 && parts[3] > 0) {
      return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
    }
  }
  const w = parseFloat(svgEl.getAttribute('width')) || 640;
  const h = parseFloat(svgEl.getAttribute('height')) || 800;
  return { x: 0, y: 0, w, h };
}

function computeFitMatrix(vb) {
  // Exact 640×800 match requires zero transform
  if (Math.abs(vb.x) < 0.01 && Math.abs(vb.y) < 0.01 && Math.abs(vb.w - 640) < 0.5 && Math.abs(vb.h - 800) < 0.5) {
    return IDENTITY;
  }
  // Map external SVG cleanly inside the tiger head canvas (with comfortable margin)
  const targetW = 540;
  const targetH = 660;
  const scale = Math.min(targetW / vb.w, targetH / vb.h);
  const tx = 320 - (vb.x + vb.w / 2) * scale;
  const ty = 400 - (vb.y + vb.h / 2) * scale;
  return [scale, 0, 0, scale, tx, ty];
}

function normalizeHexFill(raw) {
  if (!raw) return null;
  const v = String(raw).trim();
  if (!v || v === 'none' || v === 'transparent' || v.startsWith('url(')) return null;
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(v)) {
    return (
      '#' +
      v
        .slice(1)
        .split('')
        .map(c => c + c)
        .join('')
        .toLowerCase()
    );
  }
  return null;
}

const SKIP_TAGS = new Set([
  'defs',
  'clippath',
  'mask',
  'symbol',
  'marker',
  'pattern',
  'title',
  'desc',
  'metadata',
  'style',
  'script',
  'image',
  'text'
]);

function sanitizeNodes(rawNodes) {
  if (!Array.isArray(rawNodes)) return null;
  const out = [];
  for (const n of rawNodes) {
    const x = Number(n?.x);
    const y = Number(n?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const hInX = Number(n?.hIn?.x ?? 0);
    const hInY = Number(n?.hIn?.y ?? 0);
    const hOutX = Number(n?.hOut?.x ?? 0);
    const hOutY = Number(n?.hOut?.y ?? 0);
    const hIn = { x: Number.isFinite(hInX) ? hInX : 0, y: Number.isFinite(hInY) ? hInY : 0 };
    const hOut = { x: Number.isFinite(hOutX) ? hOutX : 0, y: Number.isFinite(hOutY) ? hOutY : 0 };
    const straight =
      n?.straight === true || (Math.hypot(hIn.x, hIn.y) < 0.15 && Math.hypot(hOut.x, hOut.y) < 0.15);
    out.push({
      x: clamp(x, 2, 638),
      y: clamp(y, 4, 796),
      hIn,
      hOut,
      smooth: straight ? false : n?.smooth !== false,
      straight
    });
  }
  return out;
}

const FIXED_CROWN_PTS = [
  [120, 250],
  [110, 130],
  [320, 100],
  [530, 130],
  [520, 250]
];

function isFixedCrownVertex(node) {
  return FIXED_CROWN_PTS.some(([cx, cy]) => Math.hypot(node.x - cx, node.y - cy) < 3.5);
}

/* Fallback DOM parser when #furLayer exists in SVG without structured <metadata>. */
function parseFurMaskFromDom(svgEl, rootMatrix) {
  const furPath = svgEl.querySelector('#furLayer #furMaskPath, #furLayer path');
  if (!furPath) return null;
  const d = (furPath.getAttribute('d') || '').trim();
  if (!d) return null;
  const subpaths = parsePathDataToSubpaths(d);
  if (!subpaths.length) return null;
  const raw = applyMatrixToNodes(subpaths[0], rootMatrix);
  if (raw.length < 7) return null;

  // Locate the contiguous fixed-crown arch vertices and extract the remaining open editable chain
  const crownIndices = [];
  for (let i = 0; i < raw.length; i++) {
    if (isFixedCrownVertex(raw[i])) crownIndices.push(i);
  }
  if (crownIndices.length >= 3) {
    // Walk from the vertex immediately after the last crown vertex around to the vertex right before the first
    const n = raw.length;
    let startIdx = -1;
    for (let i = 0; i < n; i++) {
      if (isFixedCrownVertex(raw[i]) && !isFixedCrownVertex(raw[(i + 1) % n])) {
        startIdx = (i + 1) % n;
        break;
      }
    }
    if (startIdx >= 0) {
      const open = [];
      let cur = startIdx;
      for (let step = 0; step < n; step++) {
        if (isFixedCrownVertex(raw[cur])) break;
        open.push(raw[cur]);
        cur = (cur + 1) % n;
      }
      if (open.length >= 4) {
        open[0].hIn = { x: 0, y: 0 };
        open[open.length - 1].hOut = { x: 0, y: 0 };
        return { visible: true, mirrored: false, nodes: open };
      }
    }
  }
  return null;
}

/* Fallback DOM parser when #eyePatchLayer exists in SVG without structured <metadata>. */
function parseEyePatchFromDom(svgEl, rootMatrix) {
  const epLayer = svgEl.querySelector('#eyePatchLayer');
  if (!epLayer) return null;
  const rightGroup = epLayer.querySelector('.eye-patch-right');
  const mirrorGroup = epLayer.querySelector('.eye-patch-mirror');
  const mirrorSet = new Set();
  if (mirrorGroup) {
    mirrorGroup.querySelectorAll('path').forEach(p => {
      const d = (p.getAttribute('d') || '').trim();
      if (d) mirrorSet.add(d);
    });
  }
  const sourcePaths = rightGroup
    ? Array.from(rightGroup.querySelectorAll('path'))
    : Array.from(epLayer.querySelectorAll('path'));
  const shapes = [];
  sourcePaths.forEach(p => {
    const d = (p.getAttribute('d') || '').trim();
    if (!d) return;
    const subpaths = parsePathDataToSubpaths(d);
    const isMirrored = mirrorSet.has(d);
    for (const rawNodes of subpaths) {
      const nodes = applyMatrixToNodes(rawNodes, rootMatrix);
      if (nodes.length >= 3) {
        shapes.push({
          id: `ep${shapes.length + 1}`,
          mirrored: isMirrored,
          nodes
        });
      }
    }
  });
  return shapes.length ? { visible: true, shapes } : null;
}

export function parseSvgText(svgText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(svgText || ''), 'image/svg+xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    throw new Error('SVG 文件解析失败，请检查 XML 格式是否完整。');
  }
  const svgEl = doc.documentElement;
  if (!svgEl || svgEl.localName.toLowerCase() !== 'svg') {
    throw new Error('未找到有效的 <svg> 根节点。');
  }

  let meta = null;
  const metaEl = svgEl.querySelector('metadata');
  if (metaEl && metaEl.textContent) {
    try {
      const parsed = JSON.parse(metaEl.textContent.trim());
      if (parsed && typeof parsed === 'object') meta = parsed;
    } catch {
      // Ignore non-JSON metadata.
    }
  }

  const vb = parseViewBox(svgEl);
  const rootMatrix = computeFitMatrix(vb);
  const marks = [];
  let detectedInk = null;

  // Case 1: Native Tiger Mark Studio / Atelier exported SVG (perfect round-trip!)
  const rightGroup = svgEl.querySelector('#markLayer .marks-right, .marks-right');
  const mirrorGroup = svgEl.querySelector('#markLayer .marks-mirror, .marks-mirror');
  const isStudioExport = Boolean(rightGroup);

  if (isStudioExport) {
    const mirrorPathSet = new Set();
    if (mirrorGroup) {
      mirrorGroup.querySelectorAll('path').forEach(p => {
        const d = (p.getAttribute('d') || '').trim();
        if (d) mirrorPathSet.add(d);
      });
    }
    const rightPaths = Array.from(rightGroup.querySelectorAll('path'));
    for (const p of rightPaths) {
      const d = (p.getAttribute('d') || '').trim();
      if (!d) continue;
      if (!detectedInk) detectedInk = normalizeHexFill(p.getAttribute('fill'));
      const subpaths = parsePathDataToSubpaths(d);
      const isMirrored = mirrorPathSet.has(d);
      for (const rawNodes of subpaths) {
        const nodes = applyMatrixToNodes(rawNodes, rootMatrix);
        if (nodes.length >= 3) {
          marks.push({
            groupId: inferZoneFromNodes(nodes),
            mirrored: isMirrored,
            nodes
          });
        }
      }
    }
  } else {
    // Case 2: General external SVG (Illustrator, Figma, Inkscape, custom)
    const walk = (el, accMatrix, inheritedFill) => {
      const tag = (el.localName || el.tagName || '').toLowerCase();
      if (SKIP_TAGS.has(tag)) return;
      if (
        el.id === 'underLayer' ||
        el.id === 'furClipWrap' ||
        el.id === 'furLayer' ||
        el.id === 'eyePatchLayer' ||
        el.id === 'overLayer' ||
        el.id === 'interactionLayer'
      ) return;
      if (el.getAttribute('display') === 'none' || el.getAttribute('visibility') === 'hidden') return;

      const localTransform = parseTransform(el.getAttribute('transform'));
      const mat = mulMatrix(accMatrix, localTransform);
      const ownFill = el.getAttribute('fill');
      const effectiveFill = ownFill != null ? ownFill : inheritedFill;

      let shapeSubpaths = [];
      if (tag === 'path') {
        shapeSubpaths = parsePathDataToSubpaths(el.getAttribute('d') || '');
      } else if (tag === 'polygon' || tag === 'polyline') {
        const n = polygonToNodes(el.getAttribute('points'));
        if (n.length >= 3) shapeSubpaths = [n];
      } else if (tag === 'ellipse') {
        const cx = parseFloat(el.getAttribute('cx')) || 0;
        const cy = parseFloat(el.getAttribute('cy')) || 0;
        const rx = parseFloat(el.getAttribute('rx')) || 0;
        const ry = parseFloat(el.getAttribute('ry')) || 0;
        if (rx > 0.5 && ry > 0.5) shapeSubpaths = [ellipseToNodes(cx, cy, rx, ry)];
      } else if (tag === 'circle') {
        const cx = parseFloat(el.getAttribute('cx')) || 0;
        const cy = parseFloat(el.getAttribute('cy')) || 0;
        const r = parseFloat(el.getAttribute('r')) || 0;
        if (r > 0.5) shapeSubpaths = [ellipseToNodes(cx, cy, r, r)];
      } else if (tag === 'rect') {
        const x = parseFloat(el.getAttribute('x')) || 0;
        const y = parseFloat(el.getAttribute('y')) || 0;
        const w = parseFloat(el.getAttribute('width')) || 0;
        const h = parseFloat(el.getAttribute('height')) || 0;
        // Skip full-canvas background rectangles
        const isBackdrop = w >= vb.w * 0.85 && h >= vb.h * 0.85;
        if (!isBackdrop && w > 0.5 && h > 0.5) {
          const rx = parseFloat(el.getAttribute('rx')) || 0;
          const ry = parseFloat(el.getAttribute('ry')) || 0;
          const n = rectToNodes(x, y, w, h, rx, ry);
          if (n.length >= 3) shapeSubpaths = [n];
        }
      }

      if (shapeSubpaths.length) {
        if (!detectedInk) detectedInk = normalizeHexFill(effectiveFill);
        for (const rawNodes of shapeSubpaths) {
          const nodes = applyMatrixToNodes(rawNodes, mat);
          if (nodes.length >= 3) {
            marks.push({
              groupId: inferZoneFromNodes(nodes),
              mirrored: false,
              nodes
            });
          }
        }
      }

      for (const child of el.children) {
        walk(child, mat, effectiveFill);
      }
    };

    for (const child of svgEl.children) {
      walk(child, rootMatrix, svgEl.getAttribute('fill'));
    }
  }

  // Parse editable facial fur mask & eye-patch layers (prefer lossless metadata, fallback to DOM)
  let furMask = null;
  if (meta?.furMask && Array.isArray(meta.furMask.nodes)) {
    const nodes = sanitizeNodes(meta.furMask.nodes);
    if (nodes && nodes.length >= 2) {
      furMask = {
        visible: meta.furMask.visible !== false,
        mirrored: meta.furMask.mirrored !== false,
        nodes
      };
    }
  }
  if (!furMask) furMask = parseFurMaskFromDom(svgEl, rootMatrix);

  let eyePatch = null;
  if (meta?.eyePatch && Array.isArray(meta.eyePatch.shapes)) {
    const shapes = [];
    for (const s of meta.eyePatch.shapes) {
      const nodes = sanitizeNodes(s?.nodes);
      if (nodes && nodes.length >= 3) {
        shapes.push({
          id: `ep${shapes.length + 1}`,
          mirrored: s.mirrored !== false,
          nodes
        });
      }
    }
    if (shapes.length) {
      eyePatch = { visible: meta.eyePatch.visible !== false, shapes };
    }
  }
  if (!eyePatch) eyePatch = parseEyePatchFromDom(svgEl, rootMatrix);

  // Put marks in canonical zone order
  const ordered = [];
  for (const g of GROUPS) ordered.push(...marks.filter(m => m.groupId === g.id));

  return {
    marks: ordered,
    furMask,
    eyePatch,
    ink: detectedInk,
    seed: meta?.seed || null,
    motif: meta?.motif || null,
    isStudioExport
  };
}

export function readSvgFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取 SVG 文件失败'));
    reader.readAsText(file, 'utf-8');
  });
}
