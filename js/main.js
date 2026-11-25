/* ============================================================
   Application entry point, event wiring & global API hook
   ============================================================ */

import { GROUP_MAP, MOTIFS, PALETTES, PRESETS } from './config.js';
import { escapeHTML, makeRandomSeed, normalizeSeed, setClipboard } from './utils.js';
import {
  bindDomElements,
  els,
  getSelectedMark,
  getSelectedNode,
  history,
  marksInGroup,
  state
} from './state.js';
import { buildGeneratedMarks } from './generator.js';
import { preloadTigerAssets } from './tiger-base.js';
import {
  renderConstraintChips,
  renderExportPanel,
  renderMarkPanel,
  renderMarks,
  renderPresetList,
  renderSelectionOverlay,
  renderStaticFace,
  renderUI,
  showTab,
  showToast,
  syncSeedUI,
  updateAxisUI,
  updateHistoryUI
} from './renderer.js';
import {
  addMarkToGroup,
  applyMotif,
  applyPreset,
  applySeedFromInput,
  deleteSelectedMark,
  deleteSelectedNode,
  duplicateSelectedMark,
  insertNodeAfterSelected,
  randomizeMarks,
  redo,
  regenerateMarksWithSeed,
  resetLookToPreset,
  selectMarkById,
  selectNode,
  setEyeTone,
  setInk,
  setPalette,
  toggleGroupHidden,
  toggleGroupLock,
  toggleNodeSmooth,
  undo
} from './actions.js';
import { nudgeSelectedNode, onCanvasDoubleClick, onCanvasPointerDown } from './editor.js';
import { buildExportSVG, copySVG, downloadSVG, exportFileName } from './exporter.js';

function handleMarkPanelClick(evt) {
  const actionEl = evt.target.closest('[data-action]');
  if (!actionEl || actionEl.disabled) return;
  const action = actionEl.dataset.action;

  if (action === 'select-group') {
    const groupId = actionEl.dataset.group;
    const available = marksInGroup(groupId);
    if (state.hiddenGroups.includes(groupId)) {
      state.hiddenGroups = state.hiddenGroups.filter(g => g !== groupId);
      renderMarks({ animate: false });
    }
    if (!available.length) {
      showToast(`<b>「${GROUP_MAP[groupId].name}」暂无笔触</b> <span class="mono">使用右侧 ＋ 添加</span>`);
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
  }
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

function handleExportPanelChange(evt) {
  const target = evt.target;
  if (target.name === 'exportScope') {
    state.exportScope = target.value;
    renderExportPanel();
  } else if (target.id === 'exportBgToggle') {
    state.exportBackground = target.checked;
    renderExportPanel();
  }
}

function handleExportPanelClick(evt) {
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
  const mod = evt.metaKey || evt.ctrlKey;
  if (mod && evt.key.toLowerCase() === 'z') {
    evt.preventDefault();
    if (evt.shiftKey) redo();
    else undo();
    return;
  }
  if (mod && evt.key.toLowerCase() === 'y') {
    evt.preventDefault();
    redo();
    return;
  }
  if (!mod && evt.key.toLowerCase() === 'r') {
    evt.preventDefault();
    randomizeMarks();
    return;
  }
  if (evt.key === 'Escape') {
    if (state.selectedId) {
      state.selectedId = null;
      state.selectedNode = 0;
      renderSelectionOverlay();
      renderMarkPanel();
    }
    return;
  }
  if (evt.key === 'Delete' || evt.key === 'Backspace') {
    if (state.selectedId) {
      evt.preventDefault();
      deleteSelectedMark();
    }
    return;
  }
  const isArrow = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(evt.key);
  if (isArrow && state.selectedId) {
    evt.preventDefault();
    const step = evt.shiftKey ? 5 : 1;
    const dx = evt.key === 'ArrowLeft' ? -step : evt.key === 'ArrowRight' ? step : 0;
    const dy = evt.key === 'ArrowUp' ? -step : evt.key === 'ArrowDown' ? step : 0;
    nudgeSelectedNode(dx, dy);
  }
}

function attachEvents() {
  els.presetList.addEventListener('click', evt => {
    const card = evt.target.closest('[data-preset]');
    if (!card) return;
    applyPreset(card.dataset.preset, { record: true, animate: true, notify: true });
  });

  els.tabButtons.forEach(btn => {
    btn.addEventListener('click', () => showTab(btn.dataset.tab));
  });

  els.markPanelContent.addEventListener('click', handleMarkPanelClick);
  els.lookPanelContent.addEventListener('click', handleLookPanelClick);
  els.exportPanelContent.addEventListener('click', handleExportPanelClick);
  els.exportPanelContent.addEventListener('change', handleExportPanelChange);

  els.faceSvg.addEventListener('pointerdown', onCanvasPointerDown);
  els.faceSvg.addEventListener('dblclick', onCanvasDoubleClick);

  els.axisToggleBtn.addEventListener('click', () => {
    state.showAxis = !state.showAxis;
    updateAxisUI();
  });
  els.undoBtn.addEventListener('click', undo);
  els.redoBtn.addEventListener('click', redo);
  els.randomizeBtn.addEventListener('click', () => randomizeMarks());
  els.copySvgBtn.addEventListener('click', () => copySVG());
  els.exportSvgBtn.addEventListener('click', () => downloadSVG());

  els.constraintToggle.addEventListener('change', evt => {
    state.constrained = evt.target.checked;
    renderConstraintChips();
  });
  els.seedApplyBtn.addEventListener('click', applySeedFromInput);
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
      applySeedFromInput();
    }
  });
  els.copySeedBtn.addEventListener('click', async () => {
    const ok = await setClipboard(state.seed);
    showToast(
      ok
        ? `<b>种子已复制</b> <span class="mono">SEED ${escapeHTML(state.seed.toUpperCase())}</span>`
        : '<b>复制失败</b> <span class="mono">请手动选择种子文本</span>'
    );
  });

  window.addEventListener('keydown', onGlobalKeyDown);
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
  state.marks = buildGeneratedMarks({
    seed: preset.seed,
    constrained: true,
    motif: preset.motif,
    preserveLocks: false
  });

  renderStaticFace();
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
  randomizeMarks,
  generateWithSeed: seed =>
    regenerateMarksWithSeed(normalizeSeed(seed), { preserveLocks: true, animate: false }),
  selectMark: selectMarkById,
  getSelectedMark,
  getSelectedNode,
  buildExportSVG,
  exportFileName
};
