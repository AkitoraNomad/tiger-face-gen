/* ============================================================
   Reactive DOM & SVG rendering (stage, marks, overlays, panels)
   ============================================================ */

import {
  EYE_PATCH_FILL,
  EYE_TONES,
  GROUPS,
  GROUP_MAP,
  MOTIFS,
  PALETTES,
  PRESETS
} from './config.js';
import { $$, clamp, escapeHTML, pad2, round } from './utils.js';
import {
  buildFurEditableEdgePath,
  buildFurMaskPath,
  buildPath,
  getNodeType,
  isFurNodeCenterLocked,
  isFurNodePinned,
  markBounds
} from './geometry.js';
import {
  currentInkName,
  els,
  getAllMotifLabel,
  getEyeTone,
  getPalette,
  getPreset,
  getSelectedEyePatch,
  getSelectedEyePatchNode,
  getSelectedMark,
  getSelectedNode,
  groupStrokeCount,
  history,
  inkChoices,
  markCountSummary,
  marksInGroup,
  state,
  visibleMarks
} from './state.js';
import {
  buildDefs,
  buildOverLayer,
  buildUnderLayer,
  ensureLayerUrls,
  getFurMaskFill
} from './tiger-base.js';

let renderMarksTimer = null;
let toastTimer = null;
let faceRenderToken = 0;

export function updateBaseOpacityUI() {
  const op = clamp(state.baseOpacity, 0, 1);
  if (els.underLayer) els.underLayer.setAttribute('opacity', String(round(op, 2)));
  if (els.furLayer) els.furLayer.setAttribute('opacity', String(round(op, 2)));
  if (els.eyePatchLayer) els.eyePatchLayer.setAttribute('opacity', String(round(op, 2)));
  if (els.overLayer) els.overLayer.setAttribute('opacity', String(round(op, 2)));
  const slider = document.querySelector('#baseOpacitySlider');
  if (slider && document.activeElement !== slider) {
    slider.value = String(Math.round(op * 100));
  }
  const readout = document.querySelector('#baseOpacityVal');
  if (readout) readout.textContent = `${Math.round(op * 100)}%`;
}

export function renderEyePatch() {
  if (!els.eyePatchLayer) return;
  if (!state.eyePatch || state.eyePatch.visible === false) {
    els.eyePatchLayer.innerHTML = '';
    return;
  }
  const primary = state.eyePatch.shapes
    .map(
      s =>
        `<path class="eye-patch-path" data-eye-patch-id="${s.id}" data-side="right" d="${buildPath(s.nodes)}" fill="${EYE_PATCH_FILL}"/>`
    )
    .join('');
  const mirrored = state.eyePatch.shapes
    .filter(s => s.mirrored !== false)
    .map(
      s =>
        `<path class="eye-patch-path" data-eye-patch-id="${s.id}" data-side="mirror" d="${buildPath(s.nodes)}" fill="${EYE_PATCH_FILL}"/>`
    )
    .join('');
  els.eyePatchLayer.innerHTML = `
    <g class="eye-patch-right">${primary}</g>
    ${mirrored ? `<g class="eye-patch-mirror" transform="translate(640 0) scale(-1 1)">${mirrored}</g>` : ''}
  `;
}

export function updateEyePatchDom(shape) {
  if (!els.eyePatchLayer || !shape) return;
  const d = buildPath(shape.nodes);
  const paths = $$(`.eye-patch-path[data-eye-patch-id="${shape.id}"]`, els.eyePatchLayer);
  if (!paths.length) {
    renderEyePatch();
    return;
  }
  paths.forEach(p => p.setAttribute('d', d));
}

export function renderFurMask() {
  if (!els.furLayer) return;
  if (!state.furMask || state.furMask.visible === false) {
    els.furLayer.innerHTML = '';
    return;
  }
  const d = buildFurMaskPath(state.furMask);
  const fill = getFurMaskFill(state.paletteId);
  els.furLayer.innerHTML = `<path id="furMaskPath" class="fur-mask-path" d="${d}" fill="${fill}"/>`;
}

export function updateFurMaskDom() {
  if (!els.furLayer) return;
  const path = els.furLayer.querySelector('#furMaskPath');
  if (!path) {
    renderFurMask();
    return;
  }
  path.setAttribute('d', buildFurMaskPath(state.furMask));
  path.setAttribute('fill', getFurMaskFill(state.paletteId));
}

export function renderStaticFace() {
  const paletteId = state.paletteId;
  const eyeTone = state.eyeTone;
  const token = ++faceRenderToken;

  els.svgDefs.innerHTML = buildDefs();
  els.underLayer.innerHTML = buildUnderLayer(paletteId, eyeTone);
  els.overLayer.innerHTML = buildOverLayer(paletteId, eyeTone);
  updateBaseOpacityUI();
  if (els.faceDesc) {
    els.faceDesc.textContent = `虎兽人面纹画布，${getPreset().name}毛色，${state.mirrorMode ? '镜面对称开启' : '自由单侧模式'}。`;
  }

  ensureLayerUrls(paletteId, eyeTone)
    .then(({ baseUrl, overUrl }) => {
      if (token !== faceRenderToken) return;
      const baseImg = els.underLayer.querySelector('#tm-tiger-base');
      const overImg = els.overLayer.querySelector('#tm-tiger-over');
      if (baseImg && baseImg.getAttribute('href') !== baseUrl) baseImg.setAttribute('href', baseUrl);
      if (overImg && overImg.getAttribute('href') !== overUrl) overImg.setAttribute('href', overUrl);
    })
    .catch(err => console.error(err));
}

export function renderPresetList() {
  els.presetList.innerHTML = PRESETS.map(p => {
    const pal = PALETTES[p.paletteId] || PALETTES.bengal;
    return `
      <button class="preset-pill" type="button" data-preset="${p.id}" aria-pressed="false" title="${p.name} · ${p.tagline}">
        <span class="preset-swatch" style="background:${pal.fur}"></span>
        <span>${p.name}</span>
      </button>
    `;
  }).join('');
}

export function renderPresetActive() {
  $$('.preset-pill', els.presetList).forEach(pill => {
    const active = pill.dataset.preset === state.presetId;
    pill.classList.toggle('active', active);
    pill.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

export function renderMarks({ animate = false } = {}) {
  const visible = visibleMarks();
  const primaryPaths = visible
    .map(m => {
      const d = buildPath(m.nodes);
      return `<path class="mark-path" data-mark-id="${m.id}" data-side="right" d="${d}" fill="${state.ink}" stroke="${state.ink}" stroke-width=".3" stroke-linejoin="round"/>`;
    })
    .join('');
  const mirroredPaths = visible
    .filter(m => m.mirrored !== false)
    .map(m => {
      const d = buildPath(m.nodes);
      return `<path class="mark-path" data-mark-id="${m.id}" data-side="mirror" d="${d}" fill="${state.ink}" stroke="${state.ink}" stroke-width=".3" stroke-linejoin="round"/>`;
    })
    .join('');

  els.markLayer.innerHTML = `
    <g class="marks-right">${primaryPaths}</g>
    ${mirroredPaths ? `<g class="marks-mirror" transform="translate(640 0) scale(-1 1)">${mirroredPaths}</g>` : ''}
  `;
  if (animate) {
    els.markClipWrap.classList.remove('marking-fresh');
    void els.markClipWrap.getBoundingClientRect();
    els.markClipWrap.classList.add('marking-fresh');
    window.clearTimeout(renderMarksTimer);
    renderMarksTimer = window.setTimeout(
      () => els.markClipWrap.classList.remove('marking-fresh'),
      460
    );
  }
}

export function updateMarkPathDom(mark) {
  const d = buildPath(mark.nodes);
  $$(`.mark-path[data-mark-id="${mark.id}"]`, els.faceSvg).forEach(path =>
    path.setAttribute('d', d)
  );
}

function renderNodeMarker(n, { selected, dotR, selDotR, extraClass = '' }) {
  const type = getNodeType(n);
  const r = selected ? selDotR : dotR;
  const cls = `node-dot${extraClass ? ' ' + extraClass : ''}${selected ? ' selected' : ''}${type === 'corner' ? ' corner' : type === 'straight' ? ' straight' : ''}`;
  if (type === 'straight') {
    const s = round(r * 1.75, 2);
    const half = round(s * 0.5, 2);
    return `<rect class="${cls}" x="${round(n.x - half)}" y="${round(n.y - half)}" width="${s}" height="${s}" rx="${round(r * 0.25, 2)}" transform="rotate(45 ${round(n.x)} ${round(n.y)})"/>`;
  }
  return `<circle class="${cls}" cx="${round(n.x)}" cy="${round(n.y)}" r="${r}"/>`;
}

function overlaySide(mark, mirror, { kind = 'mark' } = {}) {
  const d = buildPath(mark.nodes);
  const isEyePatch = kind === 'eye-patch';
  const idAttr = isEyePatch ? `data-eye-patch-id="${mark.id}"` : `data-mark-id="${mark.id}"`;
  const selectedNodeIndex = isEyePatch ? state.eyePatchSelectedNode : state.selectedNode;
  const node = mark.nodes[selectedNodeIndex] || mark.nodes[0];
  const side = mirror ? 'mirror' : 'right';
  const hitMarkup = [];
  const visualMarkup = [];
  const handleMarkup = [];
  const invZoom = 1 / Math.max(0.65, state.zoom);
  const dotR = round(3.9 * invZoom, 2);
  const selDotR = round(5.2 * invZoom, 2);
  const nodeHitR = round(18 * invZoom, 2);
  const handleDotR = round(3.8 * invZoom, 2);
  const handleHitR = round(16 * invZoom, 2);

  visualMarkup.push(
    `<path class="mark-selected-fill${isEyePatch ? ' ep-selected-fill' : ''}" ${idAttr} data-side="${side}" d="${d}"/>`
  );
  visualMarkup.push(`<path class="mark-halo" d="${d}"/>`);
  visualMarkup.push(`<path class="mark-selected" d="${d}"/>`);

  for (let i = 0; i < mark.nodes.length; i++) {
    const n = mark.nodes[i];
    const selected = i === selectedNodeIndex;
    visualMarkup.push(renderNodeMarker(n, { selected, dotR, selDotR }));
    hitMarkup.push(
      `<circle class="node-hit" ${idAttr} data-node="${i}" data-side="${side}" cx="${round(n.x)}" cy="${round(n.y)}" r="${nodeHitR}"${selected ? ' data-selected="1"' : ''}><title>节点 ${pad2(i + 1)}</title></circle>`
    );
  }

  if (node && getNodeType(node) !== 'straight') {
    const hy = (dx, dy) => ({ x: node.x + dx, y: node.y + dy });
    const hIn = hy(node.hIn.x, node.hIn.y);
    const hOut = hy(node.hOut.x, node.hOut.y);
    const inLen = Math.hypot(node.hIn.x, node.hIn.y);
    const outLen = Math.hypot(node.hOut.x, node.hOut.y);
    if (inLen > 0.15) {
      handleMarkup.push(
        `<line class="node-handle-line" x1="${round(node.x)}" y1="${round(node.y)}" x2="${round(hIn.x)}" y2="${round(hIn.y)}"/>`
      );
      handleMarkup.push(
        `<circle class="handle-dot" cx="${round(hIn.x)}" cy="${round(hIn.y)}" r="${handleDotR}"/>`
      );
      hitMarkup.push(
        `<circle class="handle-hit" ${idAttr} data-node="${selectedNodeIndex}" data-handle="in" data-side="${side}" cx="${round(hIn.x)}" cy="${round(hIn.y)}" r="${handleHitR}"><title>入切线</title></circle>`
      );
    }
    if (outLen > 0.15) {
      handleMarkup.push(
        `<line class="node-handle-line" x1="${round(node.x)}" y1="${round(node.y)}" x2="${round(hOut.x)}" y2="${round(hOut.y)}"/>`
      );
      handleMarkup.push(
        `<circle class="handle-dot" cx="${round(hOut.x)}" cy="${round(hOut.y)}" r="${handleDotR}"/>`
      );
      hitMarkup.push(
        `<circle class="handle-hit" ${idAttr} data-node="${selectedNodeIndex}" data-handle="out" data-side="${side}" cx="${round(hOut.x)}" cy="${round(hOut.y)}" r="${handleHitR}"><title>出切线</title></circle>`
      );
    }
  }

  const bounds = markBounds(mark.nodes);
  const pad = 12 * invZoom;
  const bx0 = bounds.minX - pad;
  const by0 = bounds.minY - pad;
  const bx1 = bounds.maxX + pad;
  const by1 = bounds.maxY + pad;
  const bw = bx1 - bx0;
  const bh = by1 - by0;
  const rotY = by0 - 22 * invZoom;
  const gizmoScale = round(invZoom, 4);

  const transformMarkup = `
    <rect class="transform-box" x="${round(bx0)}" y="${round(by0)}" width="${round(bw)}" height="${round(bh)}" rx="${round(3 * invZoom, 2)}"/>
    <line class="transform-stem" x1="${round(bounds.cx)}" y1="${round(by0)}" x2="${round(bounds.cx)}" y2="${round(rotY + 10 * invZoom)}"/>
    <g class="transform-pivot" transform="translate(${round(bounds.cx)} ${round(bounds.cy)}) scale(${gizmoScale})">
      <line x1="-3.5" y1="0" x2="3.5" y2="0"/>
      <line x1="0" y1="-3.5" x2="0" y2="3.5"/>
    </g>
    <g class="transform-btn transform-rotate-btn" ${idAttr} data-side="${side}" data-transform="rotate" transform="translate(${round(bounds.cx)} ${round(rotY)}) scale(${gizmoScale})">
      <circle class="transform-btn-hit" cx="0" cy="0" r="17"><title>拖拽旋转（按住 Shift 15° 吸附）</title></circle>
      <circle class="transform-btn-bg" cx="0" cy="0" r="10.5"/>
      <path class="transform-btn-icon" d="M3.9 -1.5A4.2 4.2 0 1 0 3.3 2.7M3.9 -4.5v3.2H.7"/>
    </g>
    <g class="transform-btn transform-scale-btn" ${idAttr} data-side="${side}" data-transform="scale" transform="translate(${round(bx1)} ${round(by1)}) scale(${gizmoScale})">
      <circle class="transform-btn-hit" cx="0" cy="0" r="17"><title>拖拽缩放（按住 Alt 自由宽高缩放）</title></circle>
      <circle class="transform-btn-bg" cx="0" cy="0" r="10.5"/>
      <path class="transform-btn-icon" d="M-3.8 -3.8L3.8 3.8M-3.8 -.4v-3.4h3.4M3.8 .4v3.4H.4"/>
    </g>
  `;

  const content = `${visualMarkup.join('')}${handleMarkup.join('')}${hitMarkup.join('')}${transformMarkup}`;
  return mirror
    ? `<g transform="translate(640 0) scale(-1 1)">${content}</g>`
    : `<g>${content}</g>`;
}

function furOverlaySide(furMask, mirror) {
  const nodes = furMask.nodes;
  const side = mirror ? 'mirror' : 'right';
  const d = buildFurEditableEdgePath(nodes);
  const selectedIndex = state.furMaskSelectedNode;
  const invZoom = 1 / Math.max(0.65, state.zoom);
  const dotR = round(3.9 * invZoom, 2);
  const selDotR = round(5.2 * invZoom, 2);
  const pinR = round(3.8 * invZoom, 2);
  const nodeHitR = round(16 * invZoom, 2);
  const handleDotR = round(3.8 * invZoom, 2);
  const handleHitR = round(15 * invZoom, 2);
  const edgeHitW = round(14 * invZoom, 2);

  const visualMarkup = [
    `<path class="fur-edge-halo" d="${d}"/>`,
    `<path class="fur-edge-selected" d="${d}"/>`,
    `<path class="fur-edge-hit" data-side="${side}" d="${d}" stroke-width="${edgeHitW}"/>`
  ];
  const handleMarkup = [];
  const hitMarkup = [];

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const pinned = isFurNodePinned(furMask, i);
    const centerLocked = isFurNodeCenterLocked(furMask, i);
    if (pinned) {
      // Fixed upper temple anchor connected to the crown (non-editable)
      visualMarkup.push(
        `<rect class="fur-node-pinned" x="${round(n.x - pinR)}" y="${round(n.y - pinR)}" width="${round(pinR * 2)}" height="${round(pinR * 2)}" rx="${round(1 * invZoom, 2)}"/>`
      );
      continue;
    }
    // Avoid duplicating center-seam node hit target on mirror side
    if (mirror && centerLocked) continue;

    const selected = i === selectedIndex;
    visualMarkup.push(
      renderNodeMarker(n, {
        selected,
        dotR,
        selDotR,
        extraClass: `fur-node-dot${centerLocked ? ' center-locked' : ''}`
      })
    );
    hitMarkup.push(
      `<circle class="node-hit fur-node-hit" data-fur-node="${i}" data-side="${side}" cx="${round(n.x)}" cy="${round(n.y)}" r="${nodeHitR}"${selected ? ' data-selected="1"' : ''}><title>${centerLocked ? '中轴底部节点（可上下拖拽）' : `毛发边缘节点 ${pad2(i)}`}</title></circle>`
    );
  }

  const node = nodes[selectedIndex];
  if (node && !isFurNodePinned(furMask, selectedIndex) && getNodeType(node) !== 'straight') {
    const centerLocked = isFurNodeCenterLocked(furMask, selectedIndex);
    const hy = (dx, dy) => ({ x: node.x + dx, y: node.y + dy });
    const hIn = hy(node.hIn.x, node.hIn.y);
    const hOut = hy(node.hOut.x, node.hOut.y);
    if (Math.hypot(node.hIn.x, node.hIn.y) > 0.15) {
      handleMarkup.push(
        `<line class="node-handle-line" x1="${round(node.x)}" y1="${round(node.y)}" x2="${round(hIn.x)}" y2="${round(hIn.y)}"/>`
      );
      handleMarkup.push(
        `<circle class="handle-dot" cx="${round(hIn.x)}" cy="${round(hIn.y)}" r="${handleDotR}"/>`
      );
      hitMarkup.push(
        `<circle class="handle-hit fur-handle-hit" data-fur-node="${selectedIndex}" data-handle="in" data-side="${side}" cx="${round(hIn.x)}" cy="${round(hIn.y)}" r="${handleHitR}"><title>入切线</title></circle>`
      );
    }
    if (!centerLocked && Math.hypot(node.hOut.x, node.hOut.y) > 0.15) {
      handleMarkup.push(
        `<line class="node-handle-line" x1="${round(node.x)}" y1="${round(node.y)}" x2="${round(hOut.x)}" y2="${round(hOut.y)}"/>`
      );
      handleMarkup.push(
        `<circle class="handle-dot" cx="${round(hOut.x)}" cy="${round(hOut.y)}" r="${handleDotR}"/>`
      );
      hitMarkup.push(
        `<circle class="handle-hit fur-handle-hit" data-fur-node="${selectedIndex}" data-handle="out" data-side="${side}" cx="${round(hOut.x)}" cy="${round(hOut.y)}" r="${handleHitR}"><title>出切线</title></circle>`
      );
    }
  }

  const content = `${visualMarkup.join('')}${handleMarkup.join('')}${hitMarkup.join('')}`;
  return mirror
    ? `<g transform="translate(640 0) scale(-1 1)">${content}</g>`
    : `<g>${content}</g>`;
}

export function renderSelectionOverlay() {
  if (state.furMaskSelected && state.furMask?.visible !== false && state.tool === 'select') {
    const nodes = state.furMask.nodes;
    const maxEditable = state.furMask.mirrored !== false ? nodes.length - 1 : nodes.length - 2;
    state.furMaskSelectedNode = clamp(state.furMaskSelectedNode, 1, Math.max(1, maxEditable));
    const mirrorMarkup =
      state.furMask.mirrored !== false ? furOverlaySide(state.furMask, true) : '';
    els.interactionLayer.innerHTML = furOverlaySide(state.furMask, false) + mirrorMarkup;
    $$('.mark-path', els.faceSvg).forEach(p => p.classList.add('mark-dim'));
    return;
  }

  const eyePatchShape = getSelectedEyePatch();
  if (eyePatchShape && state.eyePatch?.visible !== false && state.tool === 'select') {
    state.eyePatchSelectedNode = clamp(state.eyePatchSelectedNode, 0, eyePatchShape.nodes.length - 1);
    const mirrorMarkup =
      eyePatchShape.mirrored !== false
        ? overlaySide(eyePatchShape, true, { kind: 'eye-patch' })
        : '';
    els.interactionLayer.innerHTML =
      overlaySide(eyePatchShape, false, { kind: 'eye-patch' }) + mirrorMarkup;
    $$('.mark-path', els.faceSvg).forEach(p => p.classList.add('mark-dim'));
    return;
  }

  const mark = getSelectedMark();
  if (!mark || state.hiddenGroups.includes(mark.groupId) || state.tool !== 'select') {
    els.interactionLayer.innerHTML = '';
    $$('.mark-path', els.faceSvg).forEach(p => p.classList.remove('mark-dim'));
    return;
  }
  state.selectedNode = clamp(state.selectedNode, 0, mark.nodes.length - 1);
  const mirrorMarkup = mark.mirrored !== false ? overlaySide(mark, true) : '';
  els.interactionLayer.innerHTML = overlaySide(mark, false) + mirrorMarkup;
  $$('.mark-path', els.faceSvg).forEach(p => {
    p.classList.toggle('mark-dim', p.dataset.markId !== mark.id);
  });
}

export function renderHeaderStats() {
  const preset = getPreset();
  const counts = markCountSummary();
  if (els.stagePresetName) els.stagePresetName.textContent = preset.name;
  if (els.stageSpecimenSub) {
    els.stageSpecimenSub.textContent =
      counts.shapes === 0
        ? '空白画布 · 选用左侧工具开始绘制'
        : `${getAllMotifLabel()}额纹 · ${state.mirrorMode ? '镜面对称' : '自由单侧'}`;
  }
  if (els.metricMarks) els.metricMarks.textContent = counts.strokes;
  if (els.seedChipText) els.seedChipText.textContent = `#${state.seed.toUpperCase()}`;
  els.faceSvg.setAttribute(
    'aria-label',
    `${preset.name}虎兽人面纹，${counts.strokes} 笔`
  );
  document.title = `${preset.name} · 虎兽人面纹工坊`;
  renderPresetActive();
}

export function renderConstraintChips() {
  const preset = getPreset();
  const locked = state.lockedGroups.length;
  const chips = [];
  chips.push(
    state.mirrorMode
      ? `<span class="chip locked"><span class="dot"></span>镜面对称</span>`
      : `<span class="chip off">单侧自由绘制</span>`
  );
  if (state.constrained) {
    chips.push(`<span class="chip">${getAllMotifLabel()}额纹</span>`);
    const range = preset.ranges.cheek || [2, 4];
    chips.push(`<span class="chip">颊纹 ${range[0]}–${range[1]}</span>`);
  } else {
    chips.push(`<span class="chip off">自由变异</span>`);
  }
  if (locked) chips.push(`<span class="chip">已锁 ${locked} 区</span>`);
  els.constraintChips.innerHTML = chips.join('');
  els.constraintNote.textContent = state.constrained
    ? '随机时保持当前毛色、额纹母题与预设疏密区间；已锁定部位不会替换。'
    : '自由变异将随机重掷母题与疏密，仍保留毛色、墨色及已锁定部位。';
  els.seedHint.textContent = locked ? `锁定 ${locked} 区` : state.constrained ? '可复现' : '自由';
}

export function syncSeedUI(force = false) {
  if (force || document.activeElement !== els.seedInput) {
    els.seedInput.value = state.seed.toUpperCase();
  }
}

export function updateAxisUI() {
  els.axisToggleBtn.classList.toggle('is-active', state.showAxis);
  els.axisToggleBtn.setAttribute('aria-pressed', state.showAxis ? 'true' : 'false');
  els.symGuide.classList.toggle('visible', state.showAxis);
}

export function updateMirrorUI() {
  if (els.mirrorToggleBtn) {
    els.mirrorToggleBtn.classList.toggle('is-on', state.mirrorMode);
    els.mirrorToggleBtn.setAttribute('aria-pressed', state.mirrorMode ? 'true' : 'false');
  }
  if (els.mirrorStateText) {
    els.mirrorStateText.textContent = state.mirrorMode ? '开' : '关';
  }
}

export function updateToolUI() {
  if (els.artboard) els.artboard.dataset.tool = state.tool;
  if (els.toolButtons) {
    els.toolButtons.forEach(btn => {
      const active = btn.dataset.tool === state.tool;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }
  renderToolOptions();
}

export function renderToolOptions(penAnchorCount = 0) {
  if (!els.toolOptionsBar) return;
  if (state.tool === 'select') {
    els.toolOptionsBar.hidden = true;
    els.toolOptionsBar.innerHTML = '';
    return;
  }

  const zoneOptions = [
    `<option value="auto"${state.drawZone === 'auto' ? ' selected' : ''}>自动归类部位</option>`,
    ...GROUPS.map(
      g => `<option value="${g.id}"${state.drawZone === g.id ? ' selected' : ''}>${g.name}</option>`
    )
  ].join('');
  const zoneSelect = `
    <span class="tool-opt-group">
      <span class="tool-opt-label">图层</span>
      <select class="opt-select" data-tool-opt="zone" aria-label="绘制归属图层">${zoneOptions}</select>
    </span>
  `;

  if (state.tool === 'brush') {
    els.toolOptionsBar.hidden = false;
    els.toolOptionsBar.innerHTML = `
      <span class="tool-opt-group">
        <span class="tool-opt-label">粗细</span>
        <input class="tool-opt-range" type="range" min="4" max="30" step="1" value="${state.brushSize}" data-tool-opt="brushSize" aria-label="画笔粗细" />
        <span class="tool-opt-val" id="brushSizeVal">${state.brushSize}px</span>
      </span>
      <span class="tool-sep"></span>
      <span class="tool-opt-group">
        <button type="button" class="opt-pill${state.brushCap === 'taper-both' ? ' active' : ''}" data-brush-cap="taper-both">双尖刃</button>
        <button type="button" class="opt-pill${state.brushCap === 'taper-end' ? ' active' : ''}" data-brush-cap="taper-end">单尖笔</button>
        <button type="button" class="opt-pill${state.brushCap === 'round' ? ' active' : ''}" data-brush-cap="round">圆头</button>
      </span>
      <span class="tool-sep"></span>
      ${zoneSelect}
    `;
    return;
  }

  if (state.tool === 'pen') {
    els.toolOptionsBar.hidden = false;
    els.toolOptionsBar.innerHTML = `
      <span class="tool-opt-label">${
        penAnchorCount === 0
          ? '点击放置锚点 · 拖拽拉出贝塞尔手柄'
          : `已放置 ${penAnchorCount} 点 · 点起点或 Enter 闭合 · Backspace 退点`
      }</span>
      ${
        penAnchorCount >= 3
          ? `<button type="button" class="opt-pill primary" data-pen-action="finish">闭合路径</button>`
          : ''
      }
      ${
        penAnchorCount > 0
          ? `<button type="button" class="opt-pill" data-pen-action="cancel">取消</button>`
          : ''
      }
      <span class="tool-sep"></span>
      ${zoneSelect}
    `;
    return;
  }

  if (state.tool === 'shape') {
    els.toolOptionsBar.hidden = false;
    els.toolOptionsBar.innerHTML = `
      <span class="tool-opt-group">
        <button type="button" class="opt-pill${state.shapeKind === 'diamond' ? ' active' : ''}" data-shape-kind="diamond">菱形</button>
        <button type="button" class="opt-pill${state.shapeKind === 'crescent' ? ' active' : ''}" data-shape-kind="crescent">弧刃</button>
        <button type="button" class="opt-pill${state.shapeKind === 'oval' ? ' active' : ''}" data-shape-kind="oval">椭圆</button>
      </span>
      <span class="tool-sep"></span>
      ${zoneSelect}
    `;
  }
}

export function updateHistoryUI() {
  els.undoBtn.disabled = history.past.length === 0;
  els.redoBtn.disabled = history.future.length === 0;
}

export function updateViewportTransform() {
  const z = clamp(state.zoom, 0.5, 10);
  if (els.faceSvg) {
    const vw = 640 / z;
    const vh = 800 / z;
    const vx = 320 - vw * 0.5 - state.panX;
    const vy = 400 - vh * 0.5 - state.panY;
    els.faceSvg.setAttribute(
      'viewBox',
      `${round(vx, 3)} ${round(vy, 3)} ${round(vw, 3)} ${round(vh, 3)}`
    );
  }
  if (els.zoomResetBtn) {
    els.zoomResetBtn.textContent = `${Math.round(z * 100)}%`;
  }
  if (els.resetViewBtn) {
    const dirty =
      Math.abs(z - 1) > 0.01 ||
      Math.abs(state.panX) > 0.5 ||
      Math.abs(state.panY) > 0.5;
    els.resetViewBtn.classList.toggle('is-dirty', dirty);
  }
}

export function updateCanvasBgUI() {
  if (els.artboard) els.artboard.dataset.bg = state.canvasBg;
  if (els.bgButtons) {
    els.bgButtons.forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.canvasBg === state.canvasBg);
    });
  }
}

function nodePillClass(n, selected) {
  const t = getNodeType(n);
  return `node-pill${selected ? ' active' : ''}${t === 'corner' ? ' corner' : t === 'straight' ? ' straight' : ''}`;
}

function nodeTypeBarHTML(actionName, currentType) {
  return `
    <div class="node-type-bar" role="group" aria-label="节点连接类型">
      <button type="button" class="node-type-btn${currentType === 'smooth' ? ' active is-smooth' : ''}" data-action="${actionName}" data-node-type="smooth" aria-pressed="${currentType === 'smooth'}" title="曲线点：两侧切线保持共线平滑">曲线点</button>
      <button type="button" class="node-type-btn${currentType === 'corner' ? ' active is-corner' : ''}" data-action="${actionName}" data-node-type="corner" aria-pressed="${currentType === 'corner'}" title="尖角点：两侧切线手柄可独立拖拽">尖角点</button>
      <button type="button" class="node-type-btn${currentType === 'straight' ? ' active is-straight' : ''}" data-action="${actionName}" data-node-type="straight" aria-pressed="${currentType === 'straight'}" title="直线点：无曲线手柄，直线连接">直线点</button>
    </div>
  `;
}

function nodeStripHTML(mark) {
  const selected = state.selectedNode;
  return mark.nodes
    .map(
      (n, i) => `
    <button type="button" class="${nodePillClass(n, i === selected)}" data-action="select-node" data-node="${i}" aria-label="选择节点 ${i + 1}" aria-pressed="${i === selected}">${pad2(i + 1)}</button>
  `
    )
    .join('');
}

function zoneSectionHTML() {
  const fur = state.furMask;
  const furHidden = fur?.visible === false;
  const furActive = state.furMaskSelected;
  const furFill = getFurMaskFill(state.paletteId);
  const furEditableCount = fur
    ? Math.max(0, fur.nodes.length - (fur.mirrored !== false ? 1 : 2))
    : 0;

  const ep = state.eyePatch;
  const epHidden = ep?.visible === false;
  const epActive = Boolean(getSelectedEyePatch());
  const epNodeCount = ep?.shapes?.[0]?.nodes?.length || 0;
  const epMirrored = ep?.shapes?.length === 1 && ep.shapes[0].mirrored !== false;

  return `
    <div class="inspector-section">
      <div class="inspector-heading">
        <h3>面纹与毛发图层</h3>
        <span class="side-note">${markCountSummary().zones} / ${GROUPS.length} 可见</span>
      </div>
      <div class="zone-list">
        ${GROUPS.map(g => {
          const strokes = groupStrokeCount(g.id);
          const hidden = state.hiddenGroups.includes(g.id);
          const locked = state.lockedGroups.includes(g.id);
          const active = !furActive && !epActive && getSelectedMark()?.groupId === g.id;
          return `<div class="zone-row${hidden ? ' hidden-zone' : ''}${locked ? ' locked-zone' : ''}${active ? ' active' : ''}">
            <button type="button" class="zone-main" data-action="select-group" data-group="${g.id}" title="选中${g.name}">
              <span class="zone-color" style="background:${state.ink}"></span>
              <span class="zone-label"><b>${g.name}</b><span>${strokes} 笔${hidden ? ' · 隐藏' : ''}${locked ? ' · 锁定' : ''}</span></span>
            </button>
            <span class="zone-actions">
              <button type="button" class="icon-btn" data-action="add-mark" data-group="${g.id}" title="在${g.name}新增一道笔触" aria-label="新增${g.name}"><svg class="i" aria-hidden="true"><use href="#i-plus"/></svg></button>
              <button type="button" class="icon-btn${hidden ? ' is-hidden' : ''}" data-action="toggle-hidden" data-group="${g.id}" title="${hidden ? '显示' : '隐藏'}${g.name}" aria-label="${hidden ? '显示' : '隐藏'}${g.name}"><svg class="i" aria-hidden="true"><use href="#i-eye${hidden ? '-off' : ''}"/></svg></button>
              <button type="button" class="icon-btn${locked ? ' is-locked' : ''}" data-action="toggle-lock" data-group="${g.id}" title="${locked ? '解锁' : '锁定'}${g.name}（随机时保留）" aria-label="${locked ? '解锁' : '锁定'}${g.name}"><svg class="i" aria-hidden="true"><use href="#i-${locked ? 'lock' : 'unlock'}"/></svg></button>
            </span>
          </div>`;
        }).join('')}
        <div class="zone-divider"><span>面部底毛与留白</span></div>
        <div class="zone-row fur-zone-row${furHidden ? ' hidden-zone' : ''}${furActive ? ' active' : ''}">
          <button type="button" class="zone-main" data-action="select-fur-mask" title="编辑面部深色毛发的侧边与底部边缘">
            <span class="zone-color" style="background:${furFill}"></span>
            <span class="zone-label"><b>面部底毛</b><span>${furEditableCount} 可调点 · 上部固定${furHidden ? ' · 隐藏' : ''}</span></span>
          </button>
          <span class="zone-actions">
            <button type="button" class="icon-btn" data-action="reset-fur-mask" title="恢复默认面部毛发形状" aria-label="恢复默认面部毛发形状"><svg class="i" aria-hidden="true"><use href="#i-reset"/></svg></button>
            <button type="button" class="icon-btn${furHidden ? ' is-hidden' : ''}" data-action="toggle-fur-hidden" title="${furHidden ? '显示' : '隐藏'}面部底毛" aria-label="${furHidden ? '显示' : '隐藏'}面部底毛"><svg class="i" aria-hidden="true"><use href="#i-eye${furHidden ? '-off' : ''}"/></svg></button>
          </span>
        </div>
        <div class="zone-row ep-zone-row${epHidden ? ' hidden-zone' : ''}${epActive ? ' active' : ''}">
          <button type="button" class="zone-main" data-action="select-eye-patch" title="编辑眼周留白形状与节点">
            <span class="zone-color" style="background:${EYE_PATCH_FILL}"></span>
            <span class="zone-label"><b>眼周留白</b><span>${epNodeCount} 节点 · ${epMirrored ? '双侧镜像' : '单侧独立'}${epHidden ? ' · 隐藏' : ''}</span></span>
          </button>
          <span class="zone-actions">
            <button type="button" class="icon-btn" data-action="reset-eye-patch" title="恢复默认眼周留白形状" aria-label="恢复默认眼周留白形状"><svg class="i" aria-hidden="true"><use href="#i-reset"/></svg></button>
            <button type="button" class="icon-btn${epHidden ? ' is-hidden' : ''}" data-action="toggle-eye-patch-hidden" title="${epHidden ? '显示' : '隐藏'}眼周留白" aria-label="${epHidden ? '显示' : '隐藏'}眼周留白"><svg class="i" aria-hidden="true"><use href="#i-eye${epHidden ? '-off' : ''}"/></svg></button>
          </span>
        </div>
      </div>
    </div>
  `;
}

function furMaskPanelHTML() {
  const fur = state.furMask;
  const nodes = fur.nodes;
  const isMirrored = fur.mirrored !== false;
  const editableIndices = [];
  for (let i = 0; i < nodes.length; i++) {
    if (!isFurNodePinned(fur, i)) editableIndices.push(i);
  }
  const selIdx = clamp(
    state.furMaskSelectedNode,
    editableIndices[0] ?? 1,
    editableIndices[editableIndices.length - 1] ?? 1
  );
  const node = nodes[selIdx];
  const nodeType = getNodeType(node);
  const centerLocked = isFurNodeCenterLocked(fur, selIdx);
  const canDelete = editableIndices.length > 2 && !centerLocked;

  const strip = editableIndices
    .map((idx, order) => {
      const n = nodes[idx];
      const active = idx === selIdx;
      return `<button type="button" class="${nodePillClass(n, active)}" data-action="select-fur-node" data-node="${idx}" aria-label="选择毛发边缘节点 ${order + 1}" aria-pressed="${active}">${pad2(order + 1)}</button>`;
    })
    .join('');

  const posInList = Math.max(0, editableIndices.indexOf(selIdx)) + 1;

  return `
    <div class="selection-card fur-selection-card">
      <div class="selection-top">
        <div class="selection-title">
          <span class="zone-index fur-badge">FUR</span>
          <div>
            <h4>面部底毛 · 边缘编辑</h4>
            <p>${editableIndices.length} 可调点 · 上部固定连接头顶</p>
          </div>
        </div>
        <div class="selection-actions">
          <button type="button" class="icon-btn" data-action="reset-fur-mask" title="恢复默认毛发形状" aria-label="恢复默认毛发形状"><svg class="i" aria-hidden="true"><use href="#i-reset"/></svg></button>
        </div>
      </div>

      <div class="selection-props">
        <button type="button" class="prop-pill-btn${isMirrored ? ' active' : ''}" data-action="toggle-fur-mirror" title="切换毛发边缘是否双侧镜像编辑">
          <svg class="i" aria-hidden="true"><use href="#i-mirror"/></svg>
          <span>${isMirrored ? '双侧镜像' : '单侧独立'}</span>
        </button>
        <span class="badge-muted">禁用缩放 / 旋转</span>
      </div>

      <div class="node-toolbar-head">
        <span>边缘点 ${pad2(posInList)} / ${pad2(editableIndices.length)}${centerLocked ? ' · 中轴' : ''}</span>
        <span class="coord">X ${node ? round(node.x, 1).toFixed(1) : '—'} · Y ${node ? round(node.y, 1).toFixed(1) : '—'}</span>
      </div>
      <div class="node-strip">${strip}</div>
      ${nodeTypeBarHTML('set-fur-node-type', nodeType)}
      <div class="node-actions node-actions-2">
        <button type="button" class="mini-action" data-action="insert-fur-node" title="在当前边缘节点后插入新点"><svg class="i" aria-hidden="true"><use href="#i-plus"/></svg>加点</button>
        <button type="button" class="mini-action danger" data-action="delete-fur-node" ${canDelete ? '' : 'disabled'} title="删除当前边缘节点"><svg class="i" aria-hidden="true"><use href="#i-minus"/></svg>删点</button>
      </div>
      <p class="hint-text">上部固定连接头顶；拖拽侧边与底部节点/切线手柄可修改毛发轮廓，双击边缘可加点（不可缩放或旋转）。</p>
    </div>
  `;
}

function selectionPanelHTML(mark) {
  if (!mark) {
    return `
      <div class="empty-selection">
        <span class="mark-glyph"><svg class="i" aria-hidden="true"><use href="#i-curve"/></svg></span>
        <div>
          <h4>绘制或点选面纹</h4>
          <p>用画布左侧 <b>画笔 (B)</b> / <b>钢笔 (P)</b> / <b>形状 (U)</b> 新建矢量面纹，或点击顶栏<b>新建空白</b>从零创作；右上角可随时切换<b>镜面对称 (M)</b>。</p>
        </div>
      </div>
    `;
  }
  const group = GROUP_MAP[mark.groupId] || GROUPS[2];
  const groupMarks = marksInGroup(mark.groupId);
  const ordinal = groupMarks.findIndex(m => m.id === mark.id) + 1;
  const node = getSelectedNode(mark);
  const nodeCount = mark.nodes.length;
  const nodeType = getNodeType(node);
  const isMirrored = mark.mirrored !== false;
  const groupOptions = GROUPS.map(
    g => `<option value="${g.id}"${g.id === mark.groupId ? ' selected' : ''}>${g.name}</option>`
  ).join('');

  return `
    <div class="selection-card">
      <div class="selection-top">
        <div class="selection-title">
          <span class="zone-index">${group.code}</span>
          <div>
            <h4>${group.name} #${pad2(ordinal)}</h4>
            <p>${nodeCount} 节点 · ${isMirrored ? '双侧镜像' : '单侧独立'}</p>
          </div>
        </div>
        <div class="selection-actions">
          <button type="button" class="icon-btn" data-action="duplicate-mark" title="复制笔触" aria-label="复制笔触"><svg class="i" aria-hidden="true"><use href="#i-duplicate"/></svg></button>
          <button type="button" class="icon-btn danger" data-action="delete-mark" title="删除笔触 (Del)" aria-label="删除笔触"><svg class="i" aria-hidden="true"><use href="#i-trash"/></svg></button>
        </div>
      </div>

      <div class="selection-props">
        <button type="button" class="prop-pill-btn${isMirrored ? ' active' : ''}" data-action="toggle-mark-mirror" title="切换该笔触是否双侧镜像">
          <svg class="i" aria-hidden="true"><use href="#i-mirror"/></svg>
          <span>${isMirrored ? '双侧镜像' : '单侧独立'}</span>
        </button>
        <select class="opt-select" data-action="change-mark-group" aria-label="更改所属部位">${groupOptions}</select>
      </div>

      <div class="node-toolbar-head">
        <span>节点 ${pad2(state.selectedNode + 1)} / ${pad2(nodeCount)}</span>
        <span class="coord">X ${node ? round(node.x, 1).toFixed(1) : '—'} · Y ${node ? round(node.y, 1).toFixed(1) : '—'}</span>
      </div>
      <div class="node-strip">${nodeStripHTML(mark)}</div>
      ${nodeTypeBarHTML('set-node-type', nodeType)}
      <div class="node-actions node-actions-2">
        <button type="button" class="mini-action" data-action="insert-node" title="在当前节点后插入节点"><svg class="i" aria-hidden="true"><use href="#i-plus"/></svg>加点</button>
        <button type="button" class="mini-action danger" data-action="delete-node" ${nodeCount <= 3 ? 'disabled' : ''} title="删除当前节点"><svg class="i" aria-hidden="true"><use href="#i-minus"/></svg>删点</button>
      </div>
      <p class="hint-text">拖拽面纹可移动；上方 <b>旋转</b> / 右下 <b>缩放</b> 按钮可变换（Shift 15° 吸附 · Alt 自由缩放）；双击边缘加点。</p>
    </div>
  `;
}

function eyePatchPanelHTML(shape) {
  const node = getSelectedEyePatchNode(shape);
  const nodeCount = shape.nodes.length;
  const nodeType = getNodeType(node);
  const isMirrored = shape.mirrored !== false;
  const selected = state.eyePatchSelectedNode;
  const strip = shape.nodes
    .map(
      (n, i) =>
        `<button type="button" class="${nodePillClass(n, i === selected)}" data-action="select-eye-patch-node" data-node="${i}" aria-label="选择眼周留白节点 ${i + 1}" aria-pressed="${i === selected}">${pad2(i + 1)}</button>`
    )
    .join('');

  return `
    <div class="selection-card ep-selection-card">
      <div class="selection-top">
        <div class="selection-title">
          <span class="zone-index ep-badge">EYE</span>
          <div>
            <h4>眼周留白${state.eyePatch.shapes.length > 1 ? (shape.id === 'ep1' ? ' · 右眼' : ' · 左眼') : ''}</h4>
            <p>${nodeCount} 节点 · ${isMirrored ? '双侧镜像' : '单侧独立'}</p>
          </div>
        </div>
        <div class="selection-actions">
          <button type="button" class="icon-btn" data-action="reset-eye-patch" title="恢复默认眼周留白形状" aria-label="恢复默认眼周留白形状"><svg class="i" aria-hidden="true"><use href="#i-reset"/></svg></button>
        </div>
      </div>

      <div class="selection-props">
        <button type="button" class="prop-pill-btn${isMirrored ? ' active' : ''}" data-action="toggle-eye-patch-mirror" title="切换眼周留白是否双侧镜像">
          <svg class="i" aria-hidden="true"><use href="#i-mirror"/></svg>
          <span>${isMirrored ? '双侧镜像' : '单侧独立'}</span>
        </button>
        <span class="badge-muted">独立留白图层</span>
      </div>

      <div class="node-toolbar-head">
        <span>节点 ${pad2(selected + 1)} / ${pad2(nodeCount)}</span>
        <span class="coord">X ${node ? round(node.x, 1).toFixed(1) : '—'} · Y ${node ? round(node.y, 1).toFixed(1) : '—'}</span>
      </div>
      <div class="node-strip">${strip}</div>
      ${nodeTypeBarHTML('set-eye-patch-node-type', nodeType)}
      <div class="node-actions node-actions-2">
        <button type="button" class="mini-action" data-action="insert-eye-patch-node" title="在当前节点后插入节点"><svg class="i" aria-hidden="true"><use href="#i-plus"/></svg>加点</button>
        <button type="button" class="mini-action danger" data-action="delete-eye-patch-node" ${nodeCount <= 3 ? 'disabled' : ''} title="删除当前节点"><svg class="i" aria-hidden="true"><use href="#i-minus"/></svg>删点</button>
      </div>
      <p class="hint-text">拖拽留白区域可移动，支持旋转/缩放按钮、节点与切线拖拽，双击边缘加点。</p>
    </div>
  `;
}

export function renderMarkPanel() {
  const mark = getSelectedMark();
  const eyePatchShape = getSelectedEyePatch();
  if (mark && !mark.nodes.length) state.selectedId = null;
  const topCard = state.furMaskSelected
    ? furMaskPanelHTML()
    : eyePatchShape
      ? eyePatchPanelHTML(eyePatchShape)
      : selectionPanelHTML(mark);
  els.markPanelContent.innerHTML = `${topCard}${zoneSectionHTML()}
    <div class="inspector-section">
      <div class="inspector-heading"><h3>快捷键</h3></div>
      <div class="shortcut-grid">
        <div class="shortcut-item"><span>选择 / 节点</span><kbd>V</kbd></div>
        <div class="shortcut-item"><span>画笔 / 钢笔</span><kbd>B / P</kbd></div>
        <div class="shortcut-item"><span>形状 / 镜像</span><kbd>U / M</kbd></div>
        <div class="shortcut-item"><span>随机生成</span><kbd>R</kbd></div>
        <div class="shortcut-item"><span>平移 / 重置</span><kbd>Ctrl / 0</kbd></div>
        <div class="shortcut-item"><span>撤销 / 删除</span><kbd>^Z / Del</kbd></div>
      </div>
    </div>`;
}

export function renderLookPanel() {
  const p = getPalette();
  const eye = getEyeTone();
  const inkName = currentInkName();
  const preset = getPreset();
  const inks = inkChoices();

  const paletteCards = Object.values(PALETTES)
    .map(
      pl => `
    <button type="button" class="palette-card${pl.id === state.paletteId ? ' active' : ''}" data-palette="${pl.id}" aria-pressed="${pl.id === state.paletteId}">
      <span class="palette-dot" style="background:linear-gradient(135deg,${pl.furLight},${pl.fur})"></span>
      <span class="palette-meta"><b>${pl.name}</b><span>${pl.en}</span></span>
    </button>
  `
    )
    .join('');

  const inkSwatches = inks
    .map(
      item => `
    <button type="button" class="swatch${item.value.toLowerCase() === state.ink.toLowerCase() ? ' active' : ''}" data-ink="${item.value}" style="background:${item.value}" title="${item.name} (${item.value})" aria-label="${item.name}墨色"></button>
  `
    )
    .join('');

  const eyeSwatches = Object.values(EYE_TONES)
    .map(
      tone => `
    <button type="button" class="swatch${tone.id === state.eyeTone ? ' active' : ''}" data-eye="${tone.id}" style="background:radial-gradient(circle at 35% 30%,${tone.light},${tone.mid} 55%,${tone.dark})" title="${tone.name}" aria-label="${tone.name}瞳色"></button>
  `
    )
    .join('');

  const motifs = MOTIFS.map(
    m => `
    <button type="button" class="motif-btn${m.id === state.motif ? ' active' : ''}" data-motif="${m.id}" aria-pressed="${m.id === state.motif}">
      <span class="motif-glyph"><svg viewBox="0 0 22 16" aria-hidden="true">${m.glyph}</svg></span>
      <span>${m.name}</span>
    </button>
  `
  ).join('');

  els.lookPanelContent.innerHTML = `
    <div class="section-block">
      <div class="card-head">
        <h3>毛色与外观</h3>
        <span class="badge-muted">${p.en}</span>
      </div>
      <div class="palette-grid">${paletteCards}</div>
      <div class="opacity-control">
        <div class="field-head">
          <span>虎头底图浓度</span>
          <span class="val" id="baseOpacityVal">${Math.round(state.baseOpacity * 100)}%</span>
        </div>
        <div class="slider-row">
          <input type="range" class="studio-range" id="baseOpacitySlider" min="0" max="100" step="1" value="${Math.round(state.baseOpacity * 100)}" aria-label="虎头底图不透明度" />
        </div>
      </div>
    </div>

    <div class="section-block">
      <div class="field-head">
        <span>面纹墨色</span>
        <span class="val">${inkName} · ${state.ink.toUpperCase()}</span>
      </div>
      <div class="swatch-row">
        ${inkSwatches}
        <label class="color-picker-wrap" title="自定义墨色">
          <svg class="i" aria-hidden="true"><use href="#i-palette"/></svg>
          <input type="color" id="customInkPicker" value="${state.ink}" aria-label="自定义墨色" />
        </label>
      </div>
    </div>

    <div class="section-block">
      <div class="field-head">
        <span>瞳色</span>
        <span class="val">${eye.name}</span>
      </div>
      <div class="swatch-row">${eyeSwatches}</div>
    </div>

    <div class="section-block">
      <div class="field-head">
        <span>额纹母题</span>
        <span class="val">${getAllMotifLabel()}</span>
      </div>
      <div class="motif-grid">${motifs}</div>
      <button type="button" class="subtle-btn" data-action="reset-look">
        <svg class="i" aria-hidden="true"><use href="#i-reset"/></svg>
        <span>恢复「${preset.name}」默认外观</span>
      </button>
    </div>
  `;
}

export function renderExportPanel() {
  const counts = markCountSummary();
  const preset = getPreset();
  const hasAsymmetric = visibleMarks().some(m => m.mirrored === false);
  const symLabel = hasAsymmetric ? '混合' : '2×';

  const exportSummaryLabel =
    state.exportScope === 'full'
      ? state.exportIncludeFur
        ? '完整画作'
        : '完整（不含毛发）'
      : state.exportIncludeFur
        ? '面纹 + 深色毛发'
        : '仅面纹';

  els.exportPanelContent.innerHTML = `
    <div class="inspector-section" style="margin-top:0;padding-top:0;border-top:0">
      <div class="inspector-heading">
        <h3>导入 SVG</h3>
        <span class="side-note">${state.importMode === 'replace' ? '替换当前' : '叠加保留'}</span>
      </div>
      <div class="segment" role="radiogroup" aria-label="导入模式">
        <label><input type="radio" name="importMode" value="replace" ${state.importMode === 'replace' ? 'checked' : ''}/><span>替换当前面纹</span></label>
        <label><input type="radio" name="importMode" value="append" ${state.importMode === 'append' ? 'checked' : ''}/><span>叠加保留现有</span></label>
      </div>
      <button type="button" class="import-dropzone" data-import-trigger="file" style="width:100%">
        <svg class="i" aria-hidden="true"><use href="#i-upload"/></svg>
        <b>点击选择或拖放 .svg 文件</b>
        <small>支持导入面纹、深色毛发形状与眼周留白</small>
      </button>
    </div>

    <div class="inspector-section">
      <div class="inspector-heading">
        <h3>导出 SVG</h3>
        <span class="side-note">${exportSummaryLabel}</span>
      </div>
      <div class="stats-grid">
        <div class="stat-cell"><b>${counts.strokes}</b><span>总笔数</span></div>
        <div class="stat-cell"><b>${counts.zones}</b><span>可见部位</span></div>
        <div class="stat-cell"><b>${symLabel}</b><span>对称模式</span></div>
      </div>

      <div class="segment" role="radiogroup" aria-label="导出内容">
        <label><input type="radio" name="exportScope" value="full" ${state.exportScope === 'full' ? 'checked' : ''}/><span><svg class="i" aria-hidden="true"><use href="#i-layers"/></svg>完整画作</span></label>
        <label><input type="radio" name="exportScope" value="marks" ${state.exportScope === 'marks' ? 'checked' : ''}/><span><svg class="i" aria-hidden="true"><use href="#i-curve"/></svg>仅面纹</span></label>
      </div>

      <label class="switch-row" for="exportFurToggle" style="margin-bottom:8px">
        <div class="switch-copy">
          <b>包含深色毛发形状</b>
          <small>导出面部深色毛发与眼周留白矢量（可再次导入编辑）</small>
        </div>
        <span class="switch"><input type="checkbox" id="exportFurToggle" ${state.exportIncludeFur ? 'checked' : ''}/><span class="track"></span></span>
      </label>

      <label class="switch-row" for="exportBgToggle" style="margin-bottom:12px">
        <div class="switch-copy">
          <b>包含画布底色</b>
          <small>关闭则导出透明背景</small>
        </div>
        <span class="switch"><input type="checkbox" id="exportBgToggle" ${state.exportBackground ? 'checked' : ''}/><span class="track"></span></span>
      </label>

      <div class="export-meta">
        <div><span>当前预设</span><b>${preset.name} (${preset.en})</b></div>
        <div><span>生成种子</span><b>#${escapeHTML(state.seed.toUpperCase())}</b></div>
        <div><span>深色毛发</span><b>${state.exportIncludeFur ? '包含（可回导）' : '不包含'}</b></div>
        <div><span>输出尺寸</span><b>1080 × 1350 · SVG</b></div>
      </div>

      <div class="export-buttons">
        <button type="button" class="btn btn-ghost" data-export="copy"><svg class="i" aria-hidden="true"><use href="#i-copy"/></svg>复制代码</button>
        <button type="button" class="btn btn-primary" data-export="download"><svg class="i" aria-hidden="true"><use href="#i-download"/></svg>下载 SVG</button>
      </div>

      <p class="hint-text">开启「包含深色毛发形状」后，无论完整画作或仅面纹导出均会保留深色毛发与眼周留白矢量，重新导入可无损继续编辑；关闭则仅导出纯面纹路径。</p>
    </div>
  `;
}

export function renderUI() {
  renderHeaderStats();
  renderConstraintChips();
  renderMarkPanel();
  renderLookPanel();
  renderExportPanel();
  updateAxisUI();
  updateMirrorUI();
  updateToolUI();
  updateBaseOpacityUI();
  updateHistoryUI();
  updateViewportTransform();
  updateCanvasBgUI();
  syncSeedUI(true);
}

export function showToast(html, duration = 2200) {
  window.clearTimeout(toastTimer);
  els.toastText.innerHTML = html;
  els.toast.classList.add('show');
  toastTimer = window.setTimeout(() => els.toast.classList.remove('show'), duration);
}

export function showTab(name) {
  if (!['mark', 'export'].includes(name)) name = 'mark';
  state.activeTab = name;
  els.tabButtons.forEach(btn => {
    const active = btn.dataset.tab === name;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  els.tabPanels.forEach(panel => panel.classList.toggle('active', panel.id === `panel-${name}`));
  if (name === 'mark') renderMarkPanel();
  if (name === 'export') renderExportPanel();
}
