/* ============================================================
   Configuration, palettes, motifs, presets & tiger base geometry
   ============================================================ */

export const SVG_NS = 'http://www.w3.org/2000/svg';
export const CX = 320;
export const MAX_HISTORY = 60;

export const TIGER_IMAGE_BOX = {
  x: -12.8,
  y: 66,
  width: 665.6,
  height: 665.6
};

export const TIGER_ASSETS = {
  base: 'assets/tiger-base.png',
  over: 'assets/tiger-over.png'
};

// Exact traced silhouette of tiger-base.png in 640×800 SVG space,
// inset slightly inside the outer black lineart so markings clip cleanly.
export const HEAD_CLIP_PATH =
  'M383.1,97.8 379.1,109.6 368.8,126.5 372.6,127.8 384.4,122.6 376.6,130.4 377.9,134.2 386.9,131.7 431.1,131.7 438.9,129.1 429.9,138.2 420.8,143.4 418.1,148.6 440.2,153.8 454.6,153.8 446.8,164.2 448.1,168.1 463.6,161.6 488.4,143.4 497.4,139.4 507.8,142.1 520.9,155.1 528.7,174.6 531.3,203.2 539.1,208.3 541.7,216.2 536.5,222.7 527.4,226.6 527.4,230.5 533.9,239.6 531.3,247.3 527.4,250.0 517.0,250.0 511.8,256.5 511.8,260.4 514.4,261.6 498.8,274.6 498.8,278.6 517.0,296.8 514.4,298.1 515.7,302.0 528.7,307.1 539.1,308.5 536.5,312.4 522.2,320.1 523.5,325.4 548.2,342.2 570.3,346.2 561.2,361.8 546.9,370.9 544.3,376.1 566.4,391.7 557.3,389.1 556.0,392.9 571.6,409.9 579.4,415.1 566.4,428.1 546.9,438.4 546.9,441.1 557.3,452.8 549.5,448.9 543.0,450.2 550.8,470.9 550.8,496.9 559.9,521.7 562.5,537.2 553.4,555.5 536.5,578.9 515.7,598.4 477.9,623.1 449.4,636.1 372.6,663.4 345.4,679.0 320.6,699.8 301.1,681.6 264.8,660.8 197.2,637.4 158.2,619.1 127.0,598.4 108.8,581.5 91.9,559.4 80.2,536.0 91.9,496.9 91.9,470.9 99.7,450.2 93.2,448.9 85.4,452.8 95.8,442.4 95.8,438.4 76.2,428.1 63.2,413.8 69.8,411.2 85.4,395.6 85.4,389.1 76.2,391.7 97.1,376.1 95.8,370.9 90.6,369.6 80.2,360.4 72.4,346.2 94.5,342.2 117.9,326.7 120.5,320.1 106.2,312.4 103.6,308.5 119.2,305.9 133.4,298.1 137.3,294.1 143.8,278.6 143.8,274.6 138.7,270.8 125.7,270.8 112.7,266.9 123.0,264.2 130.8,259.1 116.5,233.1 111.4,207.1 114.0,174.6 121.8,155.1 130.8,144.7 141.2,139.4 149.0,140.8 178.9,161.6 204.9,173.2 211.4,178.4 215.3,178.4 215.3,151.2 220.5,135.6 225.8,153.8 233.5,164.2 237.4,164.2 240.1,144.7 246.6,131.7 264.8,112.2 282.9,100.5 275.1,121.2 275.1,139.4 279.1,140.8 293.4,123.8 305.1,116.1 297.2,127.8 297.2,131.7 301.1,132.9 307.6,126.5 319.4,120.0 360.9,109.6Z';

export const PALETTES = {
  bengal: {
    id: 'bengal', name: '孟加拉', en: 'BENGAL',
    furLight: '#f1b979', fur: '#dc8232', furMid: '#c97a3c', furDark: '#a25a31', furDeep: '#743d27',
    hair: '#965423',
    creamLight: '#fcf4e5', cream: '#f4e5cb', creamShade: '#ddc39f', creamEdge: '#c9aa82',
    ink: '#2d1c12', eyeTone: 'ice',
    innerEar: '#b27661', innerEarDark: '#7f4b3e',
    noseLight: '#df8984', nose: '#cf746f', noseDark: '#7a3f3c',
    mouth: '#2a1a14', blush: '#b76849'
  },
  snow: {
    id: 'snow', name: '霜白', en: 'SNOW',
    furLight: '#f4efe7', fur: '#d7cfc2', furMid: '#c5baa8', furDark: '#9f9280', furDeep: '#796d5e',
    hair: '#787169',
    creamLight: '#fffdf7', cream: '#f8f1e5', creamShade: '#e4d8c5', creamEdge: '#cfc2ae',
    ink: '#343333', eyeTone: 'ice',
    innerEar: '#cdb8af', innerEarDark: '#9b8279',
    noseLight: '#d8ada6', nose: '#ba8c85', noseDark: '#6f504a',
    mouth: '#5b4c45', blush: '#c8a59d'
  },
  ink: {
    id: 'ink', name: '玄墨', en: 'INK',
    furLight: '#b5aea1', fur: '#878075', furMid: '#736c61', furDark: '#554f46', furDeep: '#39352f',
    hair: '#4c4640',
    creamLight: '#f2ecdf', cream: '#ded5c5', creamShade: '#bdb19c', creamEdge: '#a99c86',
    ink: '#161413', eyeTone: 'amber',
    innerEar: '#765f55', innerEarDark: '#50403a',
    noseLight: '#a98a82', nose: '#84655d', noseDark: '#3e2e29',
    mouth: '#2f2521', blush: '#6e584c'
  },
  gold: {
    id: 'gold', name: '金砂', en: 'GOLD',
    furLight: '#f8dc9f', fur: '#e8b354', furMid: '#d59d49', furDark: '#aa7834', furDeep: '#7f5624',
    hair: '#9b6c29',
    creamLight: '#fff6e4', cream: '#f7e6c7', creamShade: '#dfc49c', creamEdge: '#c9ab7e',
    ink: '#362619', eyeTone: 'moss',
    innerEar: '#c48e6c', innerEarDark: '#936048',
    noseLight: '#d8917d', nose: '#be7563', noseDark: '#4f3024',
    mouth: '#5b3827', blush: '#d08a57'
  },
  ember: {
    id: 'ember', name: '赤烟', en: 'EMBER',
    furLight: '#df9478', fur: '#bf563b', furMid: '#9e4c36', furDark: '#783629', furDeep: '#54261d',
    hair: '#783424',
    creamLight: '#fbebd6', cream: '#f1dabc', creamShade: '#d7b791', creamEdge: '#c19d76',
    ink: '#281814', eyeTone: 'copper',
    innerEar: '#aa6652', innerEarDark: '#7d4638',
    noseLight: '#cf8074', nose: '#ad5e53', noseDark: '#48251f',
    mouth: '#4c261f', blush: '#bb644c'
  },
  slate: {
    id: 'slate', name: '青岩', en: 'SLATE',
    furLight: '#abb7b5', fur: '#7d8e8f', furMid: '#667775', furDark: '#475956', furDeep: '#2f3e3c',
    hair: '#48585b',
    creamLight: '#efe9dd', cream: '#ddd5c6', creamShade: '#bdb2a1', creamEdge: '#a49785',
    ink: '#1c2728', eyeTone: 'moss',
    innerEar: '#7b7770', innerEarDark: '#55564f',
    noseLight: '#b29790', nose: '#8e746e', noseDark: '#3d3732',
    mouth: '#3a322d', blush: '#8b7d6d'
  }
};

export const EYE_TONES = {
  ice:    { id: 'ice',    name: '冰蓝', light: '#8cd3ff', mid: '#3a8ed6', dark: '#1f5a96', rim: '#163554' },
  amber:  { id: 'amber',  name: '琥珀', light: '#f8dd8b', mid: '#d89b2e', dark: '#855716', rim: '#3b2b11' },
  moss:   { id: 'moss',   name: '苔绿', light: '#d8eb9c', mid: '#7ea147', dark: '#466124', rim: '#243114' },
  copper: { id: 'copper', name: '赤铜', light: '#ffd194', mid: '#dc7c32', dark: '#8e441e', rim: '#442615' }
};

export const INK_SWATCHES = [
  { name: '深褐', value: '#2d1c12' },
  { name: '乌墨', value: '#1e1915' },
  { name: '赤褐', value: '#56291a' },
  { name: '朱砂', value: '#983f2c' },
  { name: '玄青', value: '#26353c' },
  { name: '霜白', value: '#e4d8c3' }
];

export const MOTIFS = [
  { id: 'wang',     name: '王脊', en: 'WANG', glyph: '<path d="M14.5 3h-3M8 8h-3M11 13H6"/>' },
  { id: 'flame',    name: '焰冠', en: 'FLAME', glyph: '<path d="M14.5 13c-.5-3.2 1.5-5.2 1.2-8.6-1 1.4-2.2 2-3.6 2.7.1-1.7-.4-3.2-1.4-4.5-.6 2.4-2.2 4.2-3.6 5.5"/>' },
  { id: 'crescent', name: '月弧', en: 'MOON', glyph: '<path d="M3 11c3.5-4 8.5-5.8 13-5.5M5.5 14c3-2.6 6.6-3.6 10.5-3"/>' },
  { id: 'peak',     name: '山脊', en: 'PEAK', glyph: '<path d="m2.5 13 5-9 3.8 6.2L14.5 3l2 10"/>' },
  { id: 'none',     name: '素额', en: 'NONE', glyph: '<path d="M4 7.5h11" opacity=".35"/><path d="m8 12 4-4" opacity=".25"/>' }
];

export const PRESETS = [
  {
    id: 'bengal', name: '孟加拉', en: 'BENGAL', plate: 'NO. 01',
    seed: 'B-0324', paletteId: 'bengal', motif: 'wang',
    tagline: '王脊额纹 · 浓墨重纹',
    ranges: { brow: [2, 3], cheek: [4, 6], jaw: [1, 3], muzzle: [1, 2] },
    style: { width: 1.06, length: 1.02, curve: 1.0, noise: 1.0 },
    note: '宽面 · 重墨 · 颧颊纹'
  },
  {
    id: 'snow', name: '霜白', en: 'SNOW', plate: 'NO. 02',
    seed: 'SN-0712', paletteId: 'snow', motif: 'crescent',
    tagline: '月弧细纹 · 霜色长绒',
    ranges: { brow: [1, 2], cheek: [3, 4], jaw: [1, 2], muzzle: [1, 2] },
    style: { width: 0.72, length: 1.12, curve: 0.72, noise: 0.62 },
    note: '细笔 · 高挑 · 霜色系'
  },
  {
    id: 'ink', name: '玄墨', en: 'INK', plate: 'NO. 03',
    seed: 'IN-1846', paletteId: 'ink', motif: 'flame',
    tagline: '焰冠密纹 · 墨烟重影',
    ranges: { brow: [2, 3], cheek: [5, 7], jaw: [2, 3], muzzle: [1, 3] },
    style: { width: 1.2, length: 0.96, curve: 1.22, noise: 1.32 },
    note: '密布 · 宽笔 · 炭灰系'
  },
  {
    id: 'gold', name: '金砂', en: 'GOLD', plate: 'NO. 04',
    seed: 'AU-2209', paletteId: 'gold', motif: 'peak',
    tagline: '山脊纹 · 金砂日轮',
    ranges: { brow: [2, 3], cheek: [4, 6], jaw: [2, 3], muzzle: [1, 3] },
    style: { width: 1.02, length: 1.05, curve: 0.88, noise: 0.86 },
    note: '金砂 · 中密 · 暖重纹'
  },
  {
    id: 'ember', name: '赤烟', en: 'EMBER', plate: 'NO. 05',
    seed: 'EM-0927', paletteId: 'ember', motif: 'wang',
    tagline: '赤烟王脊 · 窄面长纹',
    ranges: { brow: [2, 3], cheek: [3, 5], jaw: [1, 3], muzzle: [1, 2] },
    style: { width: 0.92, length: 1.08, curve: 1.14, noise: 1.08 },
    note: '长纹 · 窄面 · 赤铜系'
  }
];

export const GROUPS = [
  { id: 'forehead', name: '额纹', en: 'FOREHEAD', code: 'FR', index: '01' },
  { id: 'brow',     name: '眉纹', en: 'BROW',     code: 'BR', index: '02' },
  { id: 'cheek',    name: '颊纹', en: 'CHEEK',    code: 'CH', index: '03' },
  { id: 'jaw',      name: '腮纹', en: 'JAWLINE',  code: 'JW', index: '04' },
  { id: 'muzzle',   name: '须点', en: 'WHISKER',  code: 'MU', index: '05' }
];

export const GROUP_MAP = Object.fromEntries(GROUPS.map(g => [g.id, g]));
export const FREE_RANGES = { brow: [1, 3], cheek: [2, 8], jaw: [1, 4], muzzle: [0, 4] };
