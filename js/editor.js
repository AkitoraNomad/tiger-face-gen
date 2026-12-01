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
  closestPointOnFurEdge,
  closestPointOnMark,
  copyNode,
  isFurNodeCenterLocked,
  isFurNodePinned,
  markBounds,
  nearestNodeIndex,
  splitFurEdgeSegment,
  splitNodeSegment
} from './geometry.js';
import {
  designSnapshot,
  els,
  getSelectedEyePatch,
  getSelectedEyePatchNode,
  getSelectedMark,
  getSelectedNode,
  history,
  state
} from './state.js';
import {
  renderEyePatch,
  renderFurMask,
  renderMarkPanel,
  renderMarks,
  renderSelectionOverlay,
  renderToolOptions,
  renderUI,
  showTab,
  showToast,
  updateEyePatchDom,
  updateFurMaskDom,
  updateHistoryUI,
  updateMarkPathDom,
  updateViewportTransform
} from './renderer.js';
import {
  addCustomMark,
  pushHistory,
  selectFurMask,
  splitEyePatchForSide,
  splitFurMaskForSingleSide,
  splitMirroredMarkForSide
} from './actions.js';

let dragState = null;
let panState = null;
let brushDraft = null;
let shapeDraft = null;
let penDraft = null; // { nodes: [...], pulling: boolean, cursor: {x,y} }
let panModeHeld = false;
let nudgeHistoryAt = 0;
let zoomOverlayRaf = 0;
let wheelSession = { mode: null, lastAt: 0 };
let safariGesture = null;

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 10;
const PAN_LIMIT_X = 360;
const PAN_LIMIT_Y = 440;
const WHEEL_SESSION_MS = 180;

export function setPanMode(active) {
  panModeHeld = active;
  if (els.artboard) els.artboard.classList.toggle('is-panning', active);
}

function syncZoomOverlays() {
  if (
    (state.selectedId || state.furMaskSelected || state.eyePatchSelectedId) &&
    state.tool === 'select'
  ) {
    renderSelectionOverlay();
  }
  if (penDraft && penDraft.nodes.length) renderPenDraft();
}

function scheduleZoomOverlaySync() {
  if (zoomOverlayRaf) return;
  zoomOverlayRaf = window.requestAnimationFrame(() => {
    zoomOverlayRaf = 0;
    syncZoomOverlays();
  });
}

export function setZoom(nextZoom, anchorSvg = null, { deferOverlay = false } = {}) {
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
  if (deferOverlay) scheduleZoomOverlaySync();
  else syncZoomOverlays();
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

function normalizeWheelDelta(delta, deltaMode) {
  if (deltaMode === 1) return delta * 32; // DOM_DELTA_LINE (e.g. Firefox ±3 lines ≈ ±96px)
  if (deltaMode === 2) return delta * 320; // DOM_DELTA_PAGE
  return delta; // DOM_DELTA_PIXEL
}

/* Classify wheel stream into Mode A gestures:
   - 'pinch': trackpad pinch-to-zoom (ctrlKey/metaKey) -> continuous fine zoom
   - 'pan':   trackpad two-finger scroll -> smooth 1:1 canvas pan
   - 'wheel': discrete mouse wheel -> cursor-anchored zoom */
export function classifyWheelGesture(evt, now = performance.now(), session = wheelSession) {
  if (evt.ctrlKey || evt.metaKey) return 'pinch';

  const isContinuation = session.mode && now - session.lastAt < WHEEL_SESSION_MS;
  if (isContinuation) {
    // If horizontal motion appears mid-stream, treat as trackpad two-finger pan
    if (Math.abs(evt.deltaX || 0) > 0 && evt.deltaMode === 0) return 'pan';
    if (session.mode === 'pan' || session.mode === 'wheel') return session.mode;
  }

  if (evt.deltaMode !== 0) return 'wheel';
  const ax = Math.abs(evt.deltaX || 0);
  const ay = Math.abs(evt.deltaY || 0);
  if (ax > 0) return 'pan';
  if (!Number.isInteger(evt.deltaY)) return 'pan';
  if (ay > 0 && ay < 45) return 'pan';
  // Classic discrete mouse wheels report exact multiples of 100 or 120 px (or 53 on some Linux setups)
  if (ay >= 45 && (ay % 100 === 0 || ay % 120 === 0 || ay === 53)) return 'wheel';
  return 'pan';
}

export function onCanvasWheel(evt) {
  evt.preventDefault();
  const now = performance.now();
  const mode = classifyWheelGesture(evt, now, wheelSession);
  wheelSession.mode = mode;
  wheelSession.lastAt = now;

  const dx = normalizeWheelDelta(evt.deltaX || 0, evt.deltaMode);
  const dy = normalizeWheelDelta(evt.deltaY || 0, evt.deltaMode);

  if (mode === 'pan') {
    if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
    const ctm = els.faceSvg?.getScreenCTM();
    const pxPerSvg = ctm ? Math.hypot(ctm.a, ctm.b) || 1 : 1;
    state.panX = clamp(state.panX - dx / pxPerSvg, -PAN_LIMIT_X, PAN_LIMIT_X);
    state.panY = clamp(state.panY - dy / pxPerSvg, -PAN_LIMIT_Y, PAN_LIMIT_Y);
    updateViewportTransform();
    return;
  }

  if (Math.abs(dy) < 0.01) return;
  const anchor = rawSvgPointFromEvent(evt);
  const clampedDy = clamp(dy, -120, 120);
  const isFinePinch = mode === 'pinch' && evt.deltaMode === 0 && Math.abs(dy) < 50;
  const sensitivity = isFinePinch ? 0.0085 : 0.0018;
  const factor = Math.exp(-clampedDy * sensitivity);
  setZoom(state.zoom * factor, anchor, { deferOverlay: true });
}

/* Safari trackpad native pinch gesture support */
export function onCanvasGestureStart(evt) {
  evt.preventDefault();
  safariGesture = {
    startZoom: state.zoom,
    anchor: rawSvgPointFromEvent(evt)
  };
}

export function onCanvasGestureChange(evt) {
  evt.preventDefault();
  if (!safariGesture) return;
  const next = safariGesture.startZoom * (evt.scale || 1);
  setZoom(next, safariGesture.anchor, { deferOverlay: true });
}

export function onCanvasGestureEnd(evt) {
  evt.preventDefault();
  safariGesture = null;
  syncZoomOverlays();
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
      nodes: [
        { x: pt.x, y: pt.y, hIn: { x: 0, y: 0 }, hOut: { x: 0, y: 0 }, smooth: false, straight: true }
      ],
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
    smooth: false,
    straight: true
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
      last.straight = false;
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
function startPointerDrag(
  evt,
  { type, mark = null, targetKind = 'mark', nodeIndex = 0, handle = null, mirrored }
) {
  try {
    els.faceSvg.setPointerCapture(evt.pointerId);
  } catch (err) {
    // Pointer capture is optional.
  }
  const pointer = canonicalPointFromEvent(evt, mirrored);
  const isFurDrag = type === 'fur-node' || type === 'fur-handle';
  const startNodes =
    !isFurDrag && (type === 'mark' || type === 'rotate' || type === 'scale') && mark
      ? mark.nodes.map(copyNode)
      : null;
  const startBounds = startNodes ? markBounds(startNodes) : null;
  const sourceNode = isFurDrag
    ? state.furMask.nodes[nodeIndex]
    : mark?.nodes[nodeIndex];
  dragState = {
    type,
    targetKind,
    markId: mark ? mark.id : null,
    nodeIndex,
    handle,
    mirrored,
    pointer,
    startNode: sourceNode ? copyNode(sourceNode) : null,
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

function resolveEditableShape(el) {
  if (!el) return null;
  if (el.dataset.eyePatchId) {
    const shape = state.eyePatch.shapes.find(s => s.id === el.dataset.eyePatchId);
    return shape ? { targetKind: 'eye-patch', shape } : null;
  }
  if (el.dataset.markId) {
    const shape = state.marks.find(m => m.id === el.dataset.markId);
    return shape ? { targetKind: 'mark', shape } : null;
  }
  return null;
}

function prepareShapeForEdit(targetKind, shape, side) {
  if (!state.mirrorMode && shape.mirrored !== false) {
    const snap = designSnapshot();
    const active =
      targetKind === 'eye-patch'
        ? splitEyePatchForSide(shape, side)
        : splitMirroredMarkForSide(shape, side);
    return { activeMark: active, mirroredCoord: false, preSplitSnap: snap };
  }
  return { activeMark: shape, mirroredCoord: side === 'mirror', preSplitSnap: null };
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
  const furHandleEl = closestByClass(target, 'fur-handle-hit');
  const furNodeEl = closestByClass(target, 'fur-node-hit');
  const furEdgeEl = closestByClass(target, 'fur-edge-hit');
  const furMaskEl = closestByClass(target, 'fur-mask-path');
  const eyePatchEl = closestByClass(target, 'eye-patch-path');
  const transformEl = closestByClass(target, 'transform-btn');
  const handleEl = closestByClass(target, 'handle-hit');
  const nodeEl = closestByClass(target, 'node-hit');
  const selectedFillEl = closestByClass(target, 'mark-selected-fill');
  const pathEl = closestByClass(target, 'mark-path');

  if (furHandleEl) {
    evt.preventDefault();
    const fur = state.furMask;
    const side = furHandleEl.dataset.side;
    const rawIdx = clamp(Number(furHandleEl.dataset.furNode), 0, fur.nodes.length - 1);
    if (isFurNodePinned(fur, rawIdx)) return;
    state.selectedId = null;
    state.furMaskSelected = true;
    state.furMaskSelectedNode = rawIdx;

    let activeIdx = rawIdx;
    let mirroredCoord = side === 'mirror';
    let activeHandle = furHandleEl.dataset.handle;
    let preSplitSnap = null;
    if (!state.mirrorMode && fur.mirrored !== false) {
      preSplitSnap = designSnapshot();
      const split = splitFurMaskForSingleSide(side);
      activeIdx = split.nodeIndex;
      mirroredCoord = false;
      if (side === 'mirror') activeHandle = activeHandle === 'in' ? 'out' : 'in';
    }
    renderSelectionOverlay();
    renderMarkPanel();
    startPointerDrag(evt, {
      type: 'fur-handle',
      nodeIndex: activeIdx,
      handle: activeHandle,
      mirrored: mirroredCoord
    });
    if (preSplitSnap && dragState) dragState.snapshot = preSplitSnap;
    return;
  }

  if (furNodeEl) {
    evt.preventDefault();
    const fur = state.furMask;
    const side = furNodeEl.dataset.side;
    const rawIdx = clamp(Number(furNodeEl.dataset.furNode), 0, fur.nodes.length - 1);
    if (isFurNodePinned(fur, rawIdx)) return;
    state.selectedId = null;
    state.furMaskSelected = true;
    state.furMaskSelectedNode = rawIdx;

    let activeIdx = rawIdx;
    let mirroredCoord = side === 'mirror';
    let preSplitSnap = null;
    if (!state.mirrorMode && fur.mirrored !== false) {
      preSplitSnap = designSnapshot();
      const split = splitFurMaskForSingleSide(side);
      activeIdx = split.nodeIndex;
      mirroredCoord = false;
    }
    renderSelectionOverlay();
    renderMarkPanel();
    startPointerDrag(evt, {
      type: 'fur-node',
      nodeIndex: activeIdx,
      mirrored: mirroredCoord
    });
    if (preSplitSnap && dragState) dragState.snapshot = preSplitSnap;
    return;
  }

  if (furEdgeEl) {
    // Clicking the edge selects nearest editable node (double-click inserts a node); never moves whole layer.
    evt.preventDefault();
    const fur = state.furMask;
    const side = furEdgeEl.dataset.side;
    const hit = canonicalPointFromEvent(evt, side === 'mirror');
    let bestIdx = 1;
    let bestD = Infinity;
    for (let i = 0; i < fur.nodes.length; i++) {
      if (isFurNodePinned(fur, i)) continue;
      const d = (fur.nodes[i].x - hit.x) ** 2 + (fur.nodes[i].y - hit.y) ** 2;
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    selectFurMask({ tab: true, node: bestIdx });
    return;
  }

  if (transformEl) {
    evt.preventDefault();
    const resolved = resolveEditableShape(transformEl);
    if (!resolved) return;
    const { targetKind, shape } = resolved;
    const side = transformEl.dataset.side;
    const mode = transformEl.dataset.transform === 'rotate' ? 'rotate' : 'scale';
    state.furMaskSelected = false;
    if (targetKind === 'eye-patch') {
      state.selectedId = null;
      state.eyePatchSelectedId = shape.id;
    } else {
      state.eyePatchSelectedId = null;
      state.selectedId = shape.id;
    }
    const { activeMark, mirroredCoord, preSplitSnap } = prepareShapeForEdit(targetKind, shape, side);
    renderSelectionOverlay();
    renderMarkPanel();
    startPointerDrag(evt, {
      type: mode,
      targetKind,
      mark: activeMark,
      nodeIndex: targetKind === 'eye-patch' ? state.eyePatchSelectedNode : state.selectedNode,
      mirrored: mirroredCoord
    });
    if (preSplitSnap && dragState) dragState.snapshot = preSplitSnap;
    return;
  }

  if (handleEl) {
    evt.preventDefault();
    const resolved = resolveEditableShape(handleEl);
    if (!resolved) return;
    const { targetKind, shape } = resolved;
    const side = handleEl.dataset.side;
    const nodeIndex = clamp(Number(handleEl.dataset.node), 0, shape.nodes.length - 1);
    state.furMaskSelected = false;
    if (targetKind === 'eye-patch') {
      state.selectedId = null;
      state.eyePatchSelectedId = shape.id;
      state.eyePatchSelectedNode = nodeIndex;
    } else {
      state.eyePatchSelectedId = null;
      state.selectedId = shape.id;
      state.selectedNode = nodeIndex;
    }
    const { activeMark, mirroredCoord, preSplitSnap } = prepareShapeForEdit(targetKind, shape, side);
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
      targetKind,
      mark: activeMark,
      nodeIndex: targetKind === 'eye-patch' ? state.eyePatchSelectedNode : state.selectedNode,
      handle: activeHandle,
      mirrored: mirroredCoord
    });
    if (preSplitSnap && dragState) dragState.snapshot = preSplitSnap;
    return;
  }

  if (nodeEl) {
    evt.preventDefault();
    const resolved = resolveEditableShape(nodeEl);
    if (!resolved) return;
    const { targetKind, shape } = resolved;
    const side = nodeEl.dataset.side;
    const nodeIndex = clamp(Number(nodeEl.dataset.node), 0, shape.nodes.length - 1);
    state.furMaskSelected = false;
    if (targetKind === 'eye-patch') {
      state.selectedId = null;
      state.eyePatchSelectedId = shape.id;
      state.eyePatchSelectedNode = nodeIndex;
    } else {
      state.eyePatchSelectedId = null;
      state.selectedId = shape.id;
      state.selectedNode = nodeIndex;
    }
    const { activeMark, mirroredCoord, preSplitSnap } = prepareShapeForEdit(targetKind, shape, side);
    renderSelectionOverlay();
    renderMarkPanel();
    startPointerDrag(evt, {
      type: 'node',
      targetKind,
      mark: activeMark,
      nodeIndex: targetKind === 'eye-patch' ? state.eyePatchSelectedNode : state.selectedNode,
      mirrored: mirroredCoord
    });
    if (preSplitSnap && dragState) dragState.snapshot = preSplitSnap;
    return;
  }

  if (selectedFillEl) {
    evt.preventDefault();
    const resolved = resolveEditableShape(selectedFillEl);
    if (!resolved) return;
    const { targetKind, shape } = resolved;
    const side = selectedFillEl.dataset.side;
    const { activeMark, mirroredCoord, preSplitSnap } = prepareShapeForEdit(targetKind, shape, side);
    startPointerDrag(evt, {
      type: 'mark',
      targetKind,
      mark: activeMark,
      nodeIndex: targetKind === 'eye-patch' ? state.eyePatchSelectedNode : state.selectedNode,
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
    state.furMaskSelected = false;
    state.eyePatchSelectedId = null;
    state.selectedId = mark.id;
    state.selectedNode = nearestNodeIndex(mark, hit);
    const { activeMark, mirroredCoord, preSplitSnap } = prepareShapeForEdit('mark', mark, side);
    showTab('mark');
    renderSelectionOverlay();
    renderMarkPanel();
    startPointerDrag(evt, {
      type: 'mark',
      targetKind: 'mark',
      mark: activeMark,
      nodeIndex: state.selectedNode,
      mirrored: mirroredCoord
    });
    if (preSplitSnap && dragState) dragState.snapshot = preSplitSnap;
    return;
  }

  if (eyePatchEl) {
    evt.preventDefault();
    const shape = state.eyePatch.shapes.find(s => s.id === eyePatchEl.dataset.eyePatchId);
    if (!shape) return;
    const side = eyePatchEl.dataset.side;
    const hit = canonicalPointFromEvent(evt, side === 'mirror');
    state.furMaskSelected = false;
    state.selectedId = null;
    state.eyePatchSelectedId = shape.id;
    state.eyePatchSelectedNode = nearestNodeIndex(shape, hit);
    const { activeMark, mirroredCoord, preSplitSnap } = prepareShapeForEdit('eye-patch', shape, side);
    showTab('mark');
    renderSelectionOverlay();
    renderMarkPanel();
    startPointerDrag(evt, {
      type: 'mark',
      targetKind: 'eye-patch',
      mark: activeMark,
      nodeIndex: state.eyePatchSelectedNode,
      mirrored: mirroredCoord
    });
    if (preSplitSnap && dragState) dragState.snapshot = preSplitSnap;
    return;
  }

  if (furMaskEl) {
    evt.preventDefault();
    const pt = svgPointFromEvent(evt);
    const fur = state.furMask;
    const mirrored = fur.mirrored !== false && pt.x < 320;
    const hit = { x: mirrored ? 640 - pt.x : pt.x, y: pt.y };
    let bestIdx = 1;
    let bestD = Infinity;
    for (let i = 0; i < fur.nodes.length; i++) {
      if (isFurNodePinned(fur, i)) continue;
      const d = (fur.nodes[i].x - hit.x) ** 2 + (fur.nodes[i].y - hit.y) ** 2;
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    selectFurMask({ tab: true, node: bestIdx });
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
}

function onPointerMove(evt) {
  if (!dragState) return;
  const isFurDrag = dragState.type === 'fur-node' || dragState.type === 'fur-handle';
  const isEyePatch = dragState.targetKind === 'eye-patch';
  const mark = isFurDrag
    ? null
    : isEyePatch
      ? state.eyePatch.shapes.find(s => s.id === dragState.markId)
      : state.marks.find(m => m.id === dragState.markId);
  if (!isFurDrag && !mark) return;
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

  if (isFurDrag) {
    const fur = state.furMask;
    const idx = dragState.nodeIndex;
    const node = fur.nodes[idx];
    if (!node || isFurNodePinned(fur, idx)) return;
    const centerLocked = isFurNodeCenterLocked(fur, idx);
    if (dragState.type === 'fur-node') {
      node.x = centerLocked ? 320 : clamp(dragState.startNode.x + dx, 48, 592);
      node.y = clamp(dragState.startNode.y + dy, 250, 720);
    } else {
      const key = dragState.handle === 'in' ? 'hIn' : 'hOut';
      const oppositeKey = key === 'hIn' ? 'hOut' : 'hIn';
      const startVec = dragState.startNode[key];
      let vec = { x: startVec.x + dx, y: startVec.y + dy };
      const rawMag = Math.hypot(vec.x, vec.y);
      if (rawMag < 1.2) {
        const refMag = Math.hypot(startVec.x, startVec.y) || 1;
        vec = {
          x: ((rawMag > 0.01 ? vec.x / rawMag : startVec.x / refMag) || 1) * 1.2,
          y: (rawMag > 0.01 ? vec.y / rawMag : startVec.y / refMag) * 1.2
        };
      }
      if (node.smooth !== false && evt.altKey && !dragState.altBroke) {
        node.smooth = false;
        dragState.altBroke = true;
      }
      node.straight = false;
      node[key] = vec;
      if (!centerLocked && node.smooth !== false) {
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
    updateFurMaskDom();
    renderSelectionOverlay();
    const coord = els.markPanelContent.querySelector('.node-toolbar-head .coord');
    if (coord) {
      coord.textContent = `X ${round(node.x, 1).toFixed(1)} · Y ${round(node.y, 1).toFixed(1)}`;
    }
    return;
  }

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
    let vec = { x: startVec.x + dx, y: startVec.y + dy };
    const rawMag = Math.hypot(vec.x, vec.y);
    if (rawMag < 1.2) {
      const refMag = Math.hypot(startVec.x, startVec.y) || 1;
      vec = {
        x: ((rawMag > 0.01 ? vec.x / rawMag : startVec.x / refMag) || 1) * 1.2,
        y: (rawMag > 0.01 ? vec.y / rawMag : startVec.y / refMag) * 1.2
      };
    }
    if (node.smooth !== false && evt.altKey && !dragState.altBroke) {
      node.smooth = false;
      dragState.altBroke = true;
    }
    node.straight = false;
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

  if (isEyePatch) updateEyePatchDom(mark);
  else updateMarkPathDom(mark);
  renderSelectionOverlay();
  const selNodeIdx = isEyePatch ? state.eyePatchSelectedNode : state.selectedNode;
  const node = mark.nodes[selNodeIdx];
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
  const isFurDrag = dragState.type === 'fur-node' || dragState.type === 'fur-handle';
  const isEyePatch = dragState.targetKind === 'eye-patch';
  const mark = isFurDrag
    ? null
    : isEyePatch
      ? state.eyePatch.shapes.find(s => s.id === dragState.markId)
      : state.marks.find(m => m.id === dragState.markId);
  dragState = null;
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  window.removeEventListener('pointercancel', onPointerUp);
  if (isFurDrag) {
    updateFurMaskDom();
    renderSelectionOverlay();
    renderMarkPanel();
  } else if (mark) {
    if (isEyePatch) updateEyePatchDom(mark);
    else updateMarkPathDom(mark);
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

  const furEdgeEl = closestByClass(evt.target, 'fur-edge-hit');
  if (furEdgeEl && state.furMaskSelected) {
    evt.preventDefault();
    const side = furEdgeEl.dataset.side;
    const mirrored = side === 'mirror';
    const pt = canonicalPointFromEvent(evt, mirrored);
    const fur = state.furMask;
    const closest = closestPointOnFurEdge(fur.nodes, pt);
    if (closest.distance > 48 / Math.max(0.65, state.zoom)) return;
    pushHistory();
    let insertSeg = closest.seg;
    let insertT = closest.t;
    if (!state.mirrorMode && fur.mirrored !== false) {
      const halfLen = fur.nodes.length;
      splitFurMaskForSingleSide(side);
      if (mirrored) {
        insertSeg = fur.nodes.length - 2 - closest.seg;
        insertT = 1 - closest.t;
      } else {
        insertSeg = Math.min(closest.seg, halfLen - 2);
      }
    }
    const newIndex = splitFurEdgeSegment(fur, insertSeg, insertT);
    state.furMaskSelectedNode = newIndex;
    showTab('mark');
    renderFurMask();
    renderSelectionOverlay();
    renderUI();
    showToast('<b>已在毛发边缘插入节点</b> <span class="mono">拖动即可塑形</span>');
    return;
  }

  const pathEl =
    closestByClass(evt.target, 'mark-selected-fill') ||
    closestByClass(evt.target, 'mark-path') ||
    closestByClass(evt.target, 'eye-patch-path');
  if (!pathEl) return;
  const resolved = resolveEditableShape(pathEl);
  if (!resolved) return;
  const { targetKind, shape } = resolved;
  evt.preventDefault();
  const mirrored = pathEl.dataset.side === 'mirror';
  const pt = canonicalPointFromEvent(evt, mirrored);
  const closest = closestPointOnMark(shape, pt);
  if (closest.distance > 96 / Math.max(0.65, state.zoom)) return;
  pushHistory();
  const newIndex = splitNodeSegment(shape, closest.seg, closest.t);
  if (targetKind === 'eye-patch') {
    state.selectedId = null;
    state.furMaskSelected = false;
    state.eyePatchSelectedId = shape.id;
    state.eyePatchSelectedNode = newIndex;
    renderEyePatch();
  } else {
    state.eyePatchSelectedId = null;
    state.furMaskSelected = false;
    state.selectedId = shape.id;
    state.selectedNode = newIndex;
    renderMarks({ animate: false });
  }
  showTab('mark');
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已在边缘插入节点</b> <span class="mono">拖动即可微调弧度</span>');
}

export function nudgeSelectedNode(dx, dy) {
  if (state.furMaskSelected && state.furMask?.visible !== false) {
    const fur = state.furMask;
    const idx = state.furMaskSelectedNode;
    const node = fur.nodes[idx];
    if (!node || isFurNodePinned(fur, idx)) return;
    const now = Date.now();
    if (now - nudgeHistoryAt > 650) {
      pushHistory();
      nudgeHistoryAt = now;
    }
    const centerLocked = isFurNodeCenterLocked(fur, idx);
    node.x = centerLocked ? 320 : clamp(node.x + dx, 48, 592);
    node.y = clamp(node.y + dy, 250, 720);
    updateFurMaskDom();
    renderSelectionOverlay();
    renderMarkPanel();
    return;
  }
  const epShape = getSelectedEyePatch();
  if (epShape) {
    const node = getSelectedEyePatchNode(epShape);
    if (!node) return;
    const now = Date.now();
    if (now - nudgeHistoryAt > 650) {
      pushHistory();
      nudgeHistoryAt = now;
    }
    node.x = clamp(node.x + dx, 2, 638);
    node.y = clamp(node.y + dy, 4, 796);
    updateEyePatchDom(epShape);
    renderSelectionOverlay();
    renderMarkPanel();
    return;
  }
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
