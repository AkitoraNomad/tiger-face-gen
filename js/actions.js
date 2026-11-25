/* ============================================================
   State-mutating commands: history, generation, marks & look
   ============================================================ */

import { EYE_TONES, GROUPS, GROUP_MAP, MOTIFS, PALETTES, PRESETS } from './config.js';
import { clamp, escapeHTML, hashSeed, makeRandomSeed, mulberry32, normalizeSeed } from './utils.js';
import {
  bestHandleNodeIndex,
  cloneMark,
  copyNode,
  splitNodeSegment
} from './geometry.js';
import {
  designSnapshot,
  els,
  getPreset,
  getSelectedMark,
  getSelectedNode,
  history,
  marksInGroup,
  nextMarkId,
  pushHistory as pushHistoryRaw,
  restoreSnapshot,
  state
} from './state.js';
import { buildGeneratedMarks, generateForehead, makeExtraMark, numberMarks } from './generator.js';
import {
  renderConstraintChips,
  renderMarkPanel,
  renderMarks,
  renderSelectionOverlay,
  renderStaticFace,
  renderUI,
  showTab,
  showToast,
  syncSeedUI,
  updateHistoryUI
} from './renderer.js';

export function pushHistory(snapshot = designSnapshot()) {
  pushHistoryRaw(snapshot);
  updateHistoryUI();
}

export function refreshAll({ animate = false, redrawStatic = false } = {}) {
  if (redrawStatic) renderStaticFace();
  renderMarks({ animate });
  renderSelectionOverlay();
  renderUI();
}

export function refreshAfterStateRestore() {
  renderStaticFace();
  renderMarks({ animate: false });
  state.selectedNode = clamp(state.selectedNode, 0, (getSelectedMark()?.nodes.length || 1) - 1);
  renderSelectionOverlay();
  renderUI();
  showTab(state.activeTab);
}

export function undo() {
  if (!history.past.length) return;
  history.future.push(designSnapshot());
  const snap = history.past.pop();
  restoreSnapshot(snap);
  refreshAfterStateRestore();
  updateHistoryUI();
  showToast('<b>已撤销</b> <span class="mono">UNDO</span>');
}

export function redo() {
  if (!history.future.length) return;
  history.past.push(designSnapshot());
  const snap = history.future.pop();
  restoreSnapshot(snap);
  refreshAfterStateRestore();
  updateHistoryUI();
  showToast('<b>已重做</b> <span class="mono">REDO</span>');
}

export function regenerateMarksWithSeed(
  seed,
  { preserveLocks = true, animate = true, motifOverride = null } = {}
) {
  const preset = getPreset();
  let motif = motifOverride || state.motif;
  if (!state.constrained && !motifOverride && !state.lockedGroups.includes('forehead')) {
    const motifRng = mulberry32(
      hashSeed(`motif-choice|${preset.id}|${seed}|${state.constrained}`)
    );
    const options = ['wang', 'flame', 'crescent', 'peak', 'wang', 'flame', 'peak', 'none'];
    motif = options[Math.floor(motifRng() * options.length)];
  }
  state.seed = seed;
  state.motif = motif;
  state.marks = buildGeneratedMarks({
    seed,
    constrained: state.constrained,
    motif,
    preserveLocks
  });
  state.selectedId = null;
  state.selectedNode = 0;
  renderMarks({ animate });
  renderSelectionOverlay();
  renderUI();
  return motif;
}

export function randomizeMarks({ seed = makeRandomSeed(), record = true } = {}) {
  if (record) pushHistory();
  const allLocked = GROUPS.every(g => state.lockedGroups.includes(g.id));
  regenerateMarksWithSeed(seed, { preserveLocks: true, animate: true });
  syncSeedUI(true);
  els.randomizeBtn.classList.remove('rolling');
  void els.randomizeBtn.offsetWidth;
  els.randomizeBtn.classList.add('rolling');
  window.setTimeout(() => els.randomizeBtn.classList.remove('rolling'), 560);
  if (allLocked) {
    showToast(`<b>全部部位已锁定</b> <span class="mono">${escapeHTML(seed)}</span> · 保留现有笔触`);
  } else {
    showToast(
      `<b>已生成 · ${escapeHTML(getPreset().name)}</b> <span class="mono">SEED ${escapeHTML(seed)}${state.constrained ? ' / 约束开启' : ' / 自由变异'}</span>`
    );
  }
}

export function applyPreset(presetId, { record = true, animate = true, notify = true } = {}) {
  const preset = PRESETS.find(p => p.id === presetId);
  if (!preset) return;
  if (record) pushHistory();
  const palette = PALETTES[preset.paletteId];
  state.presetId = preset.id;
  state.paletteId = preset.paletteId;
  state.eyeTone = palette.eyeTone;
  state.ink = palette.ink;
  state.motif = preset.motif;
  state.seed = preset.seed;
  state.constrained = true;
  state.hiddenGroups = [];
  state.lockedGroups = [];
  state.selectedId = null;
  state.selectedNode = 0;
  els.constraintToggle.checked = true;
  state.marks = buildGeneratedMarks({
    seed: preset.seed,
    constrained: true,
    motif: preset.motif,
    preserveLocks: false
  });
  renderStaticFace();
  renderMarks({ animate });
  renderSelectionOverlay();
  renderUI();
  if (notify) {
    showToast(`<b>已载入「${preset.name}」</b> <span class="mono">${preset.en} / SEED ${preset.seed}</span>`);
  }
}

export function applySeedFromInput() {
  const seed = normalizeSeed(els.seedInput.value);
  pushHistory();
  regenerateMarksWithSeed(seed, { preserveLocks: true, animate: true });
  els.seedInput.value = seed;
  showToast(
    `<b>种子已应用</b> <span class="mono">SEED ${escapeHTML(seed)}${state.constrained ? ' / 约束' : ' / 自由'}</span>`
  );
}

export function applyMotif(motifId) {
  if (state.motif === motifId) return;
  pushHistory();
  const preset = getPreset();
  const style = { ...preset.style };
  const rng = mulberry32(hashSeed(`motif|${state.seed}|${motifId}|${preset.id}`));
  const foreheadMarks = numberMarks(generateForehead(rng, motifId, style));
  const others = state.marks.filter(m => m.groupId !== 'forehead');
  const merged = [...foreheadMarks, ...others];
  const all = [];
  for (const g of GROUPS) all.push(...merged.filter(m => m.groupId === g.id));
  numberMarks(all);
  state.marks = all;
  state.motif = motifId;
  state.selectedId = null;
  state.selectedNode = 0;
  renderMarks({ animate: true });
  renderSelectionOverlay();
  renderUI();
  const label = (MOTIFS.find(m => m.id === motifId) || MOTIFS[0]).name;
  showToast(`<b>额纹母题 · ${label}</b> <span class="mono">其余笔触保持不变</span>`);
}

export function resetLookToPreset() {
  pushHistory();
  const preset = getPreset();
  const palette = PALETTES[preset.paletteId];
  state.paletteId = preset.paletteId;
  state.eyeTone = palette.eyeTone;
  state.ink = palette.ink;
  state.motif = preset.motif;
  const style = { ...preset.style };
  const rng = mulberry32(hashSeed(`reset-look|${state.seed}|${preset.id}|${preset.motif}`));
  const forehead = numberMarks(generateForehead(rng, preset.motif, style));
  state.marks = [...forehead, ...state.marks.filter(m => m.groupId !== 'forehead')];
  const all = [];
  for (const g of GROUPS) all.push(...state.marks.filter(m => m.groupId === g.id));
  numberMarks(all);
  state.marks = all;
  state.selectedId = null;
  state.selectedNode = 0;
  renderStaticFace();
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已恢复预设外观</b> <span class="mono">PELAGE / INK / IRIS / CROWN</span>');
}

export function addMarkToGroup(groupId) {
  if (!GROUP_MAP[groupId]) return;
  pushHistory();
  const mark = makeExtraMark(groupId);
  if (state.hiddenGroups.includes(groupId)) {
    state.hiddenGroups = state.hiddenGroups.filter(g => g !== groupId);
  }
  state.marks.push(mark);
  const ordered = [];
  for (const g of GROUPS) ordered.push(...state.marks.filter(m => m.groupId === g.id));
  state.marks = ordered;
  state.selectedId = mark.id;
  state.selectedNode = bestHandleNodeIndex(mark);
  showTab('mark');
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast(
    `<b>已在「${GROUP_MAP[groupId].name}」添加笔触</b> <span class="mono">拖动节点即可塑形</span>`
  );
}

export function duplicateSelectedMark() {
  const mark = getSelectedMark();
  if (!mark) return;
  pushHistory();
  const copy = cloneMark(mark);
  copy.id = nextMarkId();
  copy.nodes = copy.nodes.map(n => {
    const node = copyNode(n);
    node.x = clamp(node.x + 9, 320, 638);
    node.y = clamp(node.y + 11, 10, 790);
    return node;
  });
  state.marks.push(copy);
  state.selectedId = copy.id;
  state.selectedNode = bestHandleNodeIndex(copy);
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已复制笔触</b> <span class="mono">已沿轮廓轻移 9 × 11</span>');
}

export function deleteSelectedMark() {
  const mark = getSelectedMark();
  if (!mark) return;
  pushHistory();
  const sameGroup = marksInGroup(mark.groupId);
  const idx = sameGroup.findIndex(m => m.id === mark.id);
  state.marks = state.marks.filter(m => m.id !== mark.id);
  const remaining = state.marks.filter(m => m.groupId === mark.groupId);
  const next = remaining[Math.min(idx, remaining.length - 1)] || null;
  state.selectedId = next ? next.id : null;
  state.selectedNode = 0;
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast(`<b>已删除一道${GROUP_MAP[mark.groupId].name}</b> <span class="mono">Ctrl/Cmd Z 可撤回</span>`);
}

export function deleteSelectedNode() {
  const mark = getSelectedMark();
  const node = getSelectedNode(mark);
  if (!mark || !node) return;
  if (mark.nodes.length <= 3) {
    showToast('<b>至少保留 3 个节点</b> <span class="mono">否则无法形成闭合轮廓</span>');
    return;
  }
  pushHistory();
  const removedAt = state.selectedNode;
  mark.nodes.splice(removedAt, 1);
  state.selectedNode = Math.min(removedAt, mark.nodes.length - 1);
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast('<b>节点已删除</b> <span class="mono">轮廓实时重算</span>');
}

export function toggleNodeSmooth() {
  const mark = getSelectedMark();
  const node = getSelectedNode(mark);
  if (!node) return;
  pushHistory();
  node.smooth = node.smooth === false;
  if (node.smooth) {
    const inLen = Math.hypot(node.hIn.x, node.hIn.y);
    const outLen = Math.hypot(node.hOut.x, node.hOut.y);
    if (outLen > 0.4) {
      const len = Math.max(4, inLen || outLen * 0.85);
      const dx = node.hOut.x / outLen;
      const dy = node.hOut.y / outLen;
      node.hIn = { x: -dx * len, y: -dy * len };
    } else if (inLen > 0.4) {
      const len = Math.max(4, outLen || inLen * 0.85);
      const dx = -node.hIn.x / inLen;
      const dy = -node.hIn.y / inLen;
      node.hOut = { x: dx * len, y: dy * len };
    } else {
      const n = mark.nodes;
      const idx = n.indexOf(node);
      const prev = n[(idx - 1 + n.length) % n.length];
      const next = n[(idx + 1) % n.length];
      const tx = (next.x - prev.x) / 6;
      const ty = (next.y - prev.y) / 6;
      node.hIn = { x: -tx, y: -ty };
      node.hOut = { x: tx, y: ty };
    }
  }
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast(
    `<b>节点已切换为${node.smooth ? '平滑' : '尖角'}</b> <span class="mono">${node.smooth ? '切线保持共线' : '两侧手柄可独立拖拽'}</span>`
  );
}

export function insertNodeAfterSelected() {
  const mark = getSelectedMark();
  if (!mark) return;
  pushHistory();
  const seg = state.selectedNode % mark.nodes.length;
  const newIndex = splitNodeSegment(mark, seg, 0.5);
  state.selectedNode = newIndex;
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已插入节点</b> <span class="mono">在选中线段中点 · 曲线形状保持</span>');
}

export function selectNode(index) {
  const mark = getSelectedMark();
  if (!mark) return;
  state.selectedNode = clamp(index, 0, mark.nodes.length - 1);
  renderSelectionOverlay();
  renderMarkPanel();
}

export function selectMarkById(id, { tab = false, node = null } = {}) {
  const mark = state.marks.find(m => m.id === id);
  if (!mark) return;
  if (state.hiddenGroups.includes(mark.groupId)) {
    state.hiddenGroups = state.hiddenGroups.filter(g => g !== mark.groupId);
    renderMarks({ animate: false });
  }
  state.selectedId = mark.id;
  state.selectedNode =
    node == null ? bestHandleNodeIndex(mark) : clamp(node, 0, mark.nodes.length - 1);
  if (tab) showTab('mark');
  renderSelectionOverlay();
  renderMarkPanel();
}

export function toggleGroupHidden(groupId) {
  pushHistory();
  if (state.hiddenGroups.includes(groupId)) {
    state.hiddenGroups = state.hiddenGroups.filter(g => g !== groupId);
  } else {
    state.hiddenGroups.push(groupId);
    const mark = getSelectedMark();
    if (mark && mark.groupId === groupId) {
      state.selectedId = null;
      state.selectedNode = 0;
    }
  }
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast(
    `<b>${state.hiddenGroups.includes(groupId) ? '已隐藏' : '已显示'}「${GROUP_MAP[groupId].name}」</b> <span class="mono">导出将遵循可见性</span>`
  );
}

export function toggleGroupLock(groupId) {
  pushHistory();
  if (state.lockedGroups.includes(groupId)) {
    state.lockedGroups = state.lockedGroups.filter(g => g !== groupId);
  } else {
    state.lockedGroups.push(groupId);
  }
  renderConstraintChips();
  renderMarkPanel();
  showToast(
    `<b>${state.lockedGroups.includes(groupId) ? '已锁定' : '已解锁'}「${GROUP_MAP[groupId].name}」</b> <span class="mono">随机生成时${state.lockedGroups.includes(groupId) ? '保留该部位' : '正常替换'}</span>`
  );
}

export function setPalette(nextId) {
  if (!PALETTES[nextId] || nextId === state.paletteId) return;
  pushHistory();
  const palette = PALETTES[nextId];
  state.paletteId = nextId;
  state.ink = palette.ink;
  state.eyeTone = palette.eyeTone;
  renderStaticFace();
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast(`<b>毛色 · ${palette.name}</b> <span class="mono">${palette.en} / 墨色与瞳色已同步</span>`);
}

export function setInk(value) {
  if (!value || value.toLowerCase() === state.ink.toLowerCase()) return;
  pushHistory();
  state.ink = value;
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast(`<b>墨色已更新</b> <span class="mono">${value.toUpperCase()}</span>`);
}

export function setEyeTone(tone) {
  if (!EYE_TONES[tone] || tone === state.eyeTone) return;
  pushHistory();
  state.eyeTone = tone;
  renderStaticFace();
  renderUI();
  showToast(`<b>瞳色 · ${EYE_TONES[tone].name}</b> <span class="mono">IRIS TONE</span>`);
}
