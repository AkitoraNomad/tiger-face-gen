/* ============================================================
   Central reactive application state, DOM refs & undo history
   ============================================================ */

import {
  DEFAULT_EYE_PATCH_NODES,
  DEFAULT_FUR_MASK_NODES,
  EYE_TONES,
  INK_SWATCHES,
  MAX_HISTORY,
  MOTIFS,
  PALETTES,
  PRESETS
} from './config.js';
import { $, $$, clamp } from './utils.js';
import { cloneFurMask, cloneMark, copyNode } from './geometry.js';

export function createDefaultFurMask() {
  return {
    visible: true,
    mirrored: true,
    nodes: DEFAULT_FUR_MASK_NODES.map(copyNode)
  };
}

export function createDefaultEyePatch() {
  return {
    visible: true,
    shapes: [
      {
        id: 'ep1',
        mirrored: true,
        nodes: DEFAULT_EYE_PATCH_NODES.map(copyNode)
      }
    ]
  };
}

export function cloneEyePatch(eyePatch) {
  return {
    visible: eyePatch.visible !== false,
    shapes: eyePatch.shapes.map(s => ({
      id: s.id,
      mirrored: s.mirrored !== false,
      nodes: s.nodes.map(copyNode)
    }))
  };
}

export const state = {
  presetId: 'bengal',
  paletteId: 'bengal',
  motif: 'wang',
  eyeTone: PALETTES.bengal.eyeTone,
  ink: PALETTES.bengal.ink,
  seed: 'B-0324',
  constrained: true,
  mirrorMode: true,
  tool: 'select', // 'select' | 'brush' | 'pen' | 'shape'
  brushSize: 13,
  brushCap: 'taper-both', // 'taper-both' | 'taper-end' | 'round'
  shapeKind: 'diamond', // 'diamond' | 'oval' | 'crescent'
  drawZone: 'auto', // 'auto' | 'forehead' | 'brow' | 'cheek' | 'jaw' | 'muzzle'
  marks: [],
  furMask: createDefaultFurMask(),
  furMaskSelected: false,
  furMaskSelectedNode: 1,
  eyePatch: createDefaultEyePatch(),
  eyePatchSelectedId: null,
  eyePatchSelectedNode: 0,
  hiddenGroups: [],
  lockedGroups: [],
  selectedId: null,
  selectedNode: 0,
  showAxis: true,
  exportScope: 'full',
  exportIncludeFur: true,
  exportBackground: false,
  importMode: 'replace', // 'replace' | 'append'
  activeTab: 'mark',
  canvasBg: 'light',
  baseOpacity: 0.72,
  zoom: 1,
  panX: 0,
  panY: 0
};

export const history = { past: [], future: [] };

export const els = {};

export function bindDomElements() {
  Object.assign(els, {
    presetList: $('#presetList'),
    newBlankBtn: $('#newBlankBtn'),
    importSvgBtn: $('#importSvgBtn'),
    svgFileInput: $('#svgFileInput'),
    seedInput: $('#seedInput'),
    seedHint: $('#seedHint'),
    seedApplyBtn: $('#seedApplyBtn'),
    seedShuffleBtn: $('#seedShuffleBtn'),
    constraintToggle: $('#constraintToggle'),
    constraintChips: $('#constraintChips'),
    constraintNote: $('#constraintNote'),
    stagePresetName: $('#stagePresetName'),
    stageSpecimenSub: $('#stageSpecimenSub'),
    artboard: $('#artboard'),
    canvasViewport: $('#canvasViewport'),
    faceSvg: $('#faceSvg'),
    faceDesc: $('#faceDesc'),
    svgDefs: $('#svgDefs'),
    underLayer: $('#underLayer'),
    furClipWrap: $('#furClipWrap'),
    furLayer: $('#furLayer'),
    eyePatchLayer: $('#eyePatchLayer'),
    overLayer: $('#overLayer'),
    markLayer: $('#markLayer'),
    markClipWrap: $('#markClipWrap'),
    draftLayer: $('#draftLayer'),
    interactionLayer: $('#interactionLayer'),
    markPanelContent: $('#markPanelContent'),
    lookPanelContent: $('#lookPanelContent'),
    exportPanelContent: $('#exportPanelContent'),
    tabButtons: $$('.tab'),
    tabPanels: $$('.tab-panel'),
    toolButtons: $$('.dock-tool[data-tool]'),
    toolOptionsBar: $('#toolOptionsBar'),
    mirrorToggleBtn: $('#mirrorToggleBtn'),
    mirrorStateText: $('#mirrorStateText'),
    axisToggleBtn: $('#axisToggleBtn'),
    symGuide: $('#symGuide'),
    undoBtn: $('#undoBtn'),
    redoBtn: $('#redoBtn'),
    zoomOutBtn: $('#zoomOutBtn'),
    zoomResetBtn: $('#zoomResetBtn'),
    zoomInBtn: $('#zoomInBtn'),
    resetViewBtn: $('#resetViewBtn'),
    bgButtons: $$('[data-canvas-bg]'),
    randomizeBtn: $('#randomizeBtn'),
    copySvgBtn: $('#copySvgBtn'),
    exportSvgBtn: $('#exportSvgBtn'),
    copySeedBtn: $('#copySeedBtn'),
    metricMarks: $('#metricMarks'),
    seedChipText: $('#seedChipText'),
    toast: $('#toast'),
    toastText: $('#toastText')
  });
}

export function getPreset() {
  return PRESETS.find(p => p.id === state.presetId) || PRESETS[0];
}

export function getPalette() {
  return PALETTES[state.paletteId] || PALETTES.bengal;
}

export function getEyeTone() {
  return EYE_TONES[state.eyeTone] || EYE_TONES.ice;
}

export function getSelectedEyePatch() {
  if (!state.eyePatchSelectedId || !state.eyePatch) return null;
  return state.eyePatch.shapes.find(s => s.id === state.eyePatchSelectedId) || null;
}

export function getSelectedEyePatchNode(shape = getSelectedEyePatch()) {
  if (!shape || !shape.nodes.length) return null;
  state.eyePatchSelectedNode = clamp(state.eyePatchSelectedNode, 0, shape.nodes.length - 1);
  return shape.nodes[state.eyePatchSelectedNode];
}

export function getSelectedMark() {
  return state.marks.find(m => m.id === state.selectedId) || null;
}

export function getSelectedNode(mark = getSelectedMark()) {
  if (!mark) return null;
  state.selectedNode = clamp(state.selectedNode, 0, mark.nodes.length - 1);
  return mark.nodes[state.selectedNode];
}

export function nextMarkId(marks = state.marks) {
  let max = 0;
  for (const m of marks) {
    const num = parseInt(String(m.id).replace(/[^0-9]/g, ''), 10);
    if (!Number.isNaN(num)) max = Math.max(max, num);
  }
  return `m${max + 1}`;
}

export function marksInGroup(id, marks = state.marks) {
  return marks.filter(m => m.groupId === id);
}

export function visibleMarks() {
  return state.marks.filter(m => !state.hiddenGroups.includes(m.groupId));
}

export function groupCount(id) {
  return marksInGroup(id).length;
}

export function groupStrokeCount(id) {
  return marksInGroup(id).reduce((sum, m) => sum + (m.mirrored === false ? 1 : 2), 0);
}

export function getAllMotifLabel() {
  return (MOTIFS.find(m => m.id === state.motif) || MOTIFS[0]).name;
}

export function markCountSummary() {
  const visible = visibleMarks();
  const zones = new Set(visible.map(m => m.groupId));
  const strokes = visible.reduce((sum, m) => sum + (m.mirrored === false ? 1 : 2), 0);
  return {
    shapes: visible.length,
    strokes,
    zones: zones.size,
    totalShapes: state.marks.length
  };
}

export function inkChoices() {
  const p = getPalette();
  const arr = [{ name: '原墨', value: p.ink }, ...INK_SWATCHES];
  return arr.filter(
    (item, i, all) => all.findIndex(x => x.value.toLowerCase() === item.value.toLowerCase()) === i
  );
}

export function currentInkName() {
  const match = inkChoices().find(v => v.value.toLowerCase() === String(state.ink).toLowerCase());
  return match ? match.name : '自定义';
}

export function designSnapshot() {
  return {
    presetId: state.presetId,
    paletteId: state.paletteId,
    motif: state.motif,
    eyeTone: state.eyeTone,
    ink: state.ink,
    seed: state.seed,
    mirrorMode: state.mirrorMode,
    marks: state.marks.map(cloneMark),
    furMask: cloneFurMask(state.furMask),
    furMaskSelected: state.furMaskSelected,
    furMaskSelectedNode: state.furMaskSelectedNode,
    eyePatch: cloneEyePatch(state.eyePatch),
    eyePatchSelectedId: state.eyePatchSelectedId,
    eyePatchSelectedNode: state.eyePatchSelectedNode,
    hiddenGroups: [...state.hiddenGroups],
    lockedGroups: [...state.lockedGroups],
    selectedId: state.selectedId,
    selectedNode: state.selectedNode
  };
}

export function restoreSnapshot(snap) {
  state.presetId = snap.presetId;
  state.paletteId = snap.paletteId;
  state.motif = snap.motif;
  state.eyeTone = snap.eyeTone;
  state.ink = snap.ink;
  state.seed = snap.seed;
  if (typeof snap.mirrorMode === 'boolean') state.mirrorMode = snap.mirrorMode;
  state.marks = snap.marks.map(cloneMark);
  if (snap.furMask) state.furMask = cloneFurMask(snap.furMask);
  state.furMaskSelected = Boolean(snap.furMaskSelected);
  state.furMaskSelectedNode = snap.furMaskSelectedNode ?? 1;
  if (snap.eyePatch) state.eyePatch = cloneEyePatch(snap.eyePatch);
  state.eyePatchSelectedId = snap.eyePatchSelectedId || null;
  state.eyePatchSelectedNode = snap.eyePatchSelectedNode ?? 0;
  if (!state.eyePatch.shapes.some(s => s.id === state.eyePatchSelectedId)) {
    state.eyePatchSelectedId = null;
  }
  state.hiddenGroups = [...snap.hiddenGroups];
  state.lockedGroups = [...snap.lockedGroups];
  state.selectedId = snap.selectedId;
  state.selectedNode = snap.selectedNode;
  if (!state.marks.some(m => m.id === state.selectedId)) state.selectedId = null;
}

export function pushHistory(snapshot = designSnapshot()) {
  history.past.push(snapshot);
  if (history.past.length > MAX_HISTORY) history.past.shift();
  history.future.length = 0;
}
