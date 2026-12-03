/* ============================================================
   Application entry point, event wiring & global API hook
   ============================================================ */

import { GROUP_MAP, MOTIFS, PALETTES, PRESETS } from './config.js';
import { escapeHTML, makeRandomSeed, normalizeSeed, setClipboard } from './utils.js';
import {
  bindDomElements,
  designSnapshot,
  els,
  getSelectedMark,
  getSelectedNode,
  history,
  marksInGroup,
  state
} from './state.js';
import { buildGeneratedMarks } from './generator.js';
import { createDefaultMarks } from './default-marks.js';
import { preloadTigerAssets } from './tiger-base.js';
import {
  renderConstraintChips,
  renderExportPanel,
  renderEyePatch,
  renderFurMask,
  renderMarkPanel,
  renderMarks,
  renderPresetList,
  renderSelectionOverlay,
  renderStaticFace,
  renderToolOptions,
  renderUI,
  showTab,
  showToast,
  syncSeedUI,
  updateAxisUI,
  updateBaseOpacityUI,
  updateCanvasBgUI,
  updateHistoryUI
} from './renderer.js';
import {
  addMarkToGroup,
  applyMotif,
  applyPreset,
  applySeedFromInput,
  clearAllMarks,
  deleteSelectedEyePatchNode,
  deleteSelectedFurNode,
  deleteSelectedMark,
  deleteSelectedNode,
  duplicateSelectedMark,
  importSvgText,
  insertEyePatchNodeAfterSelected,
  insertFurNodeAfterSelected,
  insertNodeAfterSelected,
  pushHistory,
  randomizeMarks,
  redo,
  regenerateMarksWithSeed,
  resetEyePatch,
  resetFurMask,
  resetLookToPreset,
  selectEyePatch,
  selectEyePatchNode,
  selectFurMask,
  selectFurNode,
  selectMarkById,
  selectNode,
  setEyePatchNodeType,
  setEyeTone,
  setFurNodeType,
  setInk,
  setNodeType,
  setPalette,
  setSelectedMarkGroup,
  setTool,
  toggleEyePatchHidden,
  toggleEyePatchMirror,
  toggleEyePatchNodeSmooth,
  toggleFurMaskHidden,
  toggleFurMaskMirror,
  toggleFurNodeSmooth,
  toggleGroupHidden,
  toggleGroupLock,
  toggleMirrorMode,
  toggleNodeSmooth,
  toggleSelectedMarkMirror,
  undo
} from './actions.js';
import {
  cancelActiveDraft,
  finishPenPath,
  hasPenDraft,
  nudgeSelectedNode,
  onCanvasDoubleClick,
  onCanvasGestureChange,
  onCanvasGestureEnd,
  onCanvasGestureStart,
  onCanvasPointerDown,
  onCanvasWheel,
  popPenAnchor,
  resetViewport,
  setPanMode,
  stepZoom
} from './editor.js';
import { buildExportSVG, copySVG, downloadSVG, exportFileName } from './exporter.js';
import { readSvgFile } from './importer.js';

let inkPickerSnapshot = null;

function handleMarkPanelClick(evt) {
  const actionEl = evt.target.closest('[data-action]');
  if (!actionEl || actionEl.disabled || actionEl.tagName === 'SELECT') return;
  const action = actionEl.dataset.action;

  if (action === 'select-group') {
    const groupId = actionEl.dataset.group;
    const available = marksInGroup(groupId);
    if (state.hiddenGroups.includes(groupId)) {
      state.hiddenGroups = state.hiddenGroups.filter(g => g !== groupId);
      renderMarks({ animate: false });
    }
    if (!available.length) {
      showToast(`<b>「${GROUP_MAP[groupId].name}」暂无笔触</b> <span class="mono">点击右侧 ＋ 或使用画笔绘制</span>`);
      renderUI();
      return;
    }
    showTab('mark');
    selectMarkById(available[0].id, { tab: true });
    return;
  }
  if (action === 'select-node') { selectNode(Number(actionEl.dataset.node)); return; }
  if (action === 'duplicate-mark') { duplicateSelectedMark(); return; }
  if (action === 'delete-mark') { deleteSelectedMark(); return; }
  if (action === 'toggle-mark-mirror') { toggleSelectedMarkMirror(); return; }
  if (action === 'set-node-type') { setNodeType(actionEl.dataset.nodeType); return; }
  if (action === 'toggle-smooth') { toggleNodeSmooth(); return; }
  if (action === 'insert-node') { insertNodeAfterSelected(); return; }
  if (action === 'delete-node') { deleteSelectedNode(); return; }
  if (action === 'add-mark') {
    const groupId = actionEl.dataset.group;
    if (groupId) addMarkToGroup(groupId);
    return;
  }
  if (action === 'toggle-hidden') {
    toggleGroupHidden(actionEl.dataset.group);
    return;
  }
  if (action === 'toggle-lock') {
    toggleGroupLock(actionEl.dataset.group);
    return;
  }
  if (action === 'select-fur-mask') { selectFurMask({ tab: true }); return; }
  if (action === 'toggle-fur-hidden') { toggleFurMaskHidden(); return; }
  if (action === 'reset-fur-mask') { resetFurMask(); return; }
  if (action === 'toggle-fur-mirror') { toggleFurMaskMirror(); return; }
  if (action === 'select-fur-node') { selectFurNode(Number(actionEl.dataset.node)); return; }
  if (action === 'set-fur-node-type') { setFurNodeType(actionEl.dataset.nodeType); return; }
  if (action === 'toggle-fur-smooth') { toggleFurNodeSmooth(); return; }
  if (action === 'insert-fur-node') { insertFurNodeAfterSelected(); return; }
  if (action === 'delete-fur-node') { deleteSelectedFurNode(); return; }
  if (action === 'select-eye-patch') { selectEyePatch({ tab: true }); return; }
  if (action === 'toggle-eye-patch-hidden') { toggleEyePatchHidden(); return; }
  if (action === 'reset-eye-patch') { resetEyePatch(); return; }
  if (action === 'toggle-eye-patch-mirror') { toggleEyePatchMirror(); return; }
  if (action === 'select-eye-patch-node') { selectEyePatchNode(Number(actionEl.dataset.node)); return; }
  if (action === 'set-eye-patch-node-type') { setEyePatchNodeType(actionEl.dataset.nodeType); return; }
  if (action === 'toggle-eye-patch-smooth') { toggleEyePatchNodeSmooth(); return; }
  if (action === 'insert-eye-patch-node') { insertEyePatchNodeAfterSelected(); return; }
  if (action === 'delete-eye-patch-node') { deleteSelectedEyePatchNode(); }
}

function handleMarkPanelChange(evt) {
  const select = evt.target.closest('select[data-action="change-mark-group"]');
  if (select) setSelectedMarkGroup(select.value);
}

function handleLookPanelClick(evt) {
  const paletteEl = evt.target.closest('[data-palette]');
  if (paletteEl) { setPalette(paletteEl.dataset.palette); return; }

  const inkEl = evt.target.closest('[data-ink]');
  if (inkEl) { setInk(inkEl.dataset.ink); return; }

  const eyeEl = evt.target.closest('[data-eye]');
  if (eyeEl) { setEyeTone(eyeEl.dataset.eye); return; }

  const motifEl = evt.target.closest('[data-motif]');
  if (motifEl) {
    const motif = motifEl.dataset.motif;
    if (MOTIFS.some(m => m.id === motif) && motif !== state.motif) applyMotif(motif);
    return;
  }

  const resetEl = evt.target.closest('[data-action="reset-look"]');
  if (resetEl) resetLookToPreset();
}

function handleLookPanelInput(evt) {
  if (evt.target.id === 'baseOpacitySlider') {
    state.baseOpacity = Number(evt.target.value) / 100;
    updateBaseOpacityUI();
    return;
  }
  if (evt.target.id === 'customInkPicker') {
    if (!inkPickerSnapshot) inkPickerSnapshot = designSnapshot();
    state.ink = evt.target.value;
    renderMarks({ animate: false });
    renderSelectionOverlay();
  }
}

function handleLookPanelChange(evt) {
  if (evt.target.id === 'customInkPicker') {
    const snap = inkPickerSnapshot;
    inkPickerSnapshot = null;
    if (snap) pushHistory(snap);
    state.ink = evt.target.value;
    renderMarks({ animate: false });
    renderSelectionOverlay();
    renderUI();
    showToast(`<b>墨色已更新</b> <span class="mono">${state.ink.toUpperCase()}</span>`);
  }
}

function handleToolOptionsClick(evt) {
  const capBtn = evt.target.closest('[data-brush-cap]');
  if (capBtn) {
    state.brushCap = capBtn.dataset.brushCap;
    renderToolOptions();
    return;
  }
  const shapeBtn = evt.target.closest('[data-shape-kind]');
  if (shapeBtn) {
    state.shapeKind = shapeBtn.dataset.shapeKind;
    renderToolOptions();
    return;
  }
  const penBtn = evt.target.closest('[data-pen-action]');
  if (penBtn) {
    if (penBtn.dataset.penAction === 'finish') finishPenPath();
    if (penBtn.dataset.penAction === 'cancel') cancelActiveDraft();
  }
}

function handleToolOptionsInput(evt) {
  if (evt.target.dataset.toolOpt === 'brushSize') {
    state.brushSize = Number(evt.target.value);
    const val = document.querySelector('#brushSizeVal');
    if (val) val.textContent = `${state.brushSize}px`;
  }
}

function handleToolOptionsChange(evt) {
  if (evt.target.dataset.toolOpt === 'zone') {
    state.drawZone = evt.target.value;
  }
}

async function handleSvgFile(file) {
  if (!file) return;
  if (!/\.svg$/i.test(file.name) && file.type !== 'image/svg+xml') {
    showToast('<b>请选择 .svg 格式文件</b>');
    return;
  }
  try {
    cancelActiveDraft();
    const text = await readSvgFile(file);
    importSvgText(text, { mode: state.importMode, fileName: file.name });
  } catch (err) {
    console.error(err);
    showToast('<b>读取 SVG 文件失败</b>');
  }
}

function handleExportPanelChange(evt) {
  const target = evt.target;
  if (target.name === 'exportScope') {
    state.exportScope = target.value;
    renderExportPanel();
  } else if (target.name === 'importMode') {
    state.importMode = target.value;
    renderExportPanel();
  } else if (target.id === 'exportFurToggle') {
    state.exportIncludeFur = target.checked;
    renderExportPanel();
  } else if (target.id === 'exportBgToggle') {
    state.exportBackground = target.checked;
    renderExportPanel();
  }
}

function handleExportPanelClick(evt) {
  const importTrigger = evt.target.closest('[data-import-trigger]');
  if (importTrigger) {
    els.svgFileInput.click();
    return;
  }
  const btn = evt.target.closest('[data-export]');
  if (!btn) return;
  if (btn.dataset.export === 'copy') copySVG();
  if (btn.dataset.export === 'download') downloadSVG();
}

function isTypingTarget(target) {
  if (!target) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function onGlobalKeyDown(evt) {
  if (isTypingTarget(evt.target)) return;
  if (evt.key === 'Control') {
    setPanMode(true);
    return;
  }
  const mod = evt.metaKey || evt.ctrlKey;
  const key = evt.key.toLowerCase();

  if (mod && key === 'z') {
    evt.preventDefault();
    cancelActiveDraft();
    if (evt.shiftKey) redo();
    else undo();
    return;
  }
  if (mod && key === 'y') {
    evt.preventDefault();
    cancelActiveDraft();
    redo();
    return;
  }
  if (!mod && key === 'v') { evt.preventDefault(); cancelActiveDraft(); setTool('select'); return; }
  if (!mod && key === 'b') { evt.preventDefault(); cancelActiveDraft(); setTool('brush'); return; }
  if (!mod && key === 'p') { evt.preventDefault(); cancelActiveDraft(); setTool('pen'); return; }
  if (!mod && key === 'u') { evt.preventDefault(); cancelActiveDraft(); setTool('shape'); return; }
  if (!mod && key === 'm') { evt.preventDefault(); toggleMirrorMode(); return; }
  if (!mod && key === 'r') {
    evt.preventDefault();
    cancelActiveDraft();
    randomizeMarks();
    return;
  }
  if (!mod && evt.key === '0') {
    evt.preventDefault();
    resetViewport();
    return;
  }
  if (!mod && (evt.key === '+' || evt.key === '=')) {
    evt.preventDefault();
    stepZoom(0.2);
    return;
  }
  if (!mod && evt.key === '-') {
    evt.preventDefault();
    stepZoom(-0.2);
    return;
  }
  if (evt.key === 'Enter' && state.tool === 'pen' && hasPenDraft()) {
    evt.preventDefault();
    finishPenPath();
    return;
  }
  if (evt.key === 'Escape') {
    if (hasPenDraft()) {
      cancelActiveDraft();
      return;
    }
    if (state.tool !== 'select') {
      setTool('select');
      return;
    }
    if (state.selectedId || state.furMaskSelected || state.eyePatchSelectedId) {
      state.selectedId = null;
      state.selectedNode = 0;
      state.furMaskSelected = false;
      state.eyePatchSelectedId = null;
      renderSelectionOverlay();
      renderMarkPanel();
    }
    return;
  }
  if (evt.key === 'Delete' || evt.key === 'Backspace') {
    if (state.tool === 'pen' && hasPenDraft()) {
      evt.preventDefault();
      popPenAnchor();
      return;
    }
    if (state.furMaskSelected && state.tool === 'select') {
      evt.preventDefault();
      deleteSelectedFurNode();
      return;
    }
    if (state.eyePatchSelectedId && state.tool === 'select') {
      evt.preventDefault();
      deleteSelectedEyePatchNode();
      return;
    }
    if (state.selectedId && state.tool === 'select') {
      evt.preventDefault();
      deleteSelectedMark();
    }
    return;
  }
  const isArrow = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(evt.key);
  if (
    isArrow &&
    (state.selectedId || state.furMaskSelected || state.eyePatchSelectedId) &&
    state.tool === 'select'
  ) {
    evt.preventDefault();
    const step = evt.shiftKey ? 5 : state.zoom >= 4 ? 0.25 : 1;
    const dx = evt.key === 'ArrowLeft' ? -step : evt.key === 'ArrowRight' ? step : 0;
    const dy = evt.key === 'ArrowUp' ? -step : evt.key === 'ArrowDown' ? step : 0;
    nudgeSelectedNode(dx, dy);
  }
}

function onGlobalKeyUp(evt) {
  if (evt.key === 'Control') setPanMode(false);
}

function attachEvents() {
  els.presetList.addEventListener('click', evt => {
    const card = evt.target.closest('[data-preset]');
    if (!card) return;
    cancelActiveDraft();
    applyPreset(card.dataset.preset, { record: true, animate: true, notify: true });
  });

  els.newBlankBtn.addEventListener('click', () => {
    cancelActiveDraft();
    clearAllMarks();
  });

  els.importSvgBtn.addEventListener('click', () => {
    els.svgFileInput.click();
  });

  els.svgFileInput.addEventListener('change', evt => {
    const file = evt.target.files?.[0];
    evt.target.value = '';
    if (file) handleSvgFile(file);
  });

  // Drag-and-drop SVG files onto canvas artboard or right import dropzone
  const bindSvgDrop = target => {
    target.addEventListener('dragover', evt => {
      evt.preventDefault();
      target.classList.add('is-dragover');
    });
    target.addEventListener('dragleave', evt => {
      if (!target.contains(evt.relatedTarget)) target.classList.remove('is-dragover');
    });
    target.addEventListener('drop', evt => {
      evt.preventDefault();
      target.classList.remove('is-dragover');
      const file = evt.dataTransfer?.files?.[0];
      if (file) handleSvgFile(file);
    });
  };
  bindSvgDrop(els.artboard);
  bindSvgDrop(els.exportPanelContent);

  els.tabButtons.forEach(btn => {
    btn.addEventListener('click', () => showTab(btn.dataset.tab));
  });

  els.toolButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      cancelActiveDraft();
      setTool(btn.dataset.tool);
    });
  });

  els.mirrorToggleBtn.addEventListener('click', () => toggleMirrorMode());

  els.toolOptionsBar.addEventListener('click', handleToolOptionsClick);
  els.toolOptionsBar.addEventListener('input', handleToolOptionsInput);
  els.toolOptionsBar.addEventListener('change', handleToolOptionsChange);

  els.markPanelContent.addEventListener('click', handleMarkPanelClick);
  els.markPanelContent.addEventListener('change', handleMarkPanelChange);
  els.lookPanelContent.addEventListener('click', handleLookPanelClick);
  els.lookPanelContent.addEventListener('input', handleLookPanelInput);
  els.lookPanelContent.addEventListener('change', handleLookPanelChange);
  els.exportPanelContent.addEventListener('click', handleExportPanelClick);
  els.exportPanelContent.addEventListener('change', handleExportPanelChange);

  els.artboard.addEventListener('pointerdown', evt => {
    if (
      evt.target.closest(
        '.canvas-toolbar, .canvas-dock, .stage-badge, .tool-dock, .tool-options-bar'
      )
    ) {
      return;
    }
    onCanvasPointerDown(evt);
  });
  els.artboard.addEventListener('wheel', onCanvasWheel, { passive: false });
  els.artboard.addEventListener('gesturestart', onCanvasGestureStart, { passive: false });
  els.artboard.addEventListener('gesturechange', onCanvasGestureChange, { passive: false });
  els.artboard.addEventListener('gestureend', onCanvasGestureEnd, { passive: false });
  els.faceSvg.addEventListener('dblclick', onCanvasDoubleClick);

  els.axisToggleBtn.addEventListener('click', () => {
    state.showAxis = !state.showAxis;
    updateAxisUI();
  });
  els.undoBtn.addEventListener('click', () => { cancelActiveDraft(); undo(); });
  els.redoBtn.addEventListener('click', () => { cancelActiveDraft(); redo(); });
  els.zoomOutBtn.addEventListener('click', () => stepZoom(-0.2));
  els.zoomInBtn.addEventListener('click', () => stepZoom(0.2));
  els.zoomResetBtn.addEventListener('click', () => resetViewport({ notify: true }));
  els.resetViewBtn.addEventListener('click', () => resetViewport({ notify: true }));

  els.bgButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      state.canvasBg = btn.dataset.canvasBg;
      updateCanvasBgUI();
    });
  });

  els.randomizeBtn.addEventListener('click', () => {
    cancelActiveDraft();
    randomizeMarks();
  });
  els.copySvgBtn.addEventListener('click', () => copySVG());
  els.exportSvgBtn.addEventListener('click', () => downloadSVG());

  els.constraintToggle.addEventListener('change', evt => {
    state.constrained = evt.target.checked;
    renderConstraintChips();
  });
  els.seedApplyBtn.addEventListener('click', () => { cancelActiveDraft(); applySeedFromInput(); });
  els.seedShuffleBtn.addEventListener('click', () => {
    const seed = makeRandomSeed();
    els.seedInput.value = seed;
    els.seedHint.textContent = '待应用 ↵';
    els.seedInput.focus();
    showToast(`<b>新种子已填入</b> <span class="mono">${seed} · 按 Enter 应用</span>`, 2100);
  });
  els.seedInput.addEventListener('input', () => {
    els.seedHint.textContent = '待应用 ↵';
  });
  els.seedInput.addEventListener('keydown', evt => {
    if (evt.key === 'Enter') {
      evt.preventDefault();
      cancelActiveDraft();
      applySeedFromInput();
    }
  });
  els.copySeedBtn.addEventListener('click', async () => {
    const ok = await setClipboard(state.seed);
    showToast(
      ok
        ? `<b>种子已复制</b> <span class="mono">#${escapeHTML(state.seed.toUpperCase())}</span>`
        : '<b>复制失败</b> <span class="mono">请手动复制种子</span>'
    );
  });

  window.addEventListener('keydown', onGlobalKeyDown);
  window.addEventListener('keyup', onGlobalKeyUp);
  window.addEventListener('blur', () => setPanMode(false));
}

function init() {
  bindDomElements();
  preloadTigerAssets().catch(err => console.error(err));
  renderPresetList();

  const preset = PRESETS[0];
  const palette = PALETTES[preset.paletteId];
  state.presetId = preset.id;
  state.paletteId = preset.paletteId;
  state.motif = preset.motif;
  state.eyeTone = palette.eyeTone;
  state.ink = palette.ink;
  state.seed = preset.seed;
  state.constrained = true;
  state.mirrorMode = true;
  state.marks = preset.useDefaultMarks
    ? createDefaultMarks()
    : buildGeneratedMarks({
        seed: preset.seed,
        constrained: true,
        motif: preset.motif,
        preserveLocks: false
      }).map(m => ({ ...m, mirrored: true }));

  renderStaticFace();
  renderFurMask();
  renderEyePatch();
  renderMarks({ animate: true });
  renderSelectionOverlay();
  renderUI();
  attachEvents();
  updateHistoryUI();
  showTab('mark');
  syncSeedUI(true);
}

init();

// Public hook for power users and automated checks.
window.TigerMark = {
  get state() { return state; },
  get history() { return history; },
  applyPreset,
  clearAllMarks,
  setTool,
  toggleMirrorMode,
  randomizeMarks,
  generateWithSeed: seed =>
    regenerateMarksWithSeed(normalizeSeed(seed), { preserveLocks: true, animate: false }),
  selectMark: selectMarkById,
  getSelectedMark,
  getSelectedNode,
  importSvgText,
  buildExportSVG,
  exportFileName
};
