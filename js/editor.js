/* ============================================================
   Canvas pointer interaction & Bézier anchor/handle editing
   ============================================================ */

import { MAX_HISTORY } from './config.js';
import { clamp, round } from './utils.js';
import {
  closestPointOnMark,
  copyNode,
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
  renderUI,
  showTab,
  showToast,
  updateHistoryUI,
  updateMarkPathDom
} from './renderer.js';
import { pushHistory } from './actions.js';

let dragState = null;
let nudgeHistoryAt = 0;

function svgPointFromEvent(evt) {
  const ctm = els.faceSvg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const matrix = ctm.inverse();
  const pt = new DOMPoint(evt.clientX, evt.clientY).matrixTransform(matrix);
  return { x: pt.x, y: pt.y };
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

function startPointerDrag(evt, { type, mark, nodeIndex = 0, handle = null, mirrored }) {
  const node = mark.nodes[nodeIndex];
  if (!node) return;
  try {
    els.faceSvg.setPointerCapture(evt.pointerId);
  } catch (err) {
    // Pointer capture is optional.
  }
  const pointer = canonicalPointFromEvent(evt, mirrored);
  dragState = {
    type,
    markId: mark.id,
    nodeIndex,
    handle,
    mirrored,
    pointer,
    startNode: copyNode(node),
    startPointer: pointer,
    moved: false,
    snapshot: designSnapshot(),
    altBroke: false
  };
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp, { once: true });
  window.addEventListener('pointercancel', onPointerUp, { once: true });
}

export function onCanvasPointerDown(evt) {
  if (evt.button !== undefined && evt.button !== 0) return;
  const target = evt.target;
  const handleEl = closestByClass(target, 'handle-hit');
  const nodeEl = closestByClass(target, 'node-hit');
  const pathEl = closestByClass(target, 'mark-path');

  if (handleEl) {
    evt.preventDefault();
    const mark = state.marks.find(m => m.id === handleEl.dataset.markId);
    if (!mark) return;
    const nodeIndex = clamp(Number(handleEl.dataset.node), 0, mark.nodes.length - 1);
    state.selectedId = mark.id;
    state.selectedNode = nodeIndex;
    renderSelectionOverlay();
    renderMarkPanel();
    startPointerDrag(evt, {
      type: 'handle',
      mark,
      nodeIndex,
      handle: handleEl.dataset.handle,
      mirrored: handleEl.dataset.side === 'mirror'
    });
    return;
  }

  if (nodeEl) {
    evt.preventDefault();
    const mark = state.marks.find(m => m.id === nodeEl.dataset.markId);
    if (!mark) return;
    const nodeIndex = clamp(Number(nodeEl.dataset.node), 0, mark.nodes.length - 1);
    state.selectedId = mark.id;
    state.selectedNode = nodeIndex;
    renderSelectionOverlay();
    renderMarkPanel();
    startPointerDrag(evt, {
      type: 'node',
      mark,
      nodeIndex,
      mirrored: nodeEl.dataset.side === 'mirror'
    });
    return;
  }

  if (pathEl) {
    evt.preventDefault();
    const mark = state.marks.find(m => m.id === pathEl.dataset.markId);
    if (!mark) return;
    const isMirror = pathEl.dataset.side === 'mirror';
    const hit = canonicalPointFromEvent(evt, isMirror);
    state.selectedId = mark.id;
    state.selectedNode = nearestNodeIndex(mark, hit);
    showTab('mark');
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
    if (Math.hypot(dx, dy) < 1.1) return;
    dragState.moved = true;
    history.past.push(dragState.snapshot);
    if (history.past.length > MAX_HISTORY) history.past.shift();
    history.future.length = 0;
    updateHistoryUI();
  }
  evt.preventDefault();
  const node = mark.nodes[dragState.nodeIndex];
  if (dragState.type === 'node') {
    node.x = clamp(dragState.startNode.x + dx, 320, 638);
    node.y = clamp(dragState.startNode.y + dy, 8, 792);
  } else {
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
  const coord = els.markPanelContent.querySelector('.node-readout .coord');
  if (coord && node) {
    coord.textContent = `X ${round(node.x, 1).toFixed(1)} · Y ${round(node.y, 1).toFixed(1)}`;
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
  const pathEl = closestByClass(evt.target, 'mark-path');
  if (!pathEl) return;
  const mark = state.marks.find(m => m.id === pathEl.dataset.markId);
  if (!mark) return;
  evt.preventDefault();
  const mirrored = pathEl.dataset.side === 'mirror';
  const pt = canonicalPointFromEvent(evt, mirrored);
  const closest = closestPointOnMark(mark, pt);
  if (closest.distance > 96) return;
  pushHistory();
  state.selectedId = mark.id;
  const newIndex = splitNodeSegment(mark, closest.seg, closest.t);
  state.selectedNode = newIndex;
  showTab('mark');
  renderMarks({ animate: false });
  renderSelectionOverlay();
  renderUI();
  showToast('<b>已在边缘插入节点</b> <span class="mono">拖动新节点可改变弧线</span>');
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
  node.x = clamp(node.x + dx, 320, 638);
  node.y = clamp(node.y + dy, 8, 792);
  updateMarkPathDom(mark);
  renderSelectionOverlay();
  renderMarkPanel();
}
