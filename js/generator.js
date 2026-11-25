/* ============================================================
   Procedural bilateral marking generators calibrated to the
   new tiger portrait anatomy (640×800 viewBox, axis x = 320)
   ============================================================ */

import { FREE_RANGES } from './config.js';
import { clamp, hashSeed, mulberry32, ri, rr } from './utils.js';
import { copyNode, makeStripe } from './geometry.js';
import { getPreset, groupCount, nextMarkId, state } from './state.js';

export function rangeForGroup(group) {
  if (!state.constrained) return FREE_RANGES[group] || [1, 4];
  const preset = getPreset();
  return preset.ranges[group] || [1, 4];
}

export function chooseCounts(rng, constrained) {
  const counts = {};
  for (const id of ['brow', 'cheek', 'jaw', 'muzzle']) {
    const range = constrained ? (getPreset().ranges[id] || [1, 4]) : FREE_RANGES[id];
    counts[id] = ri(rng, range[0], range[1]);
  }
  return counts;
}

export function generateForehead(rng, motifId, style) {
  const result = [];
  const add = nodes => result.push({ groupId: 'forehead', nodes });
  const L = style.length;
  const W = style.width;
  const noise = 0.56 * style.noise;

  const bar = (y, len, width, angle, curve) => {
    add(
      makeStripe(
        { x: 320, y },
        angle,
        len * L * rr(rng, 0.96, 1.04),
        Math.max(3.6, width * W * rr(rng, 0.94, 1.06)),
        curve * style.curve * rr(rng, 0.9, 1.1),
        rng,
        { noise, flatRoot: true, sharpTip: true }
      )
    );
  };

  // Forehead orange window spans roughly x=275..365, y=242..325
  // (hair bangs naturally sit above/over the upper fringe via #overLayer).
  if (motifId === 'wang') {
    bar(252 + rr(rng, -1.8, 1.8), 44, 11.2, rr(rng, 1, 4.5), -0.04);
    bar(276 + rr(rng, -1.6, 1.6), 36, 9.8, rr(rng, -2.5, 1.2), 0.04);
    bar(299 + rr(rng, -1.5, 1.5), 29, 8.6, rr(rng, 2, 5.5), -0.055);
    add(
      makeStripe(
        { x: 323.4 + rr(rng, -0.3, 0.3), y: 249 + rr(rng, -1.5, 1.5) },
        89 + rr(rng, -1.0, 1.0),
        62 * L,
        7.8 * W,
        rr(rng, -0.04, 0.04),
        rng,
        { noise: 0.38, sharpTip: true }
      )
    );
  } else if (motifId === 'flame') {
    add(
      makeStripe(
        { x: 321.5, y: 314 },
        -82 + rr(rng, -2, 2),
        70 * L,
        12.5 * W,
        -0.16 * style.curve,
        rng,
        { noise, sharpTip: true }
      )
    );
    add(
      makeStripe(
        { x: 331, y: 307 },
        -60 + rr(rng, -2.5, 2.5),
        55 * L,
        9.4 * W,
        0.28 * style.curve,
        rng,
        { noise, sharpTip: true }
      )
    );
    add(
      makeStripe(
        { x: 342, y: 299 },
        -38 + rr(rng, -3, 3),
        36 * L,
        6.8 * W,
        -0.2 * style.curve,
        rng,
        { noise, sharpTip: true }
      )
    );
    add(
      makeStripe(
        { x: 321.8, y: 322 },
        88 + rr(rng, -2.5, 2.5),
        24 * L,
        6.0 * W,
        0.1,
        rng,
        { noise: 0.36, sharpTip: true }
      )
    );
  } else if (motifId === 'crescent') {
    add(
      makeStripe(
        { x: 320, y: 273 },
        -6 + rr(rng, -0.8, 0.8),
        48 * L,
        10.5 * W,
        -0.44 * style.curve,
        rng,
        { noise, flatRoot: true, sharpTip: true }
      )
    );
    add(
      makeStripe(
        { x: 320, y: 294 },
        -1 + rr(rng, -0.8, 0.8),
        36 * L,
        7.0 * W,
        -0.28 * style.curve,
        rng,
        { noise, flatRoot: true, sharpTip: true }
      )
    );
    add(
      makeStripe(
        { x: 323.5, y: 316 },
        -72 + rr(rng, -2.5, 2.5),
        30 * L,
        6.2 * W,
        0.3 * style.curve,
        rng,
        { noise: 0.5, sharpTip: true }
      )
    );
  } else if (motifId === 'peak') {
    add(
      makeStripe(
        { x: 321, y: 314 },
        -75 + rr(rng, -2, 2),
        71 * L,
        11.8 * W,
        0.04 * style.curve,
        rng,
        { noise, sharpTip: true }
      )
    );
    add(
      makeStripe(
        { x: 330.5, y: 315 },
        -49 + rr(rng, -2, 2),
        54 * L,
        8.8 * W,
        -0.22 * style.curve,
        rng,
        { noise, sharpTip: true }
      )
    );
    add(
      makeStripe(
        { x: 341, y: 309 },
        -28 + rr(rng, -2, 2),
        35 * L,
        6.2 * W,
        0.16 * style.curve,
        rng,
        { noise: 0.45, sharpTip: true }
      )
    );
  }
  return result;
}

export function generateBrow(rng, count, style) {
  const marks = [];
  const n = Math.max(1, count);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    // Arching brow accents visible between bangs and eyebrows, sweeping out toward the temple
    const rootX = clamp(354 + t * 24 + rr(rng, -2, 2), 342, 396);
    const rootY = 286 - t * 8 + rr(rng, -2, 2);
    const angle = -18 + t * 11 + rr(rng, -2.2, 2.2);
    const len = (48 + 15 * Math.sin(t * Math.PI * 0.85) + (i === 0 ? 4 : 0)) * style.length;
    const width = (8.4 + 1.5 * rng()) * style.width;
    const curve = (0.08 - t * 0.05 + rr(rng, -0.04, 0.04)) * style.curve;
    marks.push({
      groupId: 'brow',
      nodes: makeStripe(
        { x: rootX, y: rootY },
        angle,
        len,
        width,
        curve,
        rng,
        { noise: 0.68 * style.noise, sharpTip: true }
      )
    });
  }
  return marks;
}

export function generateCheek(rng, count, style) {
  const marks = [];
  const n = Math.max(1, count);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    // Root near outer cheek ruff and sweep inward so every stripe tapers
    // cleanly to a feline brush tip across the orange cheek.
    const rootX = clamp(546 - t * 14 + rr(rng, -3, 3), 514, 566);
    const rootY = 374 + t * 124 + rr(rng, -3, 3);
    const angle = 186 + t * 22 + rr(rng, -3, 3);
    const len = (110 + 24 * Math.sin(t * Math.PI) + rr(rng, -4, 5)) * style.length;
    const width = (13.6 + 3.4 * Math.sin(t * Math.PI) + rr(rng, -0.9, 1.2)) * style.width;
    const curve = (0.16 - t * 0.24 + rr(rng, -0.04, 0.04)) * style.curve;
    marks.push({
      groupId: 'cheek',
      nodes: makeStripe(
        { x: rootX, y: rootY },
        angle,
        len,
        width,
        curve,
        rng,
        { noise: 0.72 * style.noise, sharpTip: true }
      )
    });
  }
  return marks;
}

export function generateJaw(rng, count, style) {
  const marks = [];
  const n = Math.max(1, count);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.45 : i / (n - 1);
    // Diagonal neck & lower-ruff stripes sweeping inward-downward from the outer collar edge
    const rootX = clamp(544 - t * 18 + rr(rng, -2.5, 2.5), 506, 560);
    const rootY = 532 + t * 34 + rr(rng, -3, 3);
    const angle = 142 - t * 14 + rr(rng, -3.5, 3.5);
    const len = (70 + t * 14 + rr(rng, -3, 4)) * style.length;
    const width = (11.8 + 1.8 * t + rr(rng, -0.8, 0.9)) * style.width;
    const curve = (-0.12 + t * 0.05) * style.curve + rr(rng, -0.03, 0.03);
    marks.push({
      groupId: 'jaw',
      nodes: makeStripe(
        { x: rootX, y: rootY },
        angle,
        len,
        width,
        curve,
        rng,
        { noise: 0.74 * style.noise, sharpTip: true }
      )
    });
  }
  return marks;
}

export function generateMuzzle(rng, count, style) {
  const marks = [];
  // Calibrated to the clean white muzzle pads beside the pink nose, clear of smile creases
  const spots = [
    { x: 374, y: 460, a: 12, l: 10.5, w: 4.8, c: 0.16 },
    { x: 396, y: 465, a: 18, l: 9.8, w: 4.4, c: 0.14 },
    { x: 360, y: 479, a: 4, l: 10.2, w: 4.6, c: -0.14 },
    { x: 386, y: 484, a: 16, l: 8.8, w: 4.1, c: 0.12 }
  ];
  const n = clamp(count, 0, spots.length);
  for (let i = 0; i < n; i++) {
    const s = spots[i];
    const len = s.l * clamp(style.length, 0.82, 1.18) * rr(rng, 0.88, 1.12);
    const width = s.w * clamp(style.width, 0.78, 1.22) * rr(rng, 0.9, 1.1);
    marks.push({
      groupId: 'muzzle',
      nodes: makeStripe(
        { x: s.x + rr(rng, -2, 2), y: s.y + rr(rng, -2, 2) },
        s.a + rr(rng, -6, 6),
        len,
        width,
        s.c + rr(rng, -0.14, 0.14),
        rng,
        { noise: 0.35, sharpTip: true }
      )
    });
  }
  return marks;
}

export function numberMarks(marks) {
  marks.forEach((m, i) => {
    m.id = `m${i + 1}`;
  });
  return marks;
}

export function buildGeneratedMarks({ seed, constrained, motif, preserveLocks = false }) {
  const preset = getPreset();
  const style = { ...preset.style };
  if (!constrained) {
    style.width *= rr(mulberry32(hashSeed(seed + ':width')), 0.88, 1.14);
    style.length *= rr(mulberry32(hashSeed(seed + ':length')), 0.92, 1.1);
    style.noise *= rr(mulberry32(hashSeed(seed + ':noise')), 0.8, 1.25);
  }
  const hashKey = [preset.id, seed, constrained ? 'constrained' : 'free', motif || preset.motif].join('|');
  const rng = mulberry32(hashSeed(hashKey));
  const counts = chooseCounts(rng, constrained);
  const marks = [];

  const keepLocked = id => preserveLocks && state.lockedGroups.includes(id);
  const existingFor = id =>
    state.marks
      .filter(m => m.groupId === id)
      .map(m => ({ ...m, nodes: m.nodes.map(copyNode) }));

  if (keepLocked('forehead') && existingFor('forehead').length) {
    marks.push(...existingFor('forehead'));
  } else {
    marks.push(...generateForehead(rng, motif || preset.motif, style));
  }

  const groupBuilders = {
    brow: generateBrow,
    cheek: generateCheek,
    jaw: generateJaw,
    muzzle: generateMuzzle
  };
  for (const id of ['brow', 'cheek', 'jaw', 'muzzle']) {
    if (keepLocked(id) && existingFor(id).length) {
      marks.push(...existingFor(id));
    } else {
      marks.push(...groupBuilders[id](rng, counts[id], style));
    }
  }
  return numberMarks(marks);
}

export function makeExtraMark(groupId) {
  const rng = mulberry32(
    hashSeed(`extra|${state.seed}|${groupId}|${Date.now()}|${state.marks.length}`)
  );
  const style = { ...getPreset().style };
  let nodes;
  if (groupId === 'forehead') {
    nodes = makeStripe(
      { x: 320, y: rr(rng, 260, 306) },
      rr(rng, -5, 6),
      rr(rng, 24, 42) * style.length,
      rr(rng, 6.2, 9.0) * style.width,
      rr(rng, -0.15, 0.15),
      rng,
      { noise: 0.48, flatRoot: true, sharpTip: true }
    );
  } else {
    const count = groupCount(groupId) + 1;
    const builders = {
      brow: generateBrow,
      cheek: generateCheek,
      jaw: generateJaw,
      muzzle: generateMuzzle
    };
    const arr = builders[groupId](rng, count, style);
    nodes = arr[arr.length - 1].nodes;
  }
  return { id: nextMarkId(), groupId, nodes };
}
