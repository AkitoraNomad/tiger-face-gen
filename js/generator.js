/* ============================================================
   Procedural bilateral marking generators calibrated to the
   restyled swept-back orange-tuft tiger portrait (640×800)
   ============================================================ */

import { FREE_RANGES } from './config.js';
import { clamp, hashSeed, mulberry32, ri, rr } from './utils.js';
import { copyNode, makeCurvedBlade } from './geometry.js';
import { getPreset, groupCount, nextMarkId, state } from './state.js';

function jitterSpine(pts, rng, scaleX, scaleY, noise = 1) {
  return pts.map((p, idx) => {
    const edgeDamp = idx === 0 || idx === pts.length - 1 ? 0.65 : 1;
    return {
      x: p.x + rr(rng, -scaleX, scaleX) * noise * edgeDamp,
      y: p.y + rr(rng, -scaleY, scaleY) * noise * edgeDamp
    };
  });
}

function scaleWidths(ws, mult, rng, noise = 1) {
  return ws.map(w => Math.max(1.2, w * mult * rr(rng, 1 - 0.06 * noise, 1 + 0.06 * noise)));
}

function stretchSpine(pts, factor) {
  if (!pts.length || Math.abs(factor - 1) < 0.005) return pts;
  const o = pts[0];
  return pts.map(p => ({
    x: o.x + (p.x - o.x) * factor,
    y: o.y + (p.y - o.y) * factor
  }));
}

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

/* ------------------------------------------------------------
   1. Forehead / glabella motifs (x = 320..385, y = 228..316)
   Open forehead below swept-back crown fur tufts
   ------------------------------------------------------------ */
export function generateForehead(rng, motifId, style) {
  const result = [];
  const add = nodes => result.push({ groupId: 'forehead', nodes });
  const L = clamp(style.length, 0.88, 1.14);
  const W = clamp(style.width, 0.72, 1.24);
  const N = style.noise;

  if (motifId === 'wang') {
    // Reference-inspired glabella diamond + flanking curved teardrops + subtle crown arch
    const topY = 264 + rr(rng, -2.5, 2.5);
    const botY = topY + 45 * L + rr(rng, -2, 2);
    const midY = (topY + botY) * 0.5;
    const halfW = 5.5 * W * rr(rng, 0.92, 1.08);
    add(
      makeCurvedBlade(
        [
          { x: 320, y: topY },
          { x: 320 + halfW * 0.52, y: topY + (midY - topY) * 0.45 },
          { x: 320 + halfW * 0.65, y: midY },
          { x: 320 + halfW * 0.45, y: midY + (botY - midY) * 0.55 },
          { x: 320, y: botY }
        ],
        [1, halfW * 1.15, halfW * 1.35, halfW * 0.95, 1],
        { sharpStart: true, sharpEnd: true, tension: 0.78 }
      )
    );

    // Paired curved glabella teardrop blades beside the inner brows
    const tearBase = jitterSpine(
      [
        { x: 354, y: 274 },
        { x: 348, y: 285 },
        { x: 343, y: 296 },
        { x: 339, y: 308 }
      ],
      rng,
      1.6,
      1.6,
      N
    );
    add(
      makeCurvedBlade(
        stretchSpine(tearBase, L),
        scaleWidths([2, 10.2, 7.6, 1.5], W, rng, N),
        { sharpStart: true, sharpEnd: true, bias: 0.14, tension: 0.85 }
      )
    );

    // Sleek upper forehead crown wing arching gracefully above the brow ridge
    const crown = jitterSpine(
      [
        { x: 320, y: 245 },
        { x: 341, y: 242 },
        { x: 364, y: 248 },
        { x: 382, y: 260 }
      ],
      rng,
      1.5,
      1.3,
      N
    );
    crown[0].x = 320;
    add(
      makeCurvedBlade(
        crown,
        scaleWidths([8.2, 7.4, 4.8, 1.1], W, rng, N),
        { flatRoot: true, sharpEnd: true, tension: 0.86 }
      )
    );
  } else if (motifId === 'flame') {
    const centerFlame = jitterSpine(
      [
        { x: 320.6, y: 314 },
        { x: 322.5, y: 290 },
        { x: 321.5, y: 262 },
        { x: 320.5, y: 234 }
      ],
      rng,
      1.0,
      1.8,
      N
    );
    add(
      makeCurvedBlade(
        stretchSpine(centerFlame, L),
        scaleWidths([2, 10.8, 8.4, 1.5], W, rng, N),
        { sharpStart: true, sharpEnd: true, tension: 0.84 }
      )
    );

    const sideFlame = jitterSpine(
      [
        { x: 336, y: 306 },
        { x: 345, y: 286 },
        { x: 355, y: 264 },
        { x: 362, y: 244 }
      ],
      rng,
      1.6,
      1.8,
      N
    );
    add(
      makeCurvedBlade(
        stretchSpine(sideFlame, L),
        scaleWidths([1.5, 9.0, 6.8, 1.4], W, rng, N),
        { sharpStart: true, sharpEnd: true, bias: 0.12, tension: 0.86 }
      )
    );

    const outerSpark = jitterSpine(
      [
        { x: 354, y: 290 },
        { x: 367, y: 274 },
        { x: 381, y: 260 }
      ],
      rng,
      1.5,
      1.5,
      N
    );
    add(
      makeCurvedBlade(
        stretchSpine(outerSpark, L),
        scaleWidths([1.5, 6.4, 1.2], W, rng, N),
        { sharpStart: true, sharpEnd: true, tension: 0.85 }
      )
    );
  } else if (motifId === 'crescent') {
    const upperArc = jitterSpine(
      [
        { x: 320, y: 256 },
        { x: 339, y: 249 },
        { x: 360, y: 246 },
        { x: 380, y: 254 }
      ],
      rng,
      1.5,
      1.4,
      N
    );
    upperArc[0].x = 320;
    add(
      makeCurvedBlade(
        upperArc,
        scaleWidths([8.8, 7.8, 5.0, 1.2], W, rng, N),
        { flatRoot: true, sharpEnd: true, tension: 0.88 }
      )
    );

    const lowerArc = jitterSpine(
      [
        { x: 320, y: 280 },
        { x: 334, y: 275 },
        { x: 350, y: 271 },
        { x: 364, y: 275 }
      ],
      rng,
      1.3,
      1.3,
      N
    );
    lowerArc[0].x = 320;
    add(
      makeCurvedBlade(
        lowerArc,
        scaleWidths([6.4, 5.5, 3.6, 1.0], W, rng, N),
        { flatRoot: true, sharpEnd: true, tension: 0.88 }
      )
    );

    const drop = jitterSpine(
      [
        { x: 320, y: 290 },
        { x: 322, y: 301 },
        { x: 320, y: 312 }
      ],
      rng,
      0.5,
      1.0,
      N
    );
    add(
      makeCurvedBlade(
        drop,
        scaleWidths([1, 5.4, 1], W, rng, N),
        { sharpStart: true, sharpEnd: true, tension: 0.8 }
      )
    );
  } else if (motifId === 'peak') {
    const mainPeak = jitterSpine(
      [
        { x: 320, y: 242 },
        { x: 335, y: 260 },
        { x: 352, y: 278 },
        { x: 364, y: 290 }
      ],
      rng,
      1.5,
      1.5,
      N
    );
    mainPeak[0].x = 320;
    add(
      makeCurvedBlade(
        mainPeak,
        scaleWidths([9.2, 8.4, 5.6, 1.2], W, rng, N),
        { flatRoot: true, sharpEnd: true, tension: 0.78 }
      )
    );

    const innerPeak = jitterSpine(
      [
        { x: 320, y: 272 },
        { x: 331, y: 286 },
        { x: 342, y: 300 }
      ],
      rng,
      1.2,
      1.2,
      N
    );
    innerPeak[0].x = 320;
    add(
      makeCurvedBlade(
        innerPeak,
        scaleWidths([6.4, 5.4, 1.2], W, rng, N),
        { flatRoot: true, sharpEnd: true, tension: 0.8 }
      )
    );

    const templeSpur = jitterSpine(
      [
        { x: 356, y: 254 },
        { x: 371, y: 249 },
        { x: 388, y: 252 }
      ],
      rng,
      1.4,
      1.4,
      N
    );
    add(
      makeCurvedBlade(
        templeSpur,
        scaleWidths([1.5, 6.4, 1.2], W, rng, N),
        { sharpStart: true, sharpEnd: true, tension: 0.84 }
      )
    );
  }
  return result;
}

/* ------------------------------------------------------------
   2. Brow / outer-eye hooks (x = 415..500, y = 265..402)
   ------------------------------------------------------------ */
export function generateBrow(rng, count, style) {
  const marks = [];
  const n = clamp(count, 1, 3);
  const L = clamp(style.length, 0.88, 1.14);
  const W = clamp(style.width, 0.72, 1.24);
  const N = style.noise;

  const eyeHook = jitterSpine(
    [
      { x: 478, y: 322 },
      { x: 474, y: 344 },
      { x: 461, y: 363 },
      { x: 441, y: 373 },
      { x: 418, y: 377 }
    ],
    rng,
    2.4,
    2.2,
    N
  );
  marks.push({
    groupId: 'brow',
    nodes: makeCurvedBlade(
      stretchSpine(eyeHook, L),
      scaleWidths([4.5, 11.2, 10.6, 6.2, 1.4], W, rng, N),
      { sharpStart: true, sharpEnd: true, bias: -0.14, tension: 0.88 }
    )
  });

  if (n >= 2) {
    const subEyeBlade = jitterSpine(
      [
        { x: 492, y: 350 },
        { x: 484, y: 376 },
        { x: 468, y: 394 },
        { x: 446, y: 402 },
        { x: 428, y: 402 }
      ],
      rng,
      2.6,
      2.4,
      N
    );
    marks.push({
      groupId: 'brow',
      nodes: makeCurvedBlade(
        stretchSpine(subEyeBlade, L),
        scaleWidths([5.5, 13.5, 11.4, 6.2, 1.3], W, rng, N),
        { sharpStart: true, sharpEnd: true, bias: -0.12, tension: 0.88 }
      )
    });
  }

  if (n >= 3) {
    const upperAccent = jitterSpine(
      [
        { x: 376, y: 274 },
        { x: 400, y: 266 },
        { x: 426, y: 266 },
        { x: 450, y: 276 }
      ],
      rng,
      2.2,
      1.8,
      N
    );
    marks.push({
      groupId: 'brow',
      nodes: makeCurvedBlade(
        stretchSpine(upperAccent, L),
        scaleWidths([1.5, 7.6, 6.2, 1.4], W, rng, N),
        { sharpStart: true, sharpEnd: true, tension: 0.86 }
      )
    });
  }

  return marks;
}

/* ------------------------------------------------------------
   3. Cheek & sideburn ruff sweep (x = 425..535, y = 295..532)
   ------------------------------------------------------------ */
export function generateCheek(rng, count, style) {
  const marks = [];
  const n = clamp(count, 1, 7);
  const L = clamp(style.length, 0.88, 1.14);
  const W = clamp(style.width, 0.72, 1.24);
  const N = style.noise;

  const sideburnArc = jitterSpine(
    [
      { x: 477, y: 296 },
      { x: 495, y: 340 },
      { x: 506, y: 390 },
      { x: 504, y: 438 },
      { x: 486, y: 478 },
      { x: 458, y: 506 },
      { x: 438, y: 528 }
    ],
    rng,
    2.6,
    2.6,
    N
  );
  marks.push({
    groupId: 'cheek',
    nodes: makeCurvedBlade(
      sideburnArc,
      scaleWidths([5.5, 13.5, 18.0, 20.5, 17.0, 9.5, 1.6], W, rng, N),
      { sharpStart: true, sharpEnd: true, bias: 0.14, tension: 0.88 }
    )
  });

  const blades = [
    {
      pts: [
        { x: 502, y: 406 },
        { x: 486, y: 424 },
        { x: 465, y: 434 },
        { x: 441, y: 434 }
      ],
      widths: [11.5, 13.2, 8.6, 1.4],
      bias: -0.1
    },
    {
      pts: [
        { x: 498, y: 444 },
        { x: 480, y: 458 },
        { x: 461, y: 466 },
        { x: 446, y: 482 }
      ],
      widths: [10.8, 12.0, 7.6, 1.4],
      bias: 0.1
    },
    {
      pts: [
        { x: 492, y: 454 },
        { x: 506, y: 467 },
        { x: 522, y: 478 }
      ],
      widths: [13.0, 11.2, 1.4],
      bias: 0.08
    },
    {
      pts: [
        { x: 504, y: 370 },
        { x: 488, y: 384 },
        { x: 468, y: 390 },
        { x: 449, y: 388 }
      ],
      widths: [9.2, 10.6, 6.8, 1.3],
      bias: -0.1
    },
    {
      pts: [
        { x: 514, y: 418 },
        { x: 534, y: 424 },
        { x: 552, y: 422 }
      ],
      widths: [8.4, 7.2, 1.4],
      bias: 0
    },
    {
      pts: [
        { x: 484, y: 474 },
        { x: 462, y: 480 },
        { x: 441, y: 476 }
      ],
      widths: [7.8, 6.4, 1.2],
      bias: -0.06
    }
  ];

  const bladeCount = Math.min(n - 1, blades.length);
  for (let i = 0; i < bladeCount; i++) {
    const b = blades[i];
    const spine = stretchSpine(jitterSpine(b.pts, rng, 2.8, 2.6, N), L);
    marks.push({
      groupId: 'cheek',
      nodes: makeCurvedBlade(
        spine,
        scaleWidths(b.widths, W, rng, N),
        { sharpStart: false, sharpEnd: true, bias: b.bias, tension: 0.88 }
      )
    });
  }

  return marks;
}

/* ------------------------------------------------------------
   4. Jaw / neck collar diagonal stripes (x = 465..562, y = 512..628)
   ------------------------------------------------------------ */
export function generateJaw(rng, count, style) {
  const marks = [];
  const n = clamp(count, 1, 4);
  const L = clamp(style.length, 0.88, 1.14);
  const W = clamp(style.width, 0.72, 1.24);
  const N = style.noise;

  const templates = [
    {
      pts: [
        { x: 562, y: 524 },
        { x: 538, y: 546 },
        { x: 510, y: 570 },
        { x: 484, y: 592 }
      ],
      widths: [16.5, 15.2, 10.0, 1.6]
    },
    {
      pts: [
        { x: 546, y: 564 },
        { x: 526, y: 582 },
        { x: 504, y: 600 },
        { x: 484, y: 616 }
      ],
      widths: [11.5, 9.8, 6.4, 1.4]
    },
    {
      pts: [
        { x: 530, y: 494 },
        { x: 508, y: 512 },
        { x: 486, y: 526 },
        { x: 468, y: 536 }
      ],
      widths: [9.8, 8.8, 5.4, 1.3]
    },
    {
      pts: [
        { x: 522, y: 598 },
        { x: 502, y: 614 },
        { x: 482, y: 628 }
      ],
      widths: [8.4, 6.2, 1.2]
    }
  ];

  for (let i = 0; i < n; i++) {
    const t = templates[i];
    const spine = stretchSpine(jitterSpine(t.pts, rng, 2.5, 2.6, N), L);
    marks.push({
      groupId: 'jaw',
      nodes: makeCurvedBlade(
        spine,
        scaleWidths(t.widths, W, rng, N),
        { sharpStart: false, sharpEnd: true, tension: 0.86 }
      )
    });
  }

  return marks;
}

/* ------------------------------------------------------------
   5. Muzzle whisker dots (x = 358..406, y = 460..492)
   ------------------------------------------------------------ */
export function generateMuzzle(rng, count, style) {
  const marks = [];
  const spots = [
    { x: 374, y: 464, dx: 6.8, dy: 1.6, w: 3.6 },
    { x: 394, y: 469, dx: 6.2, dy: 2.0, w: 3.2 },
    { x: 363, y: 480, dx: 6.4, dy: 0.6, w: 3.3 },
    { x: 386, y: 484, dx: 5.8, dy: 1.8, w: 3.0 }
  ];
  const n = clamp(count, 0, spots.length);
  const L = clamp(style.length, 0.85, 1.15);
  const W = clamp(style.width, 0.8, 1.18);

  for (let i = 0; i < n; i++) {
    const s = spots[i];
    const ox = s.x + rr(rng, -1.6, 1.6);
    const oy = s.y + rr(rng, -1.4, 1.4);
    const dx = s.dx * L * rr(rng, 0.9, 1.12);
    const dy = s.dy * L * rr(rng, 0.85, 1.15);
    const w = s.w * W * rr(rng, 0.9, 1.1);
    marks.push({
      groupId: 'muzzle',
      nodes: makeCurvedBlade(
        [
          { x: ox - dx * 0.5, y: oy - dy * 0.5 },
          { x: ox, y: oy },
          { x: ox + dx * 0.5, y: oy + dy * 0.5 }
        ],
        [1.0, w, 1.0],
        { sharpStart: true, sharpEnd: true, tension: 0.82 }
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
    const y = rr(rng, 240, 296);
    nodes = makeCurvedBlade(
      [
        { x: 320, y },
        { x: 338, y: y - rr(rng, 2, 6) },
        { x: 358, y: y + rr(rng, 0, 6) }
      ],
      [7.2 * style.width, 5.6 * style.width, 1.2],
      { flatRoot: true, sharpEnd: true, tension: 0.85 }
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
