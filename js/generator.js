/* ============================================================
   Procedural bilateral marking generators calibrated to natural
   anthro tiger anatomy & the reference tiger portrait (640×800)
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

/* Scale a spine radially from its first anchor point along its overall span. */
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
   1. Forehead / glabella motifs (x = 320..368, y = 248..316)
   Inspired by natural Bengal glabella teardrops & feline crowns
   ------------------------------------------------------------ */
export function generateForehead(rng, motifId, style) {
  const result = [];
  const add = nodes => result.push({ groupId: 'forehead', nodes });
  const L = clamp(style.length, 0.88, 1.14);
  const W = clamp(style.width, 0.72, 1.24);
  const N = style.noise;

  if (motifId === 'wang') {
    // Authentic glabella diamond + flanking curved teardrop blades (from reference portrait)
    // 1) Sleek central forehead spindle along x=320 (mirrored half fuses cleanly into a diamond)
    const topY = 262 + rr(rng, -2.5, 2.5);
    const botY = topY + 44 * L + rr(rng, -2, 2);
    const midY = (topY + botY) * 0.5;
    const halfW = 5.4 * W * rr(rng, 0.92, 1.08);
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

    // 2) Paired curved glabella teardrop/flame strokes beside the inner brows
    const tearBase = jitterSpine(
      [
        { x: 353, y: 274 },
        { x: 348, y: 284 },
        { x: 343, y: 294 },
        { x: 339, y: 306 }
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

    // 3) Subtle regal Bengal brow-crown arch tucked gracefully beneath the upper bangs
    const crown = jitterSpine(
      [
        { x: 320, y: 255 },
        { x: 334, y: 253 },
        { x: 348, y: 251 },
        { x: 360, y: 255 }
      ],
      rng,
      1.2,
      1.0,
      N
    );
    crown[0].x = 320;
    add(
      makeCurvedBlade(
        crown,
        scaleWidths([5.6, 4.8, 3.2, 1.0], W, rng, N),
        { flatRoot: true, sharpEnd: true, tension: 0.84 }
      )
    );
  } else if (motifId === 'flame') {
    // Rising triple-tongue feline flame crest
    const centerFlame = jitterSpine(
      [
        { x: 320.6, y: 314 },
        { x: 322.5, y: 294 },
        { x: 321.5, y: 272 },
        { x: 320.5, y: 250 }
      ],
      rng,
      1.0,
      1.8,
      N
    );
    add(
      makeCurvedBlade(
        stretchSpine(centerFlame, L),
        scaleWidths([2, 10.5, 8.2, 1.5], W, rng, N),
        { sharpStart: true, sharpEnd: true, tension: 0.84 }
      )
    );

    const sideFlame = jitterSpine(
      [
        { x: 335, y: 308 },
        { x: 343, y: 292 },
        { x: 351, y: 275 },
        { x: 356, y: 259 }
      ],
      rng,
      1.6,
      1.8,
      N
    );
    add(
      makeCurvedBlade(
        stretchSpine(sideFlame, L),
        scaleWidths([1.5, 8.8, 6.8, 1.4], W, rng, N),
        { sharpStart: true, sharpEnd: true, bias: 0.12, tension: 0.86 }
      )
    );

    const outerSpark = jitterSpine(
      [
        { x: 351, y: 299 },
        { x: 361, y: 287 },
        { x: 371, y: 276 }
      ],
      rng,
      1.5,
      1.5,
      N
    );
    add(
      makeCurvedBlade(
        stretchSpine(outerSpark, L),
        scaleWidths([1.5, 6.2, 1.2], W, rng, N),
        { sharpStart: true, sharpEnd: true, tension: 0.85 }
      )
    );
  } else if (motifId === 'crescent') {
    // Graceful curved snow-tiger crescent arcs sweeping outward toward the brows
    const upperArc = jitterSpine(
      [
        { x: 320, y: 274 },
        { x: 334, y: 268 },
        { x: 349, y: 263 },
        { x: 363, y: 266 }
      ],
      rng,
      1.4,
      1.4,
      N
    );
    upperArc[0].x = 320;
    add(
      makeCurvedBlade(
        upperArc,
        scaleWidths([8.6, 7.6, 4.8, 1.2], W, rng, N),
        { flatRoot: true, sharpEnd: true, tension: 0.88 }
      )
    );

    const lowerArc = jitterSpine(
      [
        { x: 320, y: 294 },
        { x: 331, y: 290 },
        { x: 344, y: 285 },
        { x: 355, y: 286 }
      ],
      rng,
      1.2,
      1.2,
      N
    );
    lowerArc[0].x = 320;
    add(
      makeCurvedBlade(
        lowerArc,
        scaleWidths([6.2, 5.4, 3.6, 1.0], W, rng, N),
        { flatRoot: true, sharpEnd: true, tension: 0.88 }
      )
    );

    // Delicate glabella teardrop anchor
    const drop = jitterSpine(
      [
        { x: 320, y: 300 },
        { x: 322, y: 309 },
        { x: 320, y: 318 }
      ],
      rng,
      0.5,
      1.0,
      N
    );
    add(
      makeCurvedBlade(
        drop,
        scaleWidths([1, 5.2, 1], W, rng, N),
        { sharpStart: true, sharpEnd: true, tension: 0.8 }
      )
    );
  } else if (motifId === 'peak') {
    // Sharp chevron mountain-ridge forehead markings
    const mainPeak = jitterSpine(
      [
        { x: 320, y: 262 },
        { x: 332, y: 277 },
        { x: 345, y: 294 },
        { x: 355, y: 304 }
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
        scaleWidths([8.8, 8.2, 5.4, 1.2], W, rng, N),
        { flatRoot: true, sharpEnd: true, tension: 0.78 }
      )
    );

    const innerPeak = jitterSpine(
      [
        { x: 320, y: 285 },
        { x: 329, y: 296 },
        { x: 338, y: 308 }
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
        scaleWidths([6.2, 5.2, 1.2], W, rng, N),
        { flatRoot: true, sharpEnd: true, tension: 0.8 }
      )
    );

    const templeSpur = jitterSpine(
      [
        { x: 346, y: 274 },
        { x: 356, y: 268 },
        { x: 368, y: 266 }
      ],
      rng,
      1.4,
      1.4,
      N
    );
    add(
      makeCurvedBlade(
        templeSpur,
        scaleWidths([1.5, 6.2, 1.2], W, rng, N),
        { sharpStart: true, sharpEnd: true, tension: 0.84 }
      )
    );
  }
  return result;
}

/* ------------------------------------------------------------
   2. Brow / outer-eye hooks (x = 415..500, y = 275..395)
   Hugs the outer eye corner and upper temple like real tiger markings
   ------------------------------------------------------------ */
export function generateBrow(rng, count, style) {
  const marks = [];
  const n = clamp(count, 1, 3);
  const L = clamp(style.length, 0.88, 1.14);
  const W = clamp(style.width, 0.72, 1.24);
  const N = style.noise;

  // Template 0: Signature outer-eye crescent hook sweeping from temple down under outer eyelid
  const eyeHook = jitterSpine(
    [
      { x: 478, y: 320 },
      { x: 474, y: 342 },
      { x: 461, y: 361 },
      { x: 441, y: 371 },
      { x: 418, y: 375 }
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
    // Template 1: Sweeping upper-cheek crescent curving gracefully below the outer eye hook
    const subEyeBlade = jitterSpine(
      [
        { x: 492, y: 348 },
        { x: 484, y: 374 },
        { x: 468, y: 392 },
        { x: 446, y: 400 },
        { x: 428, y: 400 }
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
    // Template 2: Sleek upper brow/temple flare arching above the eyebrow ridge
    const upperAccent = jitterSpine(
      [
        { x: 366, y: 278 },
        { x: 386, y: 270 },
        { x: 408, y: 266 },
        { x: 428, y: 268 }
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
   3. Cheek & sideburn ruff sweep (x = 425..535, y = 295..530)
   Models the iconic vertical curving cheek-ruff band + branching
   feline blades hugging the cheekbone contour
   ------------------------------------------------------------ */
export function generateCheek(rng, count, style) {
  const marks = [];
  const n = clamp(count, 1, 7);
  const L = clamp(style.length, 0.88, 1.14);
  const W = clamp(style.width, 0.72, 1.24);
  const N = style.noise;

  // Primary structural marking: sweeping sideburn-to-cheek-ruff arc along orange/white border
  const sideburnArc = jitterSpine(
    [
      { x: 477, y: 294 },
      { x: 495, y: 338 },
      { x: 506, y: 388 },
      { x: 504, y: 436 },
      { x: 486, y: 476 },
      { x: 458, y: 504 },
      { x: 438, y: 526 }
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

  // Curated anatomical cheek blades branching/sweeping inward from the cheek-ruff contour
  const blades = [
    // Mid-lower cheek inward hook curving along the orange/white muzzle transition
    {
      pts: [
        { x: 502, y: 404 },
        { x: 486, y: 422 },
        { x: 465, y: 432 },
        { x: 441, y: 432 }
      ],
      widths: [11.5, 13.2, 8.6, 1.4],
      bias: -0.1
    },
    // Lower cheek downward-inward fang tucking into the white ruff boundary
    {
      pts: [
        { x: 498, y: 442 },
        { x: 480, y: 456 },
        { x: 461, y: 464 },
        { x: 446, y: 480 }
      ],
      widths: [10.8, 12.0, 7.6, 1.4],
      bias: 0.1
    },
    // Outer cheek ruff jagged spur flaring cleanly outward-downward into the white cheek fur
    {
      pts: [
        { x: 492, y: 452 },
        { x: 506, y: 465 },
        { x: 522, y: 476 }
      ],
      widths: [13.0, 11.2, 1.4],
      bias: 0.08
    },
    // Extra upper-cheek slash (for denser presets)
    {
      pts: [
        { x: 504, y: 368 },
        { x: 488, y: 382 },
        { x: 468, y: 388 },
        { x: 449, y: 386 }
      ],
      widths: [9.2, 10.6, 6.8, 1.3],
      bias: -0.1
    },
    // Extra outer ruff tip accent (for very dense presets)
    {
      pts: [
        { x: 514, y: 416 },
        { x: 534, y: 422 },
        { x: 552, y: 420 }
      ],
      widths: [8.4, 7.2, 1.4],
      bias: 0
    },
    // Extra lower-inner cheek whisker-bar
    {
      pts: [
        { x: 484, y: 472 },
        { x: 462, y: 478 },
        { x: 441, y: 474 }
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
   4. Jaw / neck collar diagonal stripes (x = 465..562, y = 510..625)
   Matches the bold sweeping diagonal collar stripes in the reference
   ------------------------------------------------------------ */
export function generateJaw(rng, count, style) {
  const marks = [];
  const n = clamp(count, 1, 4);
  const L = clamp(style.length, 0.88, 1.14);
  const W = clamp(style.width, 0.72, 1.24);
  const N = style.noise;

  const templates = [
    // Primary bold diagonal collar stripe sweeping down-inward across the orange neck patch
    {
      pts: [
        { x: 562, y: 522 },
        { x: 538, y: 544 },
        { x: 510, y: 568 },
        { x: 484, y: 590 }
      ],
      widths: [16.5, 15.2, 10.0, 1.6]
    },
    // Secondary sleek lower collar stripe
    {
      pts: [
        { x: 546, y: 562 },
        { x: 526, y: 580 },
        { x: 504, y: 598 },
        { x: 484, y: 614 }
      ],
      widths: [11.5, 9.8, 6.4, 1.4]
    },
    // Upper jaw-ruff hook connecting cheek ruff toward collar
    {
      pts: [
        { x: 530, y: 492 },
        { x: 508, y: 510 },
        { x: 486, y: 524 },
        { x: 468, y: 534 }
      ],
      widths: [9.8, 8.8, 5.4, 1.3]
    },
    // Lower chin-side delicate accent
    {
      pts: [
        { x: 522, y: 596 },
        { x: 502, y: 612 },
        { x: 482, y: 626 }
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
   5. Muzzle whisker dots (x = 358..406, y = 458..490)
   Delicate, refined feline whisker spots clear of the smile creases
   ------------------------------------------------------------ */
export function generateMuzzle(rng, count, style) {
  const marks = [];
  const spots = [
    { x: 374, y: 462, dx: 6.8, dy: 1.6, w: 3.6 },
    { x: 394, y: 467, dx: 6.2, dy: 2.0, w: 3.2 },
    { x: 363, y: 478, dx: 6.4, dy: 0.6, w: 3.3 },
    { x: 386, y: 482, dx: 5.8, dy: 1.8, w: 3.0 }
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
    const y = rr(rng, 260, 298);
    nodes = makeCurvedBlade(
      [
        { x: 320, y },
        { x: 334, y: y - rr(rng, 2, 6) },
        { x: 349, y: y - rr(rng, 0, 5) }
      ],
      [6.4 * style.width, 5.2 * style.width, 1.2],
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
