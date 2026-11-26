/* ============================================================
   Canvas pointer interaction:
   - Select & Bézier node / handle editing + whole-mark drag
   - Freehand Brush tool (live mirrored tiger-blade strokes)
   - Pen Bézier vector path tool (click/drag anchors & handles)
   - Shape tool (diamond / crescent / oval primitives)
   - Smooth viewport zoom & Space/middle-click pan
   ============================================================ */

import { MAX_HISTORY } from './config.js';
import { clamp, round } from './utils.js';
import {
  buildBrushStroke,
  buildPath,
  buildShapeNodes,
  closestPointOnMark,
  copyNode,
  markBounds,
  nearestNodeIndex,
  splitNodeSegment
} from './geometry.js';
import {
  designSnapshot,
  els,
  getSelectedMark,
  getSelectedNode,
  history,
  state
} from './state.js';
import {
  renderMarkPanel,
  renderMarks,
  renderSelectionOverlay,
  renderToolOptions,
  renderUI,
  showTab,
  showToast,
  updateHistoryUI,
  updateMarkPathDom,
  updateViewportTransform
} from './renderer.js';
import {
  addCustomMark,
  pushHistory,
  splitMirroredMarkForSide
} from './actions.js';

let dragState = null;
let panState = null;
let brushDraft = null;
let shapeDraft = null;
let penDraft = null; // { nodes: [...], pulling: boolean, cursor: {x,y} }
let panModeHeld = false;
let nudgeHistoryAt = 0;

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 10;
const PAN_LIMIT_X = 360;
const PAN_LIMIT_Y = 440;

export function setPanMode(active) {
  panModeHeld = active;
  if (els.artboard) els.artboard.classList.toggle('is-panning', active);
}

function syncZoomOverlays() {
  if (state.selectedId && state.tool === 'select') renderSelectionOverlay();
  if (penDraft && penDraft.nodes.length) renderPenDraft();
}

export function setZoom(nextZoom, anchorSvg = null) {
  const prevZoom = state.zoom;
  let clamped = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
  if (Math.abs(clamped - 1) < 0.03 && !anchorSvg) clamped = 1;
  if (anchorSvg && Math.abs(clamped - prevZoom) > 1e-4) {
    const ratio = prevZoom / clamped;
    state.panX = clamp(320 - anchorSvg.x + (anchorSvg.x - 320 + state.panX) * ratio, -PAN_LIMIT_X, PAN_LIMIT_X);
    state.panY = clamp(400 - anchorSvg.y + (anchorSvg.y - 400 + state.panY) * ratio, -PAN_LIMIT_Y, PAN_LIMIT_Y);
  }
  state.zoom = clamped;
  updateViewportTransform();
  syncZoomOverlays();
}

export function stepZoom(direction) {
  const factor = direction > 0 ? 1.25 : 1 / 1.25;
  const next = round(state.zoom * factor, 3);
  setZoom(Math.abs(next - 1) < 0.06 ? 1 : next);
}

export function resetViewport({ notify = false } = {}) {
  state.zoom = 1;
  state.panX = 0;
  state.panY = 0;
  updateViewportTransform();
  syncZoomOverlays();
  if (notify) showToast('<b>已恢复默认视图</b> <span class="mono">100% · 居中</span>');
}

export function onCanvasWheel(evt) {
  evt.preventDefault();
  const anchor = rawSvgPointFromEvent(evt);
  const factor = evt.deltaY < 0 ? 1.15 : 1 / 1.15;
  setZoom(state.zoom * factor, anchor);
}

export function hasPenDraft() {
  return Boolean(penDraft && penDraft.nodes.length > 0);
}

export function clearDraftLayer() {
  if (els.draftLayer) els.draftLayer.innerHTML = '';
}

export function cancelActiveDraft() {
  brushDraft = null;
  shapeDraft = null;
  if (penDraft) {
    penDraft = null;
    window.removeEventListener('pointermove', onPenMove);
    window.removeEventListener('pointerup', onPenUp);
    if (state.tool === 'pen') renderToolOptions(0);
  }
  clearDraftLayer();
}

export function popPenAnchor() {
  if (!penDraft || !penDraft.nodes.length) return false;
  penDraft.nodes.pop();
  if (!penDraft.nodes.length) {
    penDraft = null;
    clearDraftLayer();
    renderToolOptions(0);
    return true;
  }
  renderPenDraft();
  renderToolOptions(penDraft.nodes.length);
  return true;
}

export function finishPenPath() {
  if (!penDraft || penDraft.nodes.length < 3) {
    cancelActiveDraft();
    return false;
  }
  const nodes = penDraft.nodes.map(copyNode);
  penDraft = null;
  window.removeEventListener('pointermove', onPenMove);
  window.removeEventListener('pointerup', onPenUp);
  clearDraftLayer();
  renderToolOptions(0);
  const mark = addCustomMark(nodes, { mirrored: state.mirrorMode });
  if (mark) {
    showToast(
      `<b>已创建钢笔路径</b> <span class="mono">${mark.nodes.length} 节点 · ${mark.mirrored ? '双侧镜像' : '单侧'}</span>`
    );
  }
  return true;
}

function rawSvgPointFromEvent(evt) {
  const ctm = els.faceSvg.getScreenCTM();
  if (!ctm) return { x: 320, y: 400 };
  const matrix = ctm.inverse();
  const pt = new DOMPoint(evt.clientX, evt.clientY).matrixTransform(matrix);
  return { x: pt.x, y: pt.y };
}

function svgPointFromEvent(evt) {
  const pt = rawSvgPointFromEvent(evt);
  return { x: clamp(pt.x, 2, 638), y: clamp(pt.y, 4, 796) };
}

function canonicalPointFromEvent(evt, mirrored) {
  const p = svgPointFromEvent(evt);
  return { x: mirrored ? 640 - p.x : p.x, y: p.y };
}

function closestByClass(target, className) {
  let el = target;
  while (el && el !== els.faceSvg) {
    if (el.classList && el.classList.contains(className)) return el;
    el = el.parentNode;
  }
  return null;
}

/* ---------------- Pan ---------------- */
function startPanDrag(evt) {
  evt.preventDefault();
  const ctm = els.faceSvg.getScreenCTM();
  const pxPerSvg = ctm ? Math.hypot(ctm.a, ctm.b) || 1 : 1;
  panState = {
    startX: evt.clientX,
    startY: evt.clientY,
    originPanX: state.panX,
    originPanY: state.panY,
    pxPerSvg
  };
  window.addEventListener('pointermove', onPanMove);
  window.addEventListener('pointerup', onPanUp, { once: true });
  window.addEventListener('pointercancel', onPanUp, { once: true });
}

function onPanMove(evt) {
  if (!panState) return;
  const dxSvg = (evt.clientX - panState.startX) / panState.pxPerSvg;
  const dySvg = (evt.clientY - panState.startY) / panState.pxPerSvg;
  state.panX = clamp(panState.originPanX + dxSvg, -PAN_LIMIT_X, PAN_LIMIT_X);
  state.panY = clamp(panState.originPanY + dySvg, -PAN_LIMIT_Y, PAN_LIMIT_Y);
  updateViewportTransform();
}

function onPanUp() {
  panState = null;
  window.removeEventListener('pointermove', onPanMove);
  window.removeEventListener('pointerup', onPanUp);
  window.removeEventListener('pointercancel', onPanUp);
}

/* ---------------- Brush Tool (B) ---------------- */
function renderDraftPath(d) {
  if (!els.draftLayer) return;
  if (!d) {
    els.draftLayer.innerHTML = '';
    return;
  }
  const mirrorMarkup = state.mirrorMode
    ? `<g transform="translate(640 0) scale(-1 1)"><path class="draft-mirror" d="${d}" fill="${state.ink}"/></g>`
    : '';
  els.draftLayer.innerHTML = `
    <g clip-path="url(#tm-head-clip)">
      <path class="draft-fill" d="${d}" fill="${state.ink}"/>
      ${mirrorMarkup}
    </g>
  `;
}

function startBrushDraw(evt) {
  evt.preventDefault();
  const pt = svgPointFromEvent(evt);
  brushDraft = { pts: [pt] };
  window.addEventListener('pointermove', onBrushMove);
  window.addEventListener('pointerup', onBrushUp, { once: true });
  window.addEventListener('pointercancel', onBrushUp, { once: true });
}

function onBrushMove(evt) {
  if (!brushDraft) return;
  evt.preventDefault();
  const pt = svgPointFromEvent(evt);
  const last = brushDraft.pts[brushDraft.pts.length - 1];
  if (Math.hypot(pt.x - last.x, pt.y - last.y) < 2.2 / Math.min(4, Math.max(1, state.zoom))) return;
  brushDraft.pts.push(pt);
  const nodes = buildBrushStroke(brushDraft.pts, state.brushSize, state.brushCap);
  if (nodes) renderDraftPath(buildPath(nodes));
}

function onBrushUp() {
  window.removeEventListener('pointermove', onBrushMove);
  window.removeEventListener('pointerup', onBrushUp);
  window.removeEventListener('pointercancel', onBrushUp);
  if (!brushDraft) return;
  const pts = brushDraft.pts;
  brushDraft = null;
  clearDraftLayer();
  if (pts.length < 2) return;
  const nodes = buildBrushStroke(pts, state.brushSize, state.brushCap);
  if (!nodes || nodes.length < 3) return;
  const mark = addCustomMark(nodes, { mirrored: state.mirrorMode });
  if (mark) {
    showToast(
      `<b>已绘制面纹</b> <span class="mono">${mark.mirrored ? '双侧镜像' : '单侧'} · 切至 V 可调节点</span>`
    );
  }
}

/* ---------------- Shape Tool (U) ---------------- */
function startShapeDraw(evt) {
  evt.preventDefault();
  const pt = svgPointFromEvent(evt);
  shapeDraft = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
  window.addEventListener('pointermove', onShapeMove);
  window.addEventListener('pointerup', onShapeUp, { once: true });
  window.addEventListener('pointercancel', onShapeUp, { once: true });
}

function onShapeMove(evt) {
  if (!shapeDraft) return;
  evt.preventDefault();
  const pt = svgPointFromEvent(evt);
  shapeDraft.x1 = pt.x;
  shapeDraft.y1 = pt.y;
  const nodes = buildShapeNodes(
    state.shapeKind,
    shapeDraft.x0,
    shapeDraft.y0,
    shapeDraft.x1,
    shapeDraft.y1
  );
  renderDraftPath(buildPath(nodes));
}

function onShapeUp() {
  window.removeEventListener('pointermove', onShapeMove);
  window.removeEventListener('pointerup', onShapeUp);
  window.removeEventListener('pointercancel', onShapeUp);
  if (!shapeDraft) return;
  const { x0, y0, x1, y1 } = shapeDraft;
  shapeDraft = null;
  clearDraftLayer();
  if (Math.hypot(x1 - x0, y1 - y0) < 6 / Math.max(1, state.zoom)) return;
  const nodes = buildShapeNodes(state.shapeKind, x0, y0, x1, y1);
  const mark = addCustomMark(nodes, { mirrored: state.mirrorMode });
  if (mark) {
    showToast(`<b>已新建形状路径</b> <span class="mono">${mark.mirrored ? '双侧镜像' : '单侧'}</span>`);
  }
}

/* ---------------- Pen Bézier Tool (P) ---------------- */
function buildOpenPenPath(nodes, cursor) {
  if (!nodes.length) return '';
  let d = `M${round(nodes[0].x)},${round(nodes[0].y)}`;
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const c1x = a.x + (a.hOut?.x || 0);
    const c1y = a.y + (a.hOut?.y || 0);
    const c2x = b.x + (b.hIn?.x || 0);
    const c2y = b.y + (b.hIn?.y || 0);
    d += `C${round(c1x)},${round(c1y)} ${round(c2x)},${round(c2y)} ${round(b.x)},${round(b.y)}`;
  }
  if (cursor && nodes.length >= 1) {
    const last = nodes[nodes.length - 1];
    const c1x = last.x + (last.hOut?.x || 0);
    const c1y = last.y + (last.hOut?.y || 0);
    d += `C${round(c1x)},${round(c1y)} ${round(cursor.x)},${round(cursor.y)} ${round(cursor.x)},${round(cursor.y)}`;
  }
  return d;
}

function renderPenDraft() {
  if (!els.draftLayer || !penDraft || !penDraft.nodes.length) {
    clearDraftLayer();
    return;
  }
  const { nodes, cursor } = penDraft;
  const d = buildOpenPenPath(nodes, penDraft.pulling ? null : cursor);
  const invZoom = 1 / Math.max(0.65, state.zoom);
  const startR = round(5.5 * invZoom, 2);
  const anchorR = round(4 * invZoom, 2);
  const handleR = round(3.6 * invZoom, 2);
  const anchors = nodes
    .map(
      (n, i) =>
        `<circle class="draft-anchor${i === 0 ? ' start' : ''}" cx="${round(n.x)}" cy="${round(n.y)}" r="${i === 0 ? startR : anchorR}"/>`
    )
    .join('');

  const last = nodes[nodes.length - 1];
  let handleMarkup = '';
  if (last && Math.hypot(last.hOut.x, last.hOut.y) > 1.2 * invZoom) {
    const hx = last.x + last.hOut.x;
    const hy = last.y + last.hOut.y;
    const ix = last.x + last.hIn.x;
    const iy = last.y + last.hIn.y;
    handleMarkup = `
      <line class="node-handle-line" x1="${round(ix)}" y1="${round(iy)}" x2="${round(hx)}" y2="${round(hy)}"/>
      <circle class="handle-dot" cx="${round(hx)}" cy="${round(hy)}" r="${handleR}"/>
      <circle class="handle-dot" cx="${round(ix)}" cy="${round(iy)}" r="${handleR}"/>
    `;
  }

  const mirrorMarkup = state.mirrorMode
    ? `<g transform="translate(640 0) scale(-1 1)"><path class="draft-pen-mirror" d="${d}"/></g>`
    : '';

  els.draftLayer.innerHTML = `
    <path class="draft-pen-line" d="${d}"/>
    ${mirrorMarkup}
    ${handleMarkup}
    ${anchors}
  `;
}

function handlePenPointerDown(evt) {
  evt.preventDefault();
  const pt = svgPointFromEvent(evt);
  if (!penDraft) {
    penDraft = {
      nodes: [{ x: pt.x, y: pt.y, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: true }],
      pulling: true,
      cursor: pt
    };
    window.addEventListener('pointermove', onPenMove);
    window.addEventListener('pointerup', onPenUp, { once: true });
    renderPenDraft();
    renderToolOptions(1);
    return;
  }

  // Click near the first anchor closes the SVG path!
  const first = penDraft.nodes[0];
  const closeThreshold = 14 / Math.max(0.65, state.zoom);
  if (penDraft.nodes.length >= 3 && Math.hypot(pt.x - first.x, pt.y - first.y) < closeThreshold) {
    finishPenPath();
    return;
  }

  penDraft.nodes.push({
    x: pt.x,
    y: pt.y,
    hIn: { x: 0, y: 0 },
    hOut: { x: 0, y: 0 },
    smooth: true
  });
  penDraft.pulling = true;
  penDraft.cursor = pt;
  window.addEventListener('pointerup', onPenUp, { once: true });
  renderPenDraft();
  renderToolOptions(penDraft.nodes.length);
}

function onPenMove(evt) {
  if (!penDraft) return;
  const pt = svgPointFromEvent(evt);
  penDraft.cursor = pt;
  if (penDraft.pulling) {
    const last = penDraft.nodes[penDraft.nodes.length - 1];
    const vx = pt.x - last.x;
    const vy = pt.y - last.y;
    if (Math.hypot(vx, vy) > 2.5 / Math.max(0.65, state.zoom)) {
      last.hOut = { x: vx, y: vy };
      last.hIn = { x: -vx, y: -vy };
      last.smooth = true;
    }
  }
  renderPenDraft();
}

function onPenUp() {
  if (!penDraft) return;
  penDraft.pulling = false;
  renderPenDraft();
}

/* ---------------- Select & Node Editing (V) ---------------- */
function startPointerDrag(evt, { type, mark, nodeIndex = 0, handle = null, mirrored }) {
  try {
    els.faceSvg.setPointerCapture(evt.pointerId);
  } catch (err) {
    // Pointer capture is optional.
  }
  const pointer = canonicalPointFromEvent(evt, mirrored);
  const startNodes =
    type === 'mark' || type === 'rotate' || type === 'scale'
      ? mark.nodes.map(copyNode)
      : null;
  const startBounds = startNodes ? markBounds(startNodes) : null;
  dragState = {
    type,
    markId: mark.id,
    nodeIndex,
    handle,
    mirrored,
    pointer,
    startNode: mark.nodes[nodeIndex] ? copyNode(mark.nodes[nodeIndex]) : null,
    startNodes,
    startBounds,
    startAngle: startBounds
      ? Math.atan2(pointer.y - startBounds.cy, pointer.x - startBounds.cx)
      : 0,
    startDist: startBounds
      ? Math.max(4, Math.hypot(pointer.x - startBounds.cx, pointer.y - startBounds.cy))
      : 1,
    startPointer: pointer,
    moved: false,
    snapshot: designSnapshot(),
    altBroke: false
  };
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp, { once: true });
  window.addEventListener('pointercancel', onPointerUp, { once: true });
}

function prepareMarkForEdit(mark, side) {
  // If Mirror Mode is OFF and user edits a mirrored mark, split into two independent halves
  // right before drag begins (captured by dragState.snapshot for seamless Ctrl+Z undo!).
  if (!state.mirrorMode && mark.mirrored !== false) {
    const snap = designSnapshot();
    const active = splitMirroredMarkForSide(mark, side);
    return { activeMark: active, mirroredCoord: false, preSplitSnap: snap };
  }
  return { activeMark: mark, mirroredCoord: side === 'mirror', preSplitSnap: null };
}

export function onCanvasPointerDown(evt) {
  if (evt.button === 1 || ((evt.ctrlKey || panModeHeld) && evt.button === 0)) {
    startPanDrag(evt);
    return;
  }
  if (evt.button !== undefined && evt.button !== 0) return;

  if (state.tool === 'brush') { startBrushDraw(evt); return; }
  if (state.tool === 'shape') { startShapeDraw(evt); return; }
  if (state.tool === 'pen') { handlePenPointerDown(evt); return; }

  const target = evt.target;
  const transformEl = closestByClass(target, 'transform-btn');
  const handleEl = closestByClass(target, 'handle-hit');
  const nodeEl = closestByClass(target, 'node-hit');
  const selectedFillEl = closestByClass(target, 'mark-selected-fill');
  const pathEl = closestByClass(target, 'mark-path');

  if (transformEl) {
    evt.preventDefault();
    const mark = state.marks.find(m => m.id === transformEl.dataset.markId);
    if (!mark) return;
    const side = transformEl.dataset.side;
    const mode = transformEl.dataset.transform === 'rotate' ? 'rotate' : 'scale';
    state.selectedId = mark.id;
    const { activeMark, mirroredCoord, preSplitSnap } = prepareMarkForEdit(mark, side);
    renderSelectionOverlay();
    renderMarkPanel();
    startPointerDrag(evt, {
      type: mode,
      mark: activeMark,
      nodeIndex: state.selectedNode,
      mirrored: mirroredCoord
    });
    if (preSplitSnap && dragState) dragState.snapshot = preSplitSnap;
    return;
  }

  if (handleEl) {
    evt.preventDefault();
    const mark = state.marks.find(m => m.id === handleEl.dataset.markId);
    if (!mark) return;
    const side = handleEl.dataset.side;
    const nodeIndex = clamp(Number(handleEl.dataset.node), 0, mark.nodes.length - 1);
    state.selectedId = mark.id;
    state.selectedNode = nodeIndex;
    const { activeMark, mirroredCoord, preSplitSnap } = prepareMarkForEdit(mark, side);
    const activeHandle =
      preSplitSnap && side === 'mirror'
        ? handleEl.dataset.handle === 'in'
          ? 'out'
          : 'in'
        : handleEl.dataset.handle;
    renderSelectionOverlay();
    renderMarkPanel();
    startPointerDrag(evt, {
      type: 'handle',
      mark: activeMark,
      nodeIndex: state.selectedNode,
      handle: activeHandle,
      mirrored: mirroredCoord
    });
    if (preSplitSnap && dragState) dragState.snapshot = preSplitSnap;
    return;
  }

  if (nodeEl) {
    evt.preventDefault();
    const mark = state.marks.find(m => m.id === nodeEl.dataset.markId);
    if (!mark) return;
    const side = nodeEl.dataset.side;
    const nodeIndex = clamp(Number(nodeEl.dataset.node), 0, mark.nodes.length - 1);
    state.selectedId = mark.id;
    state.selectedNode = nodeIndex;
    const { activeMark, mirroredCoord, preSplitSnap } = prepareMarkForEdit(mark, side);
    renderSelectionOverlay();
    renderMarkPanel();
    startPointerDrag(evt, {
      type: 'node',
      mark: activeMark,
      nodeIndex: state.selectedNode,
      mirrored: mirroredCoord
    });
    if (preSplitSnap && dragState) dragState.snapshot = preSplitSnap;
    return;
  }

  if (selectedFillEl) {
    evt.preventDefault();
    const mark = state.marks.find(m => m.id === selectedFillEl.dataset.markId);
    if (!mark) return;
    const side = selectedFillEl.dataset.side;
    const { activeMark, mirroredCoord, preSplitSnap } = prepareMarkForEdit(mark, side);
    startPointerDrag(evt, {
      type: 'mark',
      mark: activeMark,
      nodeIndex: state.selectedNode,
      mirrored: mirroredCoord
    });
    if (preSplitSnap && dragState) dragState.snapshot = preSplitSnap;
    return;
  }

  if (pathEl) {
    evt.preventDefault();
    const mark = state.marks.find(m => m.id === pathEl.dataset.markId);
    if (!mark) return;
    const side = pathEl.dataset.side;
    const hit = canonicalPointFromEvent(evt, side === 'mirror');
    state.selectedId = mark.id;
    state.selectedNode = nearestNodeIndex(mark, hit);
    const { activeMark, mirroredCoord, preSplitSnap } = prepareMarkForEdit(mark, side);
    showTab('mark');
    renderSelectionOverlay();
    renderMarkPanel();
    startPointerDrag(evt, {
      type: 'mark',
      mark: activeMark,
      nodeIndex: state.selectedNode,
      mirrored: mirroredCoord
    });
    if (preSplitSnap && dragState) dragState.snapshot = preSplitSnap;
    return;
  }

  if (state.selectedId) {
    state.selectedId = null;
    state.selectedNode = 0;
    renderSelectionOverlay();
    renderMarkPanel();
  }
}

function onPointerMove(evt) {
  if (!dragState) return;
  const mark = state.marks.find(m => m.id === dragState.markId);
  if (!mark) return;
  const current = canonicalPointFromEvent(evt, dragState.mirrored);
  const dx = current.x - dragState.startPointer.x;
  const dy = current.y - dragState.startPointer.y;
  if (!dragState.moved) {
    if (Math.hypot(dx, dy) < 1.6 / Math.max(0.65, state.zoom)) return;
    dragState.moved = true;
    history.past.push(dragState.snapshot);
    if (history.past.length > MAX_HISTORY) history.past.shift();
    history.future.length = 0;
    updateHistoryUI();
  }
  evt.preventDefault();

  let statusReadout = null;

  if (dragState.type === 'mark') {
    for (let i = 0; i < mark.nodes.length; i++) {
      mark.nodes[i].x = clamp(dragState.startNodes[i].x + dx, 2, 638);
      mark.nodes[i].y = clamp(dragState.startNodes[i].y + dy, 4, 796);
    }
  } else if (dragState.type === 'rotate') {
    const { cx, cy } = dragState.startBounds;
    const curAngle = Math.atan2(current.y - cy, current.x - cx);
    let delta = curAngle - dragState.startAngle;
    if (evt.shiftKey) {
      const snap = Math.PI / 12; // 15 deg
      delta = Math.round(delta / snap) * snap;
    }
    const cos = Math.cos(delta);
    const sin = Math.sin(delta);
    for (let i = 0; i < mark.nodes.length; i++) {
      const s = dragState.startNodes[i];
      const rx = s.x - cx;
      const ry = s.y - cy;
      mark.nodes[i].x = clamp(cx + rx * cos - ry * sin, 2, 638);
      mark.nodes[i].y = clamp(cy + rx * sin + ry * cos, 4, 796);
      mark.nodes[i].hIn = {
        x: s.hIn.x * cos - s.hIn.y * sin,
        y: s.hIn.x * sin + s.hIn.y * cos
      };
      mark.nodes[i].hOut = {
        x: s.hOut.x * cos - s.hOut.y * sin,
        y: s.hOut.x * sin + s.hOut.y * cos
      };
    }
    let deg = ((delta * 180) / Math.PI) % 360;
    if (deg > 180) deg -= 360;
    if (deg < -180) deg += 360;
    if (dragState.mirrored) deg = -deg;
    statusReadout = `旋转 ${deg >= 0 ? '+' : ''}${round(deg, 1).toFixed(1)}°`;
  } else if (dragState.type === 'scale') {
    const { cx, cy } = dragState.startBounds;
    let sx;
    let sy;
    if (evt.altKey) {
      const startDx = dragState.startPointer.x - cx;
      const startDy = dragState.startPointer.y - cy;
      const curDx = current.x - cx;
      const curDy = current.y - cy;
      sx = Math.abs(startDx) > 3 ? clamp(curDx / startDx, 0.18, 4.5) : 1;
      sy = Math.abs(startDy) > 3 ? clamp(curDy / startDy, 0.18, 4.5) : 1;
      statusReadout = `缩放 ${Math.round(sx * 100)}% × ${Math.round(sy * 100)}%`;
    } else {
      const curDist = Math.hypot(current.x - cx, current.y - cy);
      const ratio = clamp(curDist / dragState.startDist, 0.18, 4.5);
      sx = ratio;
      sy = ratio;
      statusReadout = `缩放 ${Math.round(ratio * 100)}%`;
    }
    for (let i = 0; i < mark.nodes.length; i++) {
      const s = dragState.startNodes[i];
      mark.nodes[i].x = clamp(cx + (s.x - cx) * sx, 2, 638);
      mark.nodes[i].y = clamp(cy + (s.y - cy) * sy, 4, 796);
      mark.nodes[i].hIn = { x: s.hIn.x * sx, y: s.hIn.y * sy };
      mark.nodes[i].hOut = { x: s.hOut.x * sx, y: s.hOut.y * sy };
    }
  } else if (dragState.type === 'node') {
    const node = mark.nodes[dragState.nodeIndex];
    node.x = clamp(dragState.startNode.x + dx, 2, 638);
    node.y = clamp(dragState.startNode.y + dy, 4, 796);
  } else {
    const node = mark.nodes[dragState.nodeIndex];
    const key = dragState.handle === 'in' ? 'hIn' : 'hOut';
    const oppositeKey = key === 'hIn' ? 'hOut' : 'hIn';
    const startVec = dragState.startNode[key];
    const vec = { x: startVec.x + dx, y: startVec.y + dy };
    if (node.smooth !== false && evt.altKey && !dragState.altBroke) {
      node.smooth = false;
      dragState.altBroke = true;
    }
    node[key] = vec;
    if (node.smooth !== false) {
      const mag = Math.hypot(vec.x, vec.y);
      const oppMag = Math.hypot(
        dragState.startNode[oppositeKey].x,
        dragState.startNode[oppositeKey].y
      );
      if (mag > 0.01) {
        const length = Math.max(4, oppMag || mag * 0.82);
        node[oppositeKey] = {
          x: (-vec.x / mag) * length,
          y: (-vec.y / mag) * length
        };
      }
    }
  }

  updateMarkPathDom(mark);
  renderSelectionOverlay();
  const node = mark.nodes[state.selectedNode];
  const coord = els.markPanelContent.querySelector('.node-toolbar-head .coord');
  if (coord) {
    if (statusReadout) {
      coord.textContent = statusReadout;
    } else if (node) {
      coord.textContent = `X ${round(node.x, 1).toFixed(1)} · Y ${round(node.y, 1).toFixed(1)}`;
    }
  }
}

function onPointerUp() {
  if (!dragState) return;
  const hadMoved = dragState.moved;
  const mark = state.marks.find(m => m.id === dragState.markId);
  dragState = null;
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  window.removeEventListener('pointercancel', onPointerUp);
  if (mark) {
    updateMarkPathDom(mark);
    renderSelectionOverlay();
    renderMarkPanel();
  }
  if (hadMoved) updateHistoryUI();
}

export function onCanvasDoubleClick(evt) {
  if (state.tool === 'pen' && hasPenDraft()) {
    evt.preventDefault();
    // Double-click placed an extra duplicate point on pointerdown; trim it if close
    if (penDraft && penDraft.nodes.length >= 4) {
      const n = penDraft.nodes.length;
      const a = penDraft.nodes[n - 1];
      const b = penDraft.nodes[n - 2];
      if (Math.hypot(a.x - b.x, a.y - b.y) < 10) penDraft.nodes.pop();
    }
    finishPenPath();
    return;
  }
  if (state.tool !== 'select') return;
  const pathEl =
    closestByClass(evt.target, 'mark-selected-fill') || closestByClass(evt.target, 'mark-path');
  if (!pathEl) return;
  const mark = state.marks.find(m => m.id === pathEl.dataset.markId);
  if (!mark) return;
  evt.preventDefault();
  const mirrored = pathEl.dataset.side === 'mirror';
  const pt = canonicalPointFromEvent(evt, mirrored);
  const closest = closestPointOnMark(mark, pt);
  if (closest.distance > 96 / Math.max(0.65, state.zoom)) return;
  pushHistory();
  state.selectedId = mark.id;
  const newIndex = splitNodeSegment(mark, closest.seg, closest.t);
  state.selectedNode = newIndex;
  showTab('mark');
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已在边缘插入节点</b> <span class="mono">拖动即可微调弧度</span>');
}

export function nudgeSelectedNode(dx, dy) {
  const mark = getSelectedMark();
  const node = getSelectedNode(mark);
  if (!node) return;
  const now = Date.now();
  if (now - nudgeHistoryAt > 650) {
    pushHistory();
    nudgeHistoryAt = now;
  }
  node.x = clamp(node.x + dx, 2, 638);
  node.y = clamp(node.y + dy, 4, 796);
  updateMarkPathDom(mark);
  renderSelectionOverlay();
  renderMarkPanel();
}
