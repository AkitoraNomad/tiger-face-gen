/* ============================================================
   State-mutating commands: history, generation, drawing, marks
   ============================================================ */

import { EYE_TONES, GROUPS, GROUP_MAP, MOTIFS, PALETTES, PRESETS } from './config.js';
import { clamp, escapeHTML, hashSeed, makeRandomSeed, mulberry32, normalizeSeed } from './utils.js';
import {
  bestHandleNodeIndex,
  cloneFurMask,
  cloneMark,
  copyNode,
  expandMirroredFurNodes,
  inferZoneFromNodes,
  isFurNodeCenterLocked,
  isFurNodePinned,
  mirrorNodes,
  splitFurEdgeSegment,
  splitNodeSegment
} from './geometry.js';
import {
  cloneEyePatch,
  createDefaultEyePatch,
  createDefaultFurMask,
  designSnapshot,
  els,
  getPreset,
  getSelectedEyePatch,
  getSelectedEyePatchNode,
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
import { parseSvgText } from './importer.js';
import {
  renderConstraintChips,
  renderEyePatch,
  renderFurMask,
  renderHeaderStats,
  renderMarkPanel,
  renderMarks,
  renderSelectionOverlay,
  renderStaticFace,
  renderUI,
  showTab,
  showToast,
  syncSeedUI,
  updateHistoryUI,
  updateMirrorUI,
  updateToolUI
} from './renderer.js';

export function pushHistory(snapshot = designSnapshot()) {
  pushHistoryRaw(snapshot);
  updateHistoryUI();
}

export function refreshAll({ animate = false, redrawStatic = false } = {}) {
  if (redrawStatic) renderStaticFace();
  renderFurMask();
  renderEyePatch();
  renderMarks({ animate });
  renderSelectionOverlay();
  renderUI();
}

export function refreshAfterStateRestore() {
  renderStaticFace();
  renderFurMask();
  renderEyePatch();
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

export function setTool(toolName) {
  if (!['select', 'brush', 'pen', 'shape'].includes(toolName)) return;
  state.tool = toolName;
  updateToolUI();
  renderSelectionOverlay();
}

export function toggleMirrorMode(forceValue = null) {
  const next = typeof forceValue === 'boolean' ? forceValue : !state.mirrorMode;
  if (next === state.mirrorMode) return;
  state.mirrorMode = next;
  updateMirrorUI();
  renderConstraintChips();
  renderHeaderStats();
  if (state.activeTab === 'export') renderUI();
  showToast(
    next
      ? '<b>镜面对称已开启</b> <span class="mono">新绘与编辑自动双侧同步</span>'
      : '<b>镜面对称已关闭</b> <span class="mono">可自由绘制与编辑单侧面纹</span>'
  );
}

export function clearAllMarks() {
  if (state.marks.length > 0) pushHistory();
  state.marks = [];
  state.hiddenGroups = [];
  state.lockedGroups = [];
  state.selectedId = null;
  state.selectedNode = 0;
  state.furMaskSelected = false;
  state.eyePatchSelectedId = null;
  state.seed = 'BLANK';
  if (state.tool === 'select') state.tool = 'brush';
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已新建空白画布</b> <span class="mono">已切至画笔工具 · Ctrl+Z 可恢复</span>');
}

export function importSvgText(svgText, { mode = state.importMode, fileName = '' } = {}) {
  try {
    const parsed = parseSvgText(svgText);
    const hasFur = Boolean(parsed.furMask);
    const hasEyePatch = Boolean(parsed.eyePatch);
    if (!parsed.marks.length && !hasFur && !hasEyePatch) {
      showToast('<b>未识别到有效矢量路径</b> <span class="mono">请确认 SVG 包含面纹或毛发路径</span>', 3000);
      return false;
    }
    pushHistory();

    if (parsed.marks.length || (mode === 'replace' && parsed.isStudioExport)) {
      if (mode === 'append') {
        const merged = [...state.marks];
        for (const m of parsed.marks) {
          merged.push({
            id: nextMarkId(merged),
            groupId: m.groupId,
            mirrored: m.mirrored,
            nodes: m.nodes.map(copyNode)
          });
        }
        const ordered = [];
        for (const g of GROUPS) ordered.push(...merged.filter(m => m.groupId === g.id));
        state.marks = ordered;
        state.hiddenGroups = state.hiddenGroups.filter(
          gid => !parsed.marks.some(m => m.groupId === gid)
        );
      } else {
        const fresh = parsed.marks.map(m => ({
          id: '',
          groupId: m.groupId,
          mirrored: m.mirrored,
          nodes: m.nodes.map(copyNode)
        }));
        numberMarks(fresh);
        state.marks = fresh;
        state.hiddenGroups = [];
        state.lockedGroups = [];
        if (parsed.ink) state.ink = parsed.ink;
        if (parsed.motif && MOTIFS.some(m => m.id === parsed.motif)) state.motif = parsed.motif;
        state.seed = parsed.seed ? normalizeSeed(parsed.seed) : 'IMPORT';
      }
    }

    if (hasFur) {
      state.furMask = cloneFurMask(parsed.furMask);
      state.furMaskSelectedNode = 1;
    }
    if (hasEyePatch) {
      state.eyePatch = cloneEyePatch(parsed.eyePatch);
      state.eyePatchSelectedNode = 0;
    }

    state.tool = 'select';
    state.selectedId = null;
    state.selectedNode = 0;
    state.furMaskSelected = false;
    state.eyePatchSelectedId = null;
    renderFurMask();
    renderEyePatch();
    renderMarks({ animate: true });
    renderSelectionOverlay();
    renderUI();
    const label = fileName ? escapeHTML(fileName) : parsed.isStudioExport ? '工坊矢量' : '外部 SVG';
    const parts = [];
    if (parsed.marks.length) parts.push(`${parsed.marks.length} 条面纹`);
    if (hasFur) parts.push('含深色毛发');
    if (hasEyePatch) parts.push('含眼周留白');
    showToast(
      `<b>已导入 ${label}</b> <span class="mono">${parts.join(' · ')} · ${mode === 'append' ? '已叠加' : '已替换'}</span>`,
      2800
    );
    return true;
  } catch (err) {
    console.error(err);
    showToast(`<b>导入失败</b> <span class="mono">${escapeHTML(err.message || '无效的 SVG 文件')}</span>`, 3200);
    return false;
  }
}

export function addCustomMark(nodes, { groupId = null, mirrored = state.mirrorMode } = {}) {
  if (!nodes || nodes.length < 3) return null;
  const resolvedGroup =
    groupId && GROUP_MAP[groupId]
      ? groupId
      : state.drawZone !== 'auto' && GROUP_MAP[state.drawZone]
        ? state.drawZone
        : inferZoneFromNodes(nodes);

  pushHistory();
  if (state.hiddenGroups.includes(resolvedGroup)) {
    state.hiddenGroups = state.hiddenGroups.filter(g => g !== resolvedGroup);
  }
  const mark = {
    id: nextMarkId(),
    groupId: resolvedGroup,
    mirrored: Boolean(mirrored),
    nodes: nodes.map(copyNode)
  };
  state.marks.push(mark);
  const ordered = [];
  for (const g of GROUPS) ordered.push(...state.marks.filter(m => m.groupId === g.id));
  state.marks = ordered;
  state.selectedId = mark.id;
  state.selectedNode = bestHandleNodeIndex(mark);
  state.furMaskSelected = false;
  state.eyePatchSelectedId = null;
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  return mark;
}

/* When Mirror Mode is OFF and the user drags a mirrored mark, split it into
   two independent single-sided marks so only the dragged side moves! */
export function splitMirroredMarkForSide(mark, draggedSide) {
  if (!mark || mark.mirrored === false) return mark;
  const originalNodes = mark.nodes.map(copyNode);
  const mirroredCopyNodes = mirrorNodes(originalNodes);

  // Convert existing mark into right/original independent half
  mark.mirrored = false;

  // Create sibling independent mark for the opposite side
  const sibling = {
    id: nextMarkId(),
    groupId: mark.groupId,
    mirrored: false,
    nodes: mirroredCopyNodes
  };
  const idx = state.marks.indexOf(mark);
  state.marks.splice(idx + 1, 0, sibling);

  const activeMark = draggedSide === 'mirror' ? sibling : mark;
  state.selectedId = activeMark.id;
  if (draggedSide === 'mirror') {
    // Reversed node order in mirrorNodes maps node index i -> n - 1 - i
    state.selectedNode = clamp(
      activeMark.nodes.length - 1 - state.selectedNode,
      0,
      activeMark.nodes.length - 1
    );
  }
  renderMarks({ animate: false });
  return activeMark;
}

export function toggleSelectedMarkMirror() {
  const mark = getSelectedMark();
  if (!mark) return;
  pushHistory();
  mark.mirrored = mark.mirrored === false;
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast(
    mark.mirrored
      ? '<b>该笔触已开启双侧镜像</b> <span class="mono">BILATERAL</span>'
      : '<b>该笔触已转为单侧独立</b> <span class="mono">SINGLE SIDE</span>'
  );
}

export function setSelectedMarkGroup(groupId) {
  const mark = getSelectedMark();
  if (!mark || !GROUP_MAP[groupId] || mark.groupId === groupId) return;
  pushHistory();
  mark.groupId = groupId;
  if (state.hiddenGroups.includes(groupId)) {
    state.hiddenGroups = state.hiddenGroups.filter(g => g !== groupId);
  }
  const ordered = [];
  for (const g of GROUPS) ordered.push(...state.marks.filter(m => m.groupId === g.id));
  state.marks = ordered;
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast(`<b>已移至「${GROUP_MAP[groupId].name}」</b>`);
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
  }).map(m => ({ ...m, mirrored: m.mirrored !== false }));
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
  state.mirrorMode = true;
  state.hiddenGroups = [];
  state.lockedGroups = [];
  state.selectedId = null;
  state.selectedNode = 0;
  state.furMaskSelected = false;
  state.eyePatchSelectedId = null;
  els.constraintToggle.checked = true;
  state.marks = buildGeneratedMarks({
    seed: preset.seed,
    constrained: true,
    motif: preset.motif,
    preserveLocks: false
  }).map(m => ({ ...m, mirrored: true }));
  renderStaticFace();
  renderFurMask();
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
  const foreheadMarks = numberMarks(generateForehead(rng, motifId, style)).map(m => ({
    ...m,
    mirrored: true
  }));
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
  const forehead = numberMarks(generateForehead(rng, preset.motif, style)).map(m => ({
    ...m,
    mirrored: true
  }));
  state.marks = [...forehead, ...state.marks.filter(m => m.groupId !== 'forehead')];
  const all = [];
  for (const g of GROUPS) all.push(...state.marks.filter(m => m.groupId === g.id));
  numberMarks(all);
  state.marks = all;
  state.selectedId = null;
  state.selectedNode = 0;
  state.furMaskSelected = false;
  renderStaticFace();
  renderFurMask();
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已恢复预设外观</b> <span class="mono">PELAGE / INK / IRIS / CROWN</span>');
}

export function addMarkToGroup(groupId) {
  if (!GROUP_MAP[groupId]) return;
  pushHistory();
  const mark = makeExtraMark(groupId);
  mark.mirrored = state.mirrorMode;
  if (state.hiddenGroups.includes(groupId)) {
    state.hiddenGroups = state.hiddenGroups.filter(g => g !== groupId);
  }
  state.marks.push(mark);
  const ordered = [];
  for (const g of GROUPS) ordered.push(...state.marks.filter(m => m.groupId === g.id));
  state.marks = ordered;
  state.tool = 'select';
  state.selectedId = mark.id;
  state.selectedNode = bestHandleNodeIndex(mark);
  state.furMaskSelected = false;
  state.eyePatchSelectedId = null;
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
    node.x = clamp(node.x + 10, 4, 636);
    node.y = clamp(node.y + 12, 8, 792);
    return node;
  });
  state.marks.push(copy);
  state.selectedId = copy.id;
  state.selectedNode = bestHandleNodeIndex(copy);
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已复制笔触</b> <span class="mono">已沿轮廓轻移</span>');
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
  state.tool = 'select';
  state.selectedId = mark.id;
  state.selectedNode =
    node == null ? bestHandleNodeIndex(mark) : clamp(node, 0, mark.nodes.length - 1);
  state.furMaskSelected = false;
  state.eyePatchSelectedId = null;
  if (tab) showTab('mark');
  updateToolUI();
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
  renderFurMask();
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

/* ---------------- Facial Orange Fur Mask Layer Actions ---------------- */
export function selectFurMask({ tab = false, node = null } = {}) {
  if (state.furMask.visible === false) {
    pushHistory();
    state.furMask.visible = true;
    renderFurMask();
  }
  state.tool = 'select';
  state.selectedId = null;
  state.eyePatchSelectedId = null;
  state.furMaskSelected = true;
  const maxEditable =
    state.furMask.mirrored !== false
      ? state.furMask.nodes.length - 1
      : state.furMask.nodes.length - 2;
  if (node != null) {
    state.furMaskSelectedNode = clamp(node, 1, Math.max(1, maxEditable));
  } else {
    state.furMaskSelectedNode = clamp(state.furMaskSelectedNode || 1, 1, Math.max(1, maxEditable));
  }
  if (tab) showTab('mark');
  updateToolUI();
  renderSelectionOverlay();
  renderMarkPanel();
}

export function toggleFurMaskHidden() {
  pushHistory();
  state.furMask.visible = state.furMask.visible === false;
  if (!state.furMask.visible) state.furMaskSelected = false;
  renderFurMask();
  renderSelectionOverlay();
  renderUI();
  showToast(
    `<b>${state.furMask.visible ? '已显示' : '已隐藏'}「面部底毛」</b> <span class="mono">独立底毛图层</span>`
  );
}

export function resetFurMask() {
  pushHistory();
  const wasVisible = state.furMask.visible !== false;
  state.furMask = createDefaultFurMask();
  state.furMask.visible = wasVisible;
  state.furMaskSelectedNode = 1;
  renderFurMask();
  renderSelectionOverlay();
  renderUI();
  showToast('<b>面部底毛已恢复默认形状</b> <span class="mono">DEFAULT FUR EDGE</span>');
}

/* Convert mirrored right-half fur edge into full independent left+right edge
   when editing with Mirror Mode OFF (preserving exact geometry & node mapping). */
export function splitFurMaskForSingleSide(draggedSide) {
  const fur = state.furMask;
  if (!fur || fur.mirrored === false) return { nodeIndex: state.furMaskSelectedNode, mirroredCoord: false };
  const halfLen = fur.nodes.length;
  const expanded = expandMirroredFurNodes(fur.nodes);
  fur.nodes = expanded;
  fur.mirrored = false;
  let mappedIndex = state.furMaskSelectedNode;
  if (draggedSide === 'mirror' && mappedIndex < halfLen - 1) {
    mappedIndex = expanded.length - 1 - mappedIndex;
  }
  state.furMaskSelectedNode = clamp(mappedIndex, 1, expanded.length - 2);
  renderFurMask();
  return { nodeIndex: state.furMaskSelectedNode, mirroredCoord: false };
}

export function toggleFurMaskMirror() {
  const fur = state.furMask;
  pushHistory();
  if (fur.mirrored !== false) {
    fur.nodes = expandMirroredFurNodes(fur.nodes);
    fur.mirrored = false;
    state.furMaskSelectedNode = clamp(state.furMaskSelectedNode, 1, fur.nodes.length - 2);
    showToast('<b>面部底毛已转为单侧独立编辑</b> <span class="mono">左右边缘可分别调整</span>');
  } else {
    // Re-symmetrize from the right half (nodes[0] down to the node closest to centerline x=320)
    const nodes = fur.nodes;
    let midIdx = Math.floor(nodes.length / 2);
    let bestDx = Infinity;
    for (let i = 1; i < nodes.length - 1; i++) {
      const dx = Math.abs(nodes[i].x - 320);
      if (dx < bestDx) {
        bestDx = dx;
        midIdx = i;
      }
    }
    const rightHalf = nodes.slice(0, midIdx + 1).map(copyNode);
    const center = rightHalf[rightHalf.length - 1];
    center.x = 320;
    center.hOut = { x: 0, y: 0 };
    fur.nodes = rightHalf;
    fur.mirrored = true;
    state.furMaskSelectedNode = clamp(state.furMaskSelectedNode, 1, rightHalf.length - 1);
    showToast('<b>面部底毛已恢复双侧镜像</b> <span class="mono">以右侧轮廓对称同步</span>');
  }
  renderFurMask();
  renderSelectionOverlay();
  renderUI();
}

export function selectFurNode(index) {
  const fur = state.furMask;
  if (!fur || isFurNodePinned(fur, index)) return;
  state.furMaskSelected = true;
  state.selectedId = null;
  state.furMaskSelectedNode = clamp(index, 1, fur.nodes.length - 1);
  renderSelectionOverlay();
  renderMarkPanel();
}

export function toggleFurNodeSmooth() {
  const fur = state.furMask;
  const idx = state.furMaskSelectedNode;
  const node = fur.nodes[idx];
  if (!node || isFurNodePinned(fur, idx) || isFurNodeCenterLocked(fur, idx)) return;
  pushHistory();
  node.smooth = node.smooth === false;
  if (node.smooth) {
    const inLen = Math.hypot(node.hIn.x, node.hIn.y);
    const outLen = Math.hypot(node.hOut.x, node.hOut.y);
    if (outLen > 0.4) {
      const len = Math.max(4, inLen || outLen * 0.85);
      node.hIn = { x: (-node.hOut.x / outLen) * len, y: (-node.hOut.y / outLen) * len };
    } else if (inLen > 0.4) {
      const len = Math.max(4, outLen || inLen * 0.85);
      node.hOut = { x: (-node.hIn.x / inLen) * len, y: (-node.hIn.y / inLen) * len };
    } else {
      const prev = fur.nodes[idx - 1];
      const next = fur.nodes[idx + 1];
      if (prev && next) {
        const tx = (next.x - prev.x) / 6;
        const ty = (next.y - prev.y) / 6;
        node.hIn = { x: -tx, y: -ty };
        node.hOut = { x: tx, y: ty };
      }
    }
  }
  renderFurMask();
  renderSelectionOverlay();
  renderUI();
  showToast(`<b>边缘节点已切换为${node.smooth ? '平滑' : '尖角'}</b>`);
}

export function insertFurNodeAfterSelected() {
  const fur = state.furMask;
  const idx = state.furMaskSelectedNode;
  // If on the last node (center node), insert on the segment BEFORE it so it stays inside the editable chain
  const seg = idx >= fur.nodes.length - 1 ? fur.nodes.length - 2 : idx;
  if (seg < 0) return;
  pushHistory();
  const newIndex = splitFurEdgeSegment(fur, seg, 0.5);
  state.furMaskSelectedNode = newIndex;
  renderFurMask();
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已在毛发边缘插入节点</b> <span class="mono">曲线形状保持不变</span>');
}

export function deleteSelectedFurNode() {
  const fur = state.furMask;
  const idx = state.furMaskSelectedNode;
  if (isFurNodePinned(fur, idx) || isFurNodeCenterLocked(fur, idx)) {
    showToast('<b>该端点不可删除</b> <span class="mono">仅可删除侧边与底部中间节点</span>');
    return;
  }
  const minCount = fur.mirrored !== false ? 4 : 5;
  if (fur.nodes.length <= minCount) {
    showToast('<b>至少保留基本轮廓节点</b>');
    return;
  }
  pushHistory();
  fur.nodes.splice(idx, 1);
  const maxEditable = fur.mirrored !== false ? fur.nodes.length - 1 : fur.nodes.length - 2;
  state.furMaskSelectedNode = clamp(idx, 1, Math.max(1, maxEditable));
  renderFurMask();
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已删除毛发边缘节点</b>');
}

/* ---------------- Eye-Ring White Patch Layer Actions ---------------- */
export function selectEyePatch({ id = null, tab = false, node = null } = {}) {
  if (state.eyePatch.visible === false) {
    pushHistory();
    state.eyePatch.visible = true;
    renderEyePatch();
  }
  const shape =
    (id && state.eyePatch.shapes.find(s => s.id === id)) || state.eyePatch.shapes[0];
  if (!shape) return;
  state.tool = 'select';
  state.selectedId = null;
  state.furMaskSelected = false;
  state.eyePatchSelectedId = shape.id;
  state.eyePatchSelectedNode =
    node == null ? bestHandleNodeIndex(shape) : clamp(node, 0, shape.nodes.length - 1);
  if (tab) showTab('mark');
  updateToolUI();
  renderSelectionOverlay();
  renderMarkPanel();
}

export function toggleEyePatchHidden() {
  pushHistory();
  state.eyePatch.visible = state.eyePatch.visible === false;
  if (!state.eyePatch.visible) state.eyePatchSelectedId = null;
  renderEyePatch();
  renderSelectionOverlay();
  renderUI();
  showToast(
    `<b>${state.eyePatch.visible ? '已显示' : '已隐藏'}「眼周留白」</b> <span class="mono">独立留白图层</span>`
  );
}

export function resetEyePatch() {
  pushHistory();
  const wasVisible = state.eyePatch.visible !== false;
  const wasSelected = Boolean(state.eyePatchSelectedId);
  state.eyePatch = createDefaultEyePatch();
  state.eyePatch.visible = wasVisible;
  state.eyePatchSelectedId = wasSelected ? 'ep1' : null;
  state.eyePatchSelectedNode = 0;
  renderEyePatch();
  renderSelectionOverlay();
  renderUI();
  showToast('<b>眼周留白已恢复默认形状</b> <span class="mono">DEFAULT EYE PATCH</span>');
}

export function splitEyePatchForSide(shape, draggedSide) {
  if (!shape || shape.mirrored === false) return shape;
  const originalNodes = shape.nodes.map(copyNode);
  const mirroredCopyNodes = mirrorNodes(originalNodes);
  shape.mirrored = false;
  const sibling = {
    id: 'ep2',
    mirrored: false,
    nodes: mirroredCopyNodes
  };
  state.eyePatch.shapes = [shape, sibling];
  const active = draggedSide === 'mirror' ? sibling : shape;
  state.eyePatchSelectedId = active.id;
  if (draggedSide === 'mirror') {
    state.eyePatchSelectedNode = clamp(
      active.nodes.length - 1 - state.eyePatchSelectedNode,
      0,
      active.nodes.length - 1
    );
  }
  renderEyePatch();
  return active;
}

export function toggleEyePatchMirror() {
  const shape = getSelectedEyePatch();
  if (!shape) return;
  pushHistory();
  if (shape.mirrored !== false) {
    splitEyePatchForSide(shape, 'right');
    showToast('<b>眼周留白已转为单侧独立</b> <span class="mono">左右眼可分别编辑</span>');
  } else {
    // Re-mirror using the currently selected eye patch
    const isLeftSide = shape.nodes.reduce((s, n) => s + n.x, 0) / shape.nodes.length < 320;
    const rightNodes = isLeftSide ? mirrorNodes(shape.nodes) : shape.nodes.map(copyNode);
    state.eyePatch.shapes = [{ id: 'ep1', mirrored: true, nodes: rightNodes }];
    state.eyePatchSelectedId = 'ep1';
    state.eyePatchSelectedNode = clamp(state.eyePatchSelectedNode, 0, rightNodes.length - 1);
    showToast('<b>眼周留白已恢复双侧镜像</b> <span class="mono">BILATERAL</span>');
  }
  renderEyePatch();
  renderSelectionOverlay();
  renderUI();
}

export function selectEyePatchNode(index) {
  const shape = getSelectedEyePatch();
  if (!shape) return;
  state.eyePatchSelectedNode = clamp(index, 0, shape.nodes.length - 1);
  renderSelectionOverlay();
  renderMarkPanel();
}

export function toggleEyePatchNodeSmooth() {
  const shape = getSelectedEyePatch();
  const node = getSelectedEyePatchNode(shape);
  if (!shape || !node) return;
  pushHistory();
  node.smooth = node.smooth === false;
  if (node.smooth) {
    const inLen = Math.hypot(node.hIn.x, node.hIn.y);
    const outLen = Math.hypot(node.hOut.x, node.hOut.y);
    if (outLen > 0.4) {
      const len = Math.max(4, inLen || outLen * 0.85);
      node.hIn = { x: (-node.hOut.x / outLen) * len, y: (-node.hOut.y / outLen) * len };
    } else if (inLen > 0.4) {
      const len = Math.max(4, outLen || inLen * 0.85);
      node.hOut = { x: (-node.hIn.x / inLen) * len, y: (-node.hIn.y / inLen) * len };
    } else {
      const n = shape.nodes;
      const idx = n.indexOf(node);
      const prev = n[(idx - 1 + n.length) % n.length];
      const next = n[(idx + 1) % n.length];
      const tx = (next.x - prev.x) / 6;
      const ty = (next.y - prev.y) / 6;
      node.hIn = { x: -tx, y: -ty };
      node.hOut = { x: tx, y: ty };
    }
  }
  renderEyePatch();
  renderSelectionOverlay();
  renderUI();
  showToast(`<b>眼周节点已切换为${node.smooth ? '平滑' : '尖角'}</b>`);
}

export function insertEyePatchNodeAfterSelected() {
  const shape = getSelectedEyePatch();
  if (!shape) return;
  pushHistory();
  const seg = state.eyePatchSelectedNode % shape.nodes.length;
  const newIndex = splitNodeSegment(shape, seg, 0.5);
  state.eyePatchSelectedNode = newIndex;
  renderEyePatch();
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已在眼周留白插入节点</b> <span class="mono">曲线形状保持不变</span>');
}

export function deleteSelectedEyePatchNode() {
  const shape = getSelectedEyePatch();
  const node = getSelectedEyePatchNode(shape);
  if (!shape || !node) return;
  if (shape.nodes.length <= 3) {
    showToast('<b>至少保留 3 个节点</b> <span class="mono">否则无法形成闭合轮廓</span>');
    return;
  }
  pushHistory();
  const removedAt = state.eyePatchSelectedNode;
  shape.nodes.splice(removedAt, 1);
  state.eyePatchSelectedNode = Math.min(removedAt, shape.nodes.length - 1);
  renderEyePatch();
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已删除眼周留白节点</b>');
}
