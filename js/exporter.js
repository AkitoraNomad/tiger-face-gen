/* ============================================================
   Standalone SVG serialization, clipboard copy & file download
   ============================================================ */

import { SVG_NS } from './config.js';
import { escapeHTML, round, setClipboard } from './utils.js';
import { els, getPreset, markCountSummary, state } from './state.js';
import { ensureLayerUrls, getLayerUrlsSync } from './tiger-base.js';
import { showToast } from './renderer.js';

const EXPORT_BG_MAP = {
  light: '#eef0f4',
  white: '#ffffff',
  dark: '#181c26',
  checker: '#ffffff'
};

function compactNodes(nodes) {
  return nodes.map(n => {
    const hIn = { x: round(n.hIn?.x || 0, 2), y: round(n.hIn?.y || 0, 2) };
    const hOut = { x: round(n.hOut?.x || 0, 2), y: round(n.hOut?.y || 0, 2) };
    const straight =
      n.straight === true || (Math.hypot(hIn.x, hIn.y) < 0.15 && Math.hypot(hOut.x, hOut.y) < 0.15);
    return {
      x: round(n.x, 2),
      y: round(n.y, 2),
      hIn,
      hOut,
      smooth: straight ? false : n.smooth !== false,
      straight
    };
  });
}

export function buildExportSVG(layerUrls = getLayerUrlsSync(state.paletteId, state.eyeTone)) {
  const clone = els.faceSvg.cloneNode(true);
  clone.setAttribute('xmlns', SVG_NS);
  clone.setAttribute('version', '1.1');
  clone.setAttribute('width', '1080');
  clone.setAttribute('height', '1350');
  clone.setAttribute('viewBox', '0 0 640 800');
  clone.removeAttribute('class');
  clone.removeAttribute('style');
  clone.setAttribute('preserveAspectRatio', 'xMidYMid meet');

  const interaction = clone.querySelector('#interactionLayer');
  if (interaction) interaction.remove();
  const draft = clone.querySelector('#draftLayer');
  if (draft) draft.remove();
  const symGuide = clone.querySelector('#symGuide');
  if (symGuide) symGuide.remove();

  const includeFur = Boolean(state.exportIncludeFur);
  const titleText =
    state.exportScope === 'marks'
      ? includeFur
        ? '虎兽人面纹与深色毛发 · 矢量'
        : '虎兽人面纹 · 仅纹路矢量'
      : '虎兽人正面面纹设计';
  let title = clone.querySelector('title');
  if (!title) {
    title = document.createElementNS(SVG_NS, 'title');
    clone.insertBefore(title, clone.firstChild);
  }
  title.textContent = titleText;

  if (state.exportScope === 'marks') {
    const under = clone.querySelector('#underLayer');
    const over = clone.querySelector('#overLayer');
    if (under) under.remove();
    if (over) over.remove();
    const desc = clone.querySelector('desc');
    if (desc) {
      desc.textContent = includeFur
        ? `种子 ${state.seed} · 贝塞尔面纹与面部深色毛发 · Tiger Mark Studio`
        : `种子 ${state.seed} · 双侧对称贝塞尔面纹 · Tiger Mark Studio`;
    }
  } else {
    const baseImg = clone.querySelector('#tm-tiger-base');
    const overImg = clone.querySelector('#tm-tiger-over');
    if (baseImg && layerUrls.baseUrl) baseImg.setAttribute('href', layerUrls.baseUrl);
    if (overImg && layerUrls.overUrl) overImg.setAttribute('href', layerUrls.overUrl);
  }

  // Handle facial dark/orange fur mask & eye-patch layer export according to exportIncludeFur
  if (!includeFur) {
    const furWrap = clone.querySelector('#furClipWrap');
    if (furWrap) furWrap.remove();
  } else {
    const furLayer = clone.querySelector('#furLayer');
    const epLayer = clone.querySelector('#eyePatchLayer');
    if (!state.furMask?.visible) {
      if (furLayer) furLayer.remove();
    } else if (furLayer) {
      if (state.exportScope === 'marks') furLayer.removeAttribute('opacity');
      const furPath = furLayer.querySelector('#furMaskPath');
      if (furPath) furPath.removeAttribute('class');
    }
    if (!state.eyePatch?.visible) {
      if (epLayer) epLayer.remove();
    } else if (epLayer) {
      if (state.exportScope === 'marks') epLayer.removeAttribute('opacity');
      epLayer.querySelectorAll('.eye-patch-path').forEach(p => {
        p.removeAttribute('class');
        p.removeAttribute('data-eye-patch-id');
        p.removeAttribute('data-side');
      });
    }
    if (!state.furMask?.visible && !state.eyePatch?.visible) {
      const furWrap = clone.querySelector('#furClipWrap');
      if (furWrap) furWrap.remove();
    }
  }

  clone.querySelectorAll('.eye-blink').forEach(el => el.removeAttribute('class'));
  clone.querySelectorAll('.mark-dim').forEach(el => el.classList.remove('mark-dim'));
  clone.querySelectorAll('[data-mark-id]').forEach(el => {
    Object.keys(el.dataset).forEach(k =>
      el.removeAttribute(`data-${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}`)
    );
  });
  clone
    .querySelectorAll('[data-action], [data-node], [data-side], [data-handle], [data-selected]')
    .forEach(el => {
      el.removeAttribute('data-action');
      el.removeAttribute('data-node');
      el.removeAttribute('data-side');
      el.removeAttribute('data-handle');
      el.removeAttribute('data-selected');
    });

  if (state.exportBackground) {
    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', '0');
    rect.setAttribute('y', '0');
    rect.setAttribute('width', '640');
    rect.setAttribute('height', '800');
    rect.setAttribute('fill', EXPORT_BG_MAP[state.canvasBg] || '#eef0f4');
    const firstLayer =
      clone.querySelector('#underLayer') ||
      clone.querySelector('#furClipWrap') ||
      clone.querySelector('#markClipWrap');
    clone.insertBefore(rect, firstLayer || null);
  }

  const metaPayload = {
    generator: 'Tiger Mark Studio',
    preset: getPreset().en,
    motif: state.motif,
    seed: state.seed,
    symmetry: 'bilateral',
    scope: state.exportScope,
    includeFur,
    background: state.exportBackground,
    paths: markCountSummary().shapes,
    mirroredStrokes: markCountSummary().strokes
  };
  if (includeFur && state.furMask) {
    metaPayload.furMask = {
      visible: state.furMask.visible !== false,
      mirrored: state.furMask.mirrored !== false,
      nodes: compactNodes(state.furMask.nodes)
    };
  }
  if (includeFur && state.eyePatch) {
    metaPayload.eyePatch = {
      visible: state.eyePatch.visible !== false,
      shapes: state.eyePatch.shapes.map(s => ({
        id: s.id,
        mirrored: s.mirrored !== false,
        nodes: compactNodes(s.nodes)
      }))
    };
  }

  const metadata = document.createElementNS(SVG_NS, 'metadata');
  metadata.textContent = JSON.stringify(metaPayload);
  clone.insertBefore(metadata, clone.firstChild);

  const serializer = new XMLSerializer();
  let source = serializer.serializeToString(clone);
  if (!/^<svg[^>]*xmlns=/.test(source) && !source.includes('xmlns="http://www.w3.org/2000/svg"')) {
    source = source.replace('<svg ', `<svg xmlns="${SVG_NS}" `);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n${source}`;
}

function formatTimestamp(date = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

export function exportFileName(date = new Date()) {
  const name = getPreset().id;
  const seed =
    state.seed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'seed';
  const scopeTag =
    state.exportScope === 'marks'
      ? state.exportIncludeFur
        ? 'marks-fur'
        : 'marks'
      : state.exportIncludeFur
        ? 'full'
        : 'full-nofur';
  return `tigermark-${name}-${seed}-${scopeTag}-${formatTimestamp(date)}.svg`;
}

export async function copySVG() {
  try {
    const urls =
      state.exportScope === 'full'
        ? await ensureLayerUrls(state.paletteId, state.eyeTone)
        : undefined;
    const source = buildExportSVG(urls);
    const ok = await setClipboard(source);
    if (ok) showToast('<b>SVG 已复制到剪贴板</b> <span class="mono">矢量路径 · 对称结构</span>');
    else showToast('<b>复制失败</b> <span class="mono">请尝试下载 SVG</span>');
  } catch (err) {
    console.error(err);
    showToast('<b>生成 SVG 失败</b> <span class="mono">请检查控制台</span>');
  }
}

export async function downloadSVG() {
  try {
    const urls =
      state.exportScope === 'full'
        ? await ensureLayerUrls(state.paletteId, state.eyeTone)
        : undefined;
    const source = buildExportSVG(urls);
    const filename = exportFileName();
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    showToast(`<b>SVG 已导出</b> <span class="mono">${escapeHTML(filename)}</span>`);
  } catch (err) {
    console.error(err);
    showToast('<b>导出失败</b> <span class="mono">请检查浏览器下载权限</span>');
  }
}
