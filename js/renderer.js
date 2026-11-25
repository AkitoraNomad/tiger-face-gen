/* ============================================================
   Reactive DOM & SVG rendering (stage, marks, overlays, panels)
   ============================================================ */

import { EYE_TONES, GROUPS, GROUP_MAP, MOTIFS, PALETTES, PRESETS } from './config.js';
import { $$, clamp, escapeHTML, pad2, round } from './utils.js';
import { buildPath } from './geometry.js';
import {
  currentInkName,
  els,
  getAllMotifLabel,
  getEyeTone,
  getPalette,
  getPreset,
  getSelectedMark,
  getSelectedNode,
  groupCount,
  history,
  inkChoices,
  markCountSummary,
  marksInGroup,
  state,
  visibleMarks
} from './state.js';
import { buildDefs, buildOverLayer, buildUnderLayer, ensureLayerUrls } from './tiger-base.js';

let renderMarksTimer = null;
let toastTimer = null;
let faceRenderToken = 0;

export function renderStaticFace() {
  const paletteId = state.paletteId;
  const eyeTone = state.eyeTone;
  const token = ++faceRenderToken;

  els.svgDefs.innerHTML = buildDefs();
  els.underLayer.innerHTML = buildUnderLayer(paletteId, eyeTone);
  els.overLayer.innerHTML = buildOverLayer(paletteId, eyeTone);
  if (els.faceDesc) {
    els.faceDesc.textContent = `受双侧对称约束的虎兽人面纹，${getPreset().name}毛色，${getAllMotifLabel()}额纹。`;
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

function miniMotif(motif) {
  const common =
    'fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"';
  if (motif === 'wang') return `<g ${common}><path d="M23 12h18M25 16h14M27 20h10M32 11v10"/></g>`;
  if (motif === 'flame') {
    return `<g ${common}><path d="M32 23c-6-2-8-7-7-12 2 2 3 3 4 5 0-4 1-7 3-10 2 4 3 7 3 11 2-1 3-3 4-5 2 4 0 9-4 11"/></g>`;
  }
  if (motif === 'crescent') {
    return `<g ${common}><path d="M22 17c5-5 12-7 20-6M24 21c5-3 11-4 17-3"/></g>`;
  }
  if (motif === 'peak') return `<g ${common}><path d="m23 21 9-14 6 9 3-6 4 11"/></g>`;
  return `<g ${common} opacity=".4"><path d="M24 17h16" stroke-dasharray="2 3"/></g>`;
}

export function presetThumb(preset) {
  const p = PALETTES[preset.paletteId] || PALETTES.bengal;
  const eye = EYE_TONES[p.eyeTone] || EYE_TONES.ice;
  return `<svg viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" fill="#14110c"/>
    <circle cx="32" cy="34" r="25" fill="${p.furDeep}" opacity=".35"/>
    <path d="M19 19 12 7l15 5 5 7Z" fill="${p.furDark}"/>
    <path d="M45 19 52 7l-15 5-5 7Z" fill="${p.furDark}"/>
    <path d="M32 9C20 9 12 18 13 31c1 12 7.3 21 19 27 11.7-6 18-15 19-27C52 18 44 9 32 9Z" fill="${p.fur}"/>
    <path d="M15 26c4-8 11-12 17-12s13 4 17 12c-7-4-24-5-34 0Z" fill="${p.furLight}" opacity=".32"/>
    <path d="M32 27c-6.5 0-10.8 3.4-12 8.5.9 5.4 5 8.4 12 8.4s11.1-3 12-8.4C42.8 30.4 38.5 27 32 27Z" fill="${p.cream}" opacity=".94"/>
    <path d="M32 37c2.2-2.6 4.5-3.3 6.2-3.4-1.5 3.6-3.4 5.3-6.2 5.3s-4.7-1.7-6.2-5.3c1.7.1 4 .8 6.2 3.4Z" fill="${p.ink}" opacity=".8"/>
    <path d="M18 30.5c3.2-3.3 7.7-4.2 10.7-2.2M46 30.5c-3.2-3.3-7.7-4.2-10.7-2.2" fill="none" stroke="${p.ink}" stroke-width="2.5" stroke-linecap="round"/>
    <ellipse cx="23.7" cy="29.6" rx="2.9" ry="2.3" fill="${eye.light}"/>
    <ellipse cx="40.3" cy="29.6" rx="2.9" ry="2.3" fill="${eye.light}"/>
    <ellipse cx="23.7" cy="29.6" rx=".95" ry="1.9" fill="${eye.rim}"/>
    <ellipse cx="40.3" cy="29.6" rx=".95" ry="1.9" fill="${eye.rim}"/>
    ${miniMotif(preset.motif)}
    <path d="M14 49c4 2 9 3 18 3s14-1 18-3" fill="none" stroke="${p.cream}" stroke-width=".7" opacity=".2"/>
  </svg>`;
}

export function renderPresetList() {
  els.presetList.innerHTML = PRESETS.map(
    p => `
    <button class="preset-card" type="button" data-preset="${p.id}" aria-pressed="false">
      <span class="preset-thumb">${presetThumb(p)}</span>
      <span class="preset-info">
        <span class="preset-name"><b>${p.name}</b><span>${p.en}</span></span>
        <span class="preset-tags">${p.tagline} · 颊 ${p.ranges.cheek[0]}–${p.ranges.cheek[1]}</span>
      </span>
      <span class="preset-arrow"><svg class="i" aria-hidden="true"><use href="#i-chevron"/></svg></span>
    </button>
  `
  ).join('');
}

export function renderPresetActive() {
  $$('.preset-card', els.presetList).forEach(card => {
    const active = card.dataset.preset === state.presetId;
    card.classList.toggle('active', active);
    card.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

export function renderMarks({ animate = false } = {}) {
  const visible = visibleMarks();
  const paths = visible
    .map(m => {
      const d = buildPath(m.nodes);
      return `<path class="mark-path" data-mark-id="${m.id}" data-side="right" d="${d}" fill="${state.ink}" stroke="${state.ink}" stroke-width=".3" stroke-linejoin="round"/>`;
    })
    .join('');
  const mirroredPaths = visible
    .map(m => {
      const d = buildPath(m.nodes);
      return `<path class="mark-path" data-mark-id="${m.id}" data-side="mirror" d="${d}" fill="${state.ink}" stroke="${state.ink}" stroke-width=".3" stroke-linejoin="round"/>`;
    })
    .join('');
  els.markLayer.innerHTML = `
    <g class="marks-right">${paths}</g>
    <g class="marks-mirror" transform="translate(640 0) scale(-1 1)">${mirroredPaths}</g>
  `;
  if (animate) {
    els.markClipWrap.classList.remove('marking-fresh');
    void els.markClipWrap.getBoundingClientRect();
    els.markClipWrap.classList.add('marking-fresh');
    window.clearTimeout(renderMarksTimer);
    renderMarksTimer = window.setTimeout(
      () => els.markClipWrap.classList.remove('marking-fresh'),
      620
    );
  }
}

export function updateMarkPathDom(mark) {
  const d = buildPath(mark.nodes);
  $$(`.mark-path[data-mark-id="${mark.id}"]`, els.faceSvg).forEach(path =>
    path.setAttribute('d', d)
  );
}

function overlaySide(mark, mirror) {
  const d = buildPath(mark.nodes);
  const selectedNodeIndex = state.selectedNode;
  const node = mark.nodes[selectedNodeIndex] || mark.nodes[0];
  const hitMarkup = [];
  const visualMarkup = [];
  const handleMarkup = [];

  visualMarkup.push(`<path class="mark-selected-fill" d="${d}"/>`);
  visualMarkup.push(`<path class="mark-halo" d="${d}"/>`);
  visualMarkup.push(`<path class="mark-selected" d="${d}"/>`);

  for (let i = 0; i < mark.nodes.length; i++) {
    const n = mark.nodes[i];
    const selected = i === selectedNodeIndex;
    visualMarkup.push(
      `<circle class="node-dot${selected ? ' selected' : ''}${n.smooth === false ? ' corner' : ''}" cx="${round(n.x)}" cy="${round(n.y)}" r="${selected ? 5 : 3.7}"/>`
    );
    hitMarkup.push(
      `<circle class="node-hit" data-mark-id="${mark.id}" data-node="${i}" data-side="${mirror ? 'mirror' : 'right'}" cx="${round(n.x)}" cy="${round(n.y)}" r="18"${selected ? ' data-selected="1"' : ''}><title>节点 ${pad2(i + 1)}</title></circle>`
    );
  }

  if (node) {
    const hy = (dx, dy) => ({ x: node.x + dx, y: node.y + dy });
    const hIn = hy(node.hIn.x, node.hIn.y);
    const hOut = hy(node.hOut.x, node.hOut.y);
    const inLen = Math.hypot(node.hIn.x, node.hIn.y);
    const outLen = Math.hypot(node.hOut.x, node.hOut.y);
    if (inLen > 0.8) {
      handleMarkup.push(
        `<line class="node-handle-line" x1="${round(node.x)}" y1="${round(node.y)}" x2="${round(hIn.x)}" y2="${round(hIn.y)}"/>`
      );
      handleMarkup.push(
        `<circle class="handle-dot" cx="${round(hIn.x)}" cy="${round(hIn.y)}" r="3.6"/>`
      );
      hitMarkup.push(
        `<circle class="handle-hit" data-mark-id="${mark.id}" data-node="${selectedNodeIndex}" data-handle="in" data-side="${mirror ? 'mirror' : 'right'}" cx="${round(hIn.x)}" cy="${round(hIn.y)}" r="16"><title>入切线</title></circle>`
      );
    }
    if (outLen > 0.8) {
      handleMarkup.push(
        `<line class="node-handle-line" x1="${round(node.x)}" y1="${round(node.y)}" x2="${round(hOut.x)}" y2="${round(hOut.y)}"/>`
      );
      handleMarkup.push(
        `<circle class="handle-dot" cx="${round(hOut.x)}" cy="${round(hOut.y)}" r="3.6"/>`
      );
      hitMarkup.push(
        `<circle class="handle-hit" data-mark-id="${mark.id}" data-node="${selectedNodeIndex}" data-handle="out" data-side="${mirror ? 'mirror' : 'right'}" cx="${round(hOut.x)}" cy="${round(hOut.y)}" r="16"><title>出切线</title></circle>`
      );
    }
  }

  const content = `${visualMarkup.join('')}${handleMarkup.join('')}${hitMarkup.join('')}`;
  return mirror
    ? `<g transform="translate(640 0) scale(-1 1)">${content}</g>`
    : `<g>${content}</g>`;
}

export function renderSelectionOverlay() {
  const mark = getSelectedMark();
  if (!mark || state.hiddenGroups.includes(mark.groupId)) {
    els.interactionLayer.innerHTML = '';
    $$('.mark-path', els.faceSvg).forEach(p => p.classList.remove('mark-dim'));
    return;
  }
  state.selectedNode = clamp(state.selectedNode, 0, mark.nodes.length - 1);
  els.interactionLayer.innerHTML = overlaySide(mark, false) + overlaySide(mark, true);
  $$('.mark-path', els.faceSvg).forEach(p => {
    p.classList.toggle('mark-dim', p.dataset.markId !== mark.id);
  });
}

export function renderHeaderStats() {
  const preset = getPreset();
  const counts = markCountSummary();
  const currentCheek = groupCount('cheek');
  const visibleGroupCount = new Set(visibleMarks().map(m => m.groupId)).size;
  els.stagePresetName.textContent = preset.name;
  els.stagePresetEn.textContent = preset.en;
  els.stageSpecimenSub.textContent = `${getAllMotifLabel()}额纹 · ${currentCheek} 道颊纹 · ${preset.note}`;
  els.specimenIndex.textContent = `PLATE ${preset.plate}`;
  els.markCountInline.textContent = `${counts.shapes} 道 / ${counts.strokes} 笔`;
  els.metricMarks.textContent = counts.strokes;
  els.metricZones.textContent = visibleGroupCount;
  els.plateSeed.textContent = `SEED / ${state.seed.toUpperCase()}`;
  els.plateMarks.textContent = `${counts.strokes} MARKS · ${pad2(visibleGroupCount)} ZONES`;
  els.seedChipText.textContent = `SEED ${state.seed.toUpperCase()}`;
  els.faceSvg.setAttribute(
    'aria-label',
    `${preset.name}虎兽人面纹，${counts.shapes} 组双侧对称纹路`
  );
  document.title = `${preset.name} · 虎兽人面纹谱`;
  renderPresetActive();
}

export function renderConstraintChips() {
  const preset = getPreset();
  const locked = state.lockedGroups.length;
  const chips = [];
  chips.push(`<span class="chip locked"><span class="dot"></span>对称镜像</span>`);
  if (state.constrained) {
    chips.push(`<span class="chip">额纹 · ${getAllMotifLabel()}</span>`);
    const range = preset.ranges.cheek || [1, 4];
    chips.push(`<span class="chip">颊纹 ${range[0]}–${range[1]}</span>`);
    chips.push(`<span class="chip">预设密度</span>`);
  } else {
    chips.push(`<span class="chip off">母题 · 随机</span>`);
    chips.push(`<span class="chip off">疏密 · 自由</span>`);
  }
  if (locked) chips.push(`<span class="chip">锁定 ${locked}</span>`);
  els.constraintChips.innerHTML = chips.join('');
  els.constraintNote.innerHTML = state.constrained
    ? '随机时保留当前毛色与墨色，在预设密度区间内生成；已锁定的部位不会被替换。'
    : '自由变异会重掷母题与各部位密度，但毛色、墨色与锁定区域保持不变。';
  els.seedHint.textContent = locked ? '锁定区域已保留' : state.constrained ? '可复现' : '自由变异';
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

export function updateHistoryUI() {
  els.undoBtn.disabled = history.past.length === 0;
  els.redoBtn.disabled = history.future.length === 0;
}

function nodeStripHTML(mark) {
  const selected = state.selectedNode;
  return mark.nodes
    .map(
      (n, i) => `
    <button type="button" class="node-pill${i === selected ? ' active' : ''}${n.smooth === false ? ' corner' : ''}" data-action="select-node" data-node="${i}" aria-label="选择节点 ${i + 1}" aria-pressed="${i === selected}">${pad2(i + 1)}</button>
  `
    )
    .join('');
}

function zoneSectionHTML() {
  return `
    <div class="inspector-section">
      <div class="inspector-heading">
        <div>
          <span class="eyebrow">ZONES / 图层</span>
          <h3>面纹部位</h3>
        </div>
        <span class="side-note">${markCountSummary().zones} 区可见</span>
      </div>
      <div class="zone-list">
        ${GROUPS.map(g => {
          const count = groupCount(g.id);
          const hidden = state.hiddenGroups.includes(g.id);
          const locked = state.lockedGroups.includes(g.id);
          const active = getSelectedMark()?.groupId === g.id;
          return `<div class="zone-row${hidden ? ' hidden-zone' : ''}${locked ? ' locked-zone' : ''}${active ? ' active' : ''}">
            <button type="button" class="zone-main" data-action="select-group" data-group="${g.id}" title="选择${g.name}">
              <span class="zone-color" style="background:${state.ink}"></span>
              <span class="zone-label"><b>${g.name}</b><span>${g.en} · ${count} × 2${hidden ? ' · 已隐藏' : ''}${locked ? ' · 已锁定' : ''}</span></span>
            </button>
            <span class="zone-actions">
              <button type="button" class="icon-btn zone-add" data-action="add-mark" data-group="${g.id}" title="在${g.name}添加一缕笔触" aria-label="在${g.name}添加一缕笔触"><svg class="i" aria-hidden="true"><use href="#i-plus"/></svg></button>
              <button type="button" class="icon-btn${hidden ? ' is-hidden' : ''}" data-action="toggle-hidden" data-group="${g.id}" title="${hidden ? '显示' : '隐藏'}${g.name}" aria-label="${hidden ? '显示' : '隐藏'}${g.name}"><svg class="i" aria-hidden="true"><use href="#i-eye${hidden ? '-off' : ''}"/></svg></button>
              <button type="button" class="icon-btn${locked ? ' is-locked' : ''}" data-action="toggle-lock" data-group="${g.id}" title="${locked ? '解除' : '锁定'}${g.name}（随机生成时${locked ? '替换' : '保留'}）" aria-label="${locked ? '解除' : '开启'}${g.name}随机锁定"><svg class="i" aria-hidden="true"><use href="#i-${locked ? 'lock' : 'unlock'}"/></svg></button>
            </span>
          </div>`;
        }).join('')}
      </div>
      <p class="section-tip"><b>眼睛</b>控制显示；<b>锁</b>在随机生成时保留该部位；<b>＋</b>添加可编辑笔触。</p>
    </div>
  `;
}

function selectionPanelHTML(mark) {
  if (!mark) {
    return `
      <div class="empty-selection">
        <span class="mark-glyph"><svg class="i" aria-hidden="true"><use href="#i-curve"/></svg></span>
        <h3>选一道面纹开始</h3>
        <p>点击画面上的任意墨纹，或从下方部位中选择。选中轮廓上的<b>锚点</b>，再拖动出现的<b>贝塞尔手柄</b>，就能改变弧线边缘。</p>
      </div>
    `;
  }
  const group = GROUP_MAP[mark.groupId];
  const groupMarks = marksInGroup(mark.groupId);
  const ordinal = groupMarks.findIndex(m => m.id === mark.id) + 1;
  const node = getSelectedNode(mark);
  const nodeCount = mark.nodes.length;
  const isSmooth = node ? node.smooth !== false : true;
  return `
    <div class="selection-top">
      <div class="selection-title">
        <span class="zone-index">${group.index}</span>
        <div>
          <h3>${group.name}笔触</h3>
          <p>${group.en} · ${group.code}-${pad2(ordinal)} / ${pad2(groupMarks.length)}</p>
        </div>
      </div>
      <div class="selection-actions">
        <button type="button" class="icon-btn" data-action="duplicate-mark" title="复制笔触" aria-label="复制笔触"><svg class="i" aria-hidden="true"><use href="#i-duplicate"/></svg></button>
        <button type="button" class="icon-btn danger" data-action="delete-mark" title="删除笔触" aria-label="删除笔触"><svg class="i" aria-hidden="true"><use href="#i-trash"/></svg></button>
      </div>
    </div>
    <div class="selection-name">
      <span class="dot"></span>
      <span>${nodeCount} 个贝塞尔节点</span>
      <span class="dot"></span>
      <span class="mirror"><svg class="i" aria-hidden="true"><use href="#i-symmetry"/></svg> 双侧同步</span>
    </div>
    <div class="node-toolbar">
      <div class="node-toolbar-head">
        <span>OUTLINE NODES / 轮廓节点</span>
        <b>${pad2(state.selectedNode + 1)} / ${pad2(nodeCount)}</b>
      </div>
      <div class="node-strip">${nodeStripHTML(mark)}</div>
      <div class="node-readout">
        <span>NODE ${pad2(state.selectedNode + 1)}</span>
        <span class="coord">X ${node ? round(node.x, 1).toFixed(1) : '—'} · Y ${node ? round(node.y, 1).toFixed(1) : '—'}</span>
      </div>
      <div class="node-actions">
        <button type="button" class="mini-action${isSmooth ? ' active' : ''}" data-action="toggle-smooth" title="在平滑切线与独立尖角之间切换"><svg class="i" aria-hidden="true"><use href="#i-node"/></svg>${isSmooth ? '转为尖角' : '转为平滑'}</button>
        <button type="button" class="mini-action" data-action="insert-node" title="在当前节点之后插入一个节点"><svg class="i" aria-hidden="true"><use href="#i-plus"/></svg>插入节点</button>
        <button type="button" class="mini-action danger" data-action="delete-node" ${nodeCount <= 3 ? 'disabled' : ''} title="删除当前节点"><svg class="i" aria-hidden="true"><use href="#i-minus"/></svg>删除</button>
      </div>
    </div>
    <p class="path-help"><b>拖拽实心锚点</b>改变轮廓位置。拖拽圆环手柄改变弧线曲率；按住 <b>Alt</b> 拖拽可断开平滑切线。双击纹路边缘可直接插入节点。</p>
  `;
}

export function renderMarkPanel() {
  const mark = getSelectedMark();
  if (mark && !mark.nodes.length) state.selectedId = null;
  els.markPanelContent.innerHTML = `${selectionPanelHTML(mark)}${zoneSectionHTML()}
    <div class="inspector-section" style="padding-bottom:0">
      <div class="keyboard-help">
        <span class="eyebrow">SHORTCUTS / 快捷操作</span>
        <p><kbd>R</kbd> 随机 · <kbd>⌘/Ctrl Z</kbd> 撤销 · <kbd>Del</kbd> 删除笔触<br/><kbd>↑↓←→</kbd> 微调节点 · <kbd>Shift</kbd> 加速 · <kbd>Esc</kbd> 取消选择</p>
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
      <span class="palette-dots"><i style="background:${pl.furLight}"></i><i style="background:${pl.fur}"></i><i style="background:${pl.cream}"></i><i style="background:${pl.ink}"></i></span>
      <span class="palette-meta"><b>${pl.name}</b><span>${pl.en} / ${pl.ink.toUpperCase()}</span></span>
    </button>
  `
    )
    .join('');
  const inkSwatches = inks
    .map(
      item => `
    <button type="button" class="swatch${item.value.toLowerCase() === state.ink.toLowerCase() ? ' active' : ''}" data-ink="${item.value}" style="background:${item.value}" title="${item.name} ${item.value}" aria-label="${item.name}墨色"></button>
  `
    )
    .join('');
  const eyeSwatches = Object.values(EYE_TONES)
    .map(
      tone => `
    <button type="button" class="swatch${tone.id === state.eyeTone ? ' active' : ''}" data-eye="${tone.id}" style="background:radial-gradient(circle at 35% 30%,${tone.light},${tone.mid} 52%,${tone.dark})" title="${tone.name}" aria-label="${tone.name}瞳色"></button>
  `
    )
    .join('');
  const motifs = MOTIFS.map(
    m => `
    <button type="button" class="motif-btn${m.id === state.motif ? ' active' : ''}" data-motif="${m.id}" aria-pressed="${m.id === state.motif}">
      <span class="motif-glyph"><svg viewBox="0 0 42 26" aria-hidden="true">${m.glyph}</svg></span>
      <span>${m.name}</span>
    </button>
  `
  ).join('');
  els.lookPanelContent.innerHTML = `
    <div class="inspector-section">
      <div class="inspector-heading">
        <div><span class="eyebrow">PELAGE / 毛色</span><h3>皮毛图鉴</h3></div>
        <span class="side-note">${p.en}</span>
      </div>
      <div class="palette-grid">${paletteCards}</div>
      <p class="section-tip">更换毛色会同步更新默认墨色与瞳色；面纹结构保持不变。</p>
    </div>
    <div class="inspector-section">
      <div class="look-row">
        <div class="look-label"><span>墨色 / INK</span><span>${inkName} · ${state.ink.toUpperCase()}</span></div>
        <div class="swatch-row">${inkSwatches}<span class="swatch-label">面纹填充</span></div>
      </div>
      <div class="look-row">
        <div class="look-label"><span>瞳色 / IRIS</span><span>${eye.name} · ${eye.mid.toUpperCase()}</span></div>
        <div class="swatch-row">${eyeSwatches}<span class="swatch-label">虹膜色调</span></div>
      </div>
    </div>
    <div class="inspector-section">
      <div class="inspector-heading">
        <div><span class="eyebrow">CROWN / 额部母题</span><h3>额纹母题</h3></div>
        <span class="side-note">${getAllMotifLabel()}</span>
      </div>
      <div class="motif-grid">${motifs}</div>
      <p class="section-tip">切换母题仅重绘额部，其他笔触和手动编辑不受影响。</p>
    </div>
    <div class="inspector-section" style="padding-bottom:0;margin-bottom:0">
      <button type="button" class="mini-action" data-action="reset-look" style="width:100%;height:31px"><svg class="i" aria-hidden="true"><use href="#i-reset"/></svg>恢复「${preset.name}」预设外观</button>
    </div>
  `;
}

export function renderExportPanel() {
  const counts = markCountSummary();
  const preset = getPreset();
  els.exportPanelContent.innerHTML = `
    <div class="export-intro">
      <span class="icon-frame"><svg class="i" aria-hidden="true"><use href="#i-paper"/></svg></span>
      <div><h3>矢量输出</h3><p>完整模式内嵌无面纹底图与线稿遮罩；仅面纹模式输出纯贝塞尔路径。</p></div>
    </div>
    <div class="stats-grid">
      <div class="stat-cell"><b>${counts.strokes}</b><span>MARKS / 笔</span></div>
      <div class="stat-cell"><b>${counts.zones}</b><span>ZONES / 部位</span></div>
      <div class="stat-cell"><b>2×</b><span>SYMMETRY</span></div>
    </div>
    <div class="export-meta">
      <div><span>PRESET / 预设</span><b>${preset.name} · ${preset.en}</b></div>
      <div><span>SEED / 种子</span><b>${escapeHTML(state.seed.toUpperCase())}</b></div>
      <div><span>MOTIF / 母题</span><b>${getAllMotifLabel()}</b></div>
      <div><span>VIEWBOX</span><b>0 0 640 800</b></div>
    </div>
    <div class="look-row">
      <div class="look-label"><span>导出内容 / SCOPE</span><span>${state.exportScope === 'full' ? '完整角色' : '仅面纹'}</span></div>
      <div class="segment" role="radiogroup" aria-label="导出内容">
        <label><input type="radio" name="exportScope" value="full" ${state.exportScope === 'full' ? 'checked' : ''}/><span><svg class="i" aria-hidden="true"><use href="#i-layers"/></svg>完整画作</span></label>
        <label><input type="radio" name="exportScope" value="marks" ${state.exportScope === 'marks' ? 'checked' : ''}/><span><svg class="i" aria-hidden="true"><use href="#i-curve"/></svg>仅面纹</span></label>
      </div>
    </div>
    <label class="export-option" for="exportBgToggle">
      <span>纸张底色<small>关闭时保持透明背景</small></span>
      <span class="switch"><input type="checkbox" id="exportBgToggle" ${state.exportBackground ? 'checked' : ''}/><span class="track"></span></span>
    </label>
    <div class="export-buttons">
      <button type="button" class="btn btn-ghost" data-export="copy"><svg class="i" aria-hidden="true"><use href="#i-copy"/></svg>复制代码</button>
      <button type="button" class="btn btn-primary" data-export="download"><svg class="i" aria-hidden="true"><use href="#i-download"/></svg>下载 SVG</button>
    </div>
    <p class="export-note"><b>提示：</b>隐藏的部位不会写入导出文件；仅面纹模式保留虎头轮廓裁剪边界。水印与编辑手柄不会被包含。</p>
    <div class="keyboard-help">
      <span class="eyebrow">VECTOR SPEC</span>
      <p>1080 × 1350 output canvas · cubic Bézier paths<br/>ID prefix <kbd>tm-</kbd> · self-contained SVG export</p>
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
  updateHistoryUI();
  syncSeedUI(true);
}

export function showToast(html, duration = 2500) {
  window.clearTimeout(toastTimer);
  els.toastText.innerHTML = html;
  els.toast.classList.add('show');
  toastTimer = window.setTimeout(() => els.toast.classList.remove('show'), duration);
}

export function showTab(name) {
  if (!['mark', 'look', 'export'].includes(name)) name = 'mark';
  state.activeTab = name;
  els.tabButtons.forEach(btn => {
    const active = btn.dataset.tab === name;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  els.tabPanels.forEach(panel => panel.classList.toggle('active', panel.id === `panel-${name}`));
  if (name === 'mark') renderMarkPanel();
  if (name === 'look') renderLookPanel();
  if (name === 'export') renderExportPanel();
}
