/* ============================================================
   Tiger raster base & foreground occlusion layer manager
   - Loads stripe-free tiger-base.png and tiger-over.png
   - Supports dynamic pelage (fur/hair/nose) & iris recoloring
     via cached offscreen canvas processing
   - Produces self-contained base64 data URLs for SVG export
   ============================================================ */

import { EYE_TONES, HEAD_CLIP_PATH, PALETTES, TIGER_ASSETS, TIGER_IMAGE_BOX } from './config.js';
import { clamp } from './utils.js';

const variantCache = new Map();
let rawImagesPromise = null;
let rawPixelsCache = null;

function hexToRgb(hex) {
  const clean = String(hex).replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixRgb(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
}

function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}

/* Exact fill color for the editable facial fur vector layer, matching
   the raster neck/ear fur color produced by recolorBuffer() for every palette. */
export function getFurMaskFill(paletteId) {
  const palette = PALETTES[paletteId] || PALETTES.bengal;
  if (palette.id === 'bengal') return '#d46f18';
  const r = 212;
  const g = 111;
  const b = 23;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const t = clamp((lum - 0.34) / 0.42, 0, 1);
  const furLight = hexToRgb(palette.furLight);
  const furMid = hexToRgb(palette.fur);
  const furDark = hexToRgb(palette.furDark);
  const mapped =
    t < 0.5 ? mixRgb(furDark, furMid, t * 2) : mixRgb(furMid, furLight, (t - 0.5) * 2);
  const weight = clamp((r - b - 68) / 42, 0, 1);
  return rgbToHex([
    r + (mapped[0] - r) * weight,
    g + (mapped[1] - g) * weight,
    b + (mapped[2] - b) * weight
  ]);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function extractImageData(img) {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  return {
    width: canvas.width,
    height: canvas.height,
    imageData: ctx.getImageData(0, 0, canvas.width, canvas.height),
    dataUrl: canvas.toDataURL('image/png')
  };
}

export function preloadTigerAssets() {
  if (!rawImagesPromise) {
    rawImagesPromise = Promise.all([
      loadImage(TIGER_ASSETS.base),
      loadImage(TIGER_ASSETS.over)
    ]).then(([baseImg, overImg]) => {
      rawPixelsCache = {
        base: extractImageData(baseImg),
        over: extractImageData(overImg)
      };
      // Seed default bengal+ice cache immediately with unmodified crisp originals.
      variantCache.set('bengal|ice', {
        baseUrl: rawPixelsCache.base.dataUrl,
        overUrl: rawPixelsCache.over.dataUrl
      });
      return rawPixelsCache;
    });
  }
  return rawImagesPromise;
}

function recolorBuffer(source, palette, eyeTone, isOverLayer) {
  const { width, height, imageData } = source;
  const src = imageData.data;
  const out = new Uint8ClampedArray(src);

  const recolorFur = palette.id !== 'bengal';
  const recolorEye = eyeTone.id !== 'ice';
  if (!recolorFur && !recolorEye) return source.dataUrl;

  const furLight = hexToRgb(palette.furLight);
  const furMid = hexToRgb(palette.fur);
  const furDark = hexToRgb(palette.furDark);
  const hairBase = hexToRgb(palette.hair || palette.furDark);
  const hairDark = mixRgb(hairBase, [24, 18, 14], 0.32);
  const hairLight = mixRgb(hairBase, [255, 245, 232], 0.2);
  const noseMid = hexToRgb(palette.nose);
  const noseLight = hexToRgb(palette.noseLight);
  const noseDark = hexToRgb(palette.noseDark);

  const eyeLight = hexToRgb(eyeTone.light);
  const eyeMid = hexToRgb(eyeTone.mid);
  const eyeDark = hexToRgb(eyeTone.dark);

  const total = width * height;
  for (let idx = 0; idx < total; idx++) {
    const i = idx * 4;
    const a = src[i + 3];
    if (a < 12) continue;
    const r = src[i];
    const g = src[i + 1];
    const b = src[i + 2];

    // 1. Blue iris recoloring (present on both base and over layers)
    if (recolorEye && b > 92 && b - r > 24 && g > 55) {
      const y = (idx / width) | 0;
      if (y > height * 0.36 && y < height * 0.48) {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const satWeight = clamp((b - r - 24) / 48, 0, 1);
        const mapped =
          lum < 0.45
            ? mixRgb(eyeDark, eyeMid, clamp((lum - 0.15) / 0.3, 0, 1))
            : mixRgb(eyeMid, eyeLight, clamp((lum - 0.45) / 0.42, 0, 1));
        out[i] = Math.round(r + (mapped[0] - r) * satWeight);
        out[i + 1] = Math.round(g + (mapped[1] - g) * satWeight);
        out[i + 2] = Math.round(b + (mapped[2] - b) * satWeight);
        continue;
      }
    }

    if (!recolorFur) continue;

    // 2. Warm orange fur (dominant in base layer)
    if (!isOverLayer && r > 155 && g > 72 && g < 185 && b < 115 && r - b > 68 && r - g > 38) {
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      // Reference orange fur luminance sits around ~0.55
      const t = clamp((lum - 0.34) / 0.42, 0, 1);
      const mapped =
        t < 0.5 ? mixRgb(furDark, furMid, t * 2) : mixRgb(furMid, furLight, (t - 0.5) * 2);
      const weight = clamp((r - b - 68) / 42, 0, 1);
      out[i] = Math.round(r + (mapped[0] - r) * weight);
      out[i + 1] = Math.round(g + (mapped[1] - g) * weight);
      out[i + 2] = Math.round(b + (mapped[2] - b) * weight);
      continue;
    }

    // 3. Spiky brown hair (upper portion of both base and over layers)
    const y = (idx / width) | 0;
    if (y < height * 0.44 && r > 90 && r < 195 && g > 44 && g < 130 && b < 80 && r - b > 36 && r - g > 24) {
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const t = clamp((lum - 0.24) / 0.34, 0, 1);
      const mapped =
        t < 0.5 ? mixRgb(hairDark, hairBase, t * 2) : mixRgb(hairBase, hairLight, (t - 0.5) * 2);
      const weight = clamp((r - b - 36) / 34, 0, 1);
      out[i] = Math.round(r + (mapped[0] - r) * weight);
      out[i + 1] = Math.round(g + (mapped[1] - g) * weight);
      out[i + 2] = Math.round(b + (mapped[2] - b) * weight);
      continue;
    }

    // 4. Pink nose subtle harmony shift
    if (
      y > height * 0.52 &&
      y < height * 0.64 &&
      r > 160 &&
      g > 72 &&
      g < 165 &&
      b > 80 &&
      b < 165 &&
      Math.abs(g - b) < 34 &&
      r - g > 38
    ) {
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const t = clamp((lum - 0.34) / 0.38, 0, 1);
      const mapped =
        t < 0.5 ? mixRgb(noseDark, noseMid, t * 2) : mixRgb(noseMid, noseLight, (t - 0.5) * 2);
      const weight = clamp((r - g - 38) / 32, 0, 1) * 0.85;
      out[i] = Math.round(r + (mapped[0] - r) * weight);
      out[i + 1] = Math.round(g + (mapped[1] - g) * weight);
      out[i + 2] = Math.round(b + (mapped[2] - b) * weight);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.putImageData(new ImageData(out, width, height), 0, 0);
  return canvas.toDataURL('image/png');
}

export function getLayerUrlsSync(paletteId, eyeToneId) {
  const key = `${paletteId}|${eyeToneId}`;
  if (variantCache.has(key)) return variantCache.get(key);
  if (rawPixelsCache) {
    const palette = PALETTES[paletteId] || PALETTES.bengal;
    const eyeTone = EYE_TONES[eyeToneId] || EYE_TONES.ice;
    const entry = {
      baseUrl: recolorBuffer(rawPixelsCache.base, palette, eyeTone, false),
      overUrl: recolorBuffer(rawPixelsCache.over, palette, eyeTone, true)
    };
    variantCache.set(key, entry);
    return entry;
  }
  return { baseUrl: TIGER_ASSETS.base, overUrl: TIGER_ASSETS.over };
}

export async function ensureLayerUrls(paletteId, eyeToneId) {
  await preloadTigerAssets();
  return getLayerUrlsSync(paletteId, eyeToneId);
}

export function buildDefs() {
  return `
    <clipPath id="tm-head-clip">
      <path d="${HEAD_CLIP_PATH}"/>
    </clipPath>
  `;
}

export function buildUnderLayer(paletteId, eyeToneId) {
  const { baseUrl } = getLayerUrlsSync(paletteId, eyeToneId);
  const { x, y, width, height } = TIGER_IMAGE_BOX;
  return `
    <image id="tm-tiger-base" href="${baseUrl}" x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet"/>
  `;
}

export function buildOverLayer(paletteId, eyeToneId) {
  const { overUrl } = getLayerUrlsSync(paletteId, eyeToneId);
  const { x, y, width, height } = TIGER_IMAGE_BOX;
  return `
    <image id="tm-tiger-over" href="${overUrl}" x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet" pointer-events="none"/>
  `;
}
