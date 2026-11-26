/* ============================================================
   Configuration, palettes, motifs, presets & tiger base geometry
   ============================================================ */

export const SVG_NS = 'http://www.w3.org/2000/svg';
export const CX = 320;
export const MAX_HISTORY = 60;

export const TIGER_IMAGE_BOX = {
  x: -12.8,
  y: 67.8,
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
  'M375.2,102.2 379.1,102.2 360.9,134.8 355.8,151.7 359.6,152.9 375.2,142.6 368.8,150.3 370.1,154.2 373.9,154.2 397.4,141.2 410.4,129.6 409.1,149.1 403.9,165.9 397.4,176.3 398.6,181.6 414.2,176.3 423.4,169.8 419.4,180.2 419.4,184.2 423.4,185.4 435.1,176.3 464.9,162.1 485.8,146.4 497.4,141.2 509.2,145.2 520.9,158.2 527.4,172.4 530.0,188.1 528.7,224.4 519.6,247.9 510.4,259.6 511.8,263.4 515.7,262.1 505.3,272.6 492.2,279.1 490.9,284.2 517.0,305.1 532.6,310.2 539.1,310.2 522.2,321.9 522.2,325.9 524.8,328.5 550.8,345.4 570.3,348.0 558.6,366.2 546.9,372.7 545.6,377.9 566.4,393.5 558.6,390.9 557.3,397.4 567.7,409.1 579.4,415.6 567.7,428.6 546.9,440.2 546.9,444.2 556.0,454.6 546.9,449.4 543.0,450.7 550.8,476.7 550.8,500.1 562.5,537.8 554.7,554.6 530.0,587.1 497.4,613.1 458.4,633.9 393.4,656.0 357.1,672.9 336.2,687.2 320.6,702.9 302.4,684.6 272.6,666.4 247.9,656.0 189.3,636.5 150.3,617.0 123.0,597.5 102.2,576.8 89.2,558.5 78.9,537.8 90.6,500.1 90.6,475.4 98.4,452.0 91.9,450.7 84.1,455.9 94.5,444.2 94.5,440.2 73.7,428.6 62.0,415.6 72.4,410.4 86.7,394.8 85.4,390.9 73.7,394.8 97.1,377.9 94.5,372.7 88.0,370.1 77.6,359.7 72.4,348.0 81.5,348.0 93.2,344.1 114.0,331.1 120.5,324.6 120.5,321.9 111.4,318.1 102.2,310.2 114.0,308.9 127.0,303.8 151.7,284.2 149.0,279.1 136.0,272.6 127.0,263.4 129.5,263.4 130.8,259.6 120.5,245.2 112.7,223.1 111.4,188.1 116.5,165.9 123.0,154.2 132.2,145.2 139.9,141.2 149.0,142.6 176.3,162.1 206.2,176.3 221.8,189.3 224.4,189.3 225.8,168.6 230.9,151.7 238.8,173.8 243.9,175.1 247.9,160.8 260.9,138.7 273.9,125.7 294.6,111.3 298.6,110.0 292.1,120.4 282.9,147.8 282.9,150.3 286.9,151.7 303.8,134.8 320.6,123.0 347.9,110.0Z';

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
    tagline: '眉心菱纹 · 长颊弧刃',
    ranges: { brow: [2, 2], cheek: [3, 4], jaw: [1, 2], muzzle: [0, 1] },
    style: { width: 1.0, length: 1.0, curve: 1.0, noise: 0.85 },
    note: '长颊主纹 · 眼尾弧钩'
  },
  {
    id: 'snow', name: '霜白', en: 'SNOW', plate: 'NO. 02',
    seed: 'SN-0712', paletteId: 'snow', motif: 'crescent',
    tagline: '月弧细纹 · 霜色长绒',
    ranges: { brow: [1, 2], cheek: [2, 3], jaw: [1, 1], muzzle: [0, 1] },
    style: { width: 0.78, length: 1.04, curve: 0.8, noise: 0.62 },
    note: '细笔 · 清雅 · 霜色系'
  },
  {
    id: 'ink', name: '玄墨', en: 'INK', plate: 'NO. 03',
    seed: 'IN-1846', paletteId: 'ink', motif: 'flame',
    tagline: '焰冠密纹 · 墨烟重影',
    ranges: { brow: [2, 3], cheek: [4, 5], jaw: [2, 3], muzzle: [1, 2] },
    style: { width: 1.14, length: 1.0, curve: 1.15, noise: 1.1 },
    note: '密布 · 浓墨 · 炭灰系'
  },
  {
    id: 'gold', name: '金砂', en: 'GOLD', plate: 'NO. 04',
    seed: 'AU-2209', paletteId: 'gold', motif: 'peak',
    tagline: '山脊纹 · 金砂日轮',
    ranges: { brow: [2, 2], cheek: [3, 4], jaw: [1, 2], muzzle: [0, 2] },
    style: { width: 0.98, length: 1.02, curve: 0.92, noise: 0.82 },
    note: '金砂 · 锐角 · 暖重纹'
  },
  {
    id: 'ember', name: '赤烟', en: 'EMBER', plate: 'NO. 05',
    seed: 'EM-0927', paletteId: 'ember', motif: 'wang',
    tagline: '赤烟眉纹 · 劲削颊纹',
    ranges: { brow: [2, 3], cheek: [3, 4], jaw: [1, 2], muzzle: [0, 1] },
    style: { width: 0.92, length: 1.05, curve: 1.08, noise: 0.96 },
    note: '劲削 · 长弧 · 赤铜系'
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
