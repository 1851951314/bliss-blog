<!--
  画图与涂鸦画廊（PaintApp.vue）
  还原经典 MS Paint 界面：
   - 工具：画笔（多粗细）、直线、矩形、橡皮擦、油漆桶填充（Flood Fill 扫描线队列实现）
   - 28 色经典 XP 复古色板、清空画布、15 步撤销栈
   - 点击“贴到留言墙”时通过 canvas.toBlob('image/webp', 0.8) 导出 WebP 上传后端
   - 内置“访客涂鸦画廊”标签页浏览与放大查看作品
-->
<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useAuthStore } from '@/stores/authStore';
import { api, type PaintingItem } from '@/utils/api';
import { playBalloonPop, playError } from '@/utils/sound';

type ToolType = 'brush' | 'line' | 'rect' | 'eraser' | 'bucket';

const CANVAS_W = 540;
const CANVAS_H = 340;
const MAX_UNDO = 15;

const PALETTE = [
  '#000000', '#808080', '#800000', '#808000', '#008000', '#008080', '#000080', '#800080',
  '#808040', '#004040', '#0080ff', '#004080', '#4000ff', '#804000',
  '#ffffff', '#c0c0c0', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff',
  '#ffff80', '#00ff80', '#80ffff', '#8080ff', '#ff0080', '#ff8040'
];

const authStore = useAuthStore();

const activeTab = ref<'draw' | 'gallery'>('draw');
const tool = ref<ToolType>('brush');
const color = ref('#000000');
const brushSize = ref(4);
const canvasRef = ref<HTMLCanvasElement | null>(null);

const undoStack = ref<ImageData[]>([]);
const isDrawing = ref(false);
let startX = 0;
let startY = 0;
let snapshotBeforeShape: ImageData | null = null;

// 投稿弹窗
const showPostModal = ref(false);
const authorName = ref(localStorage.getItem('xp-paint-author') || '');
const paintingTitle = ref('');
const uploading = ref(false);
const feedback = ref('');
const feedbackErr = ref('');

// 画廊状态
const paintings = ref<PaintingItem[]>([]);
const loadingGallery = ref(false);
const previewPainting = ref<PaintingItem | null>(null);

function getCtx(): CanvasRenderingContext2D | null {
  return canvasRef.value?.getContext('2d', { willReadFrequently: true }) || null;
}

function pushUndoSnapshot(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
  undoStack.value.push(img);
  if (undoStack.value.length > MAX_UNDO) {
    undoStack.value.shift();
  }
}

function undo(): void {
  const ctx = getCtx();
  if (!ctx || undoStack.value.length === 0) return;
  const prev = undoStack.value.pop()!;
  ctx.putImageData(prev, 0, 0);
}

function clearCanvas(): void {
  const ctx = getCtx();
  if (!ctx) return;
  pushUndoSnapshot();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function getCanvasCoords(e: PointerEvent): { x: number; y: number } {
  const canvas = canvasRef.value!;
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.round(((e.clientX - rect.left) / rect.width) * CANVAS_W),
    y: Math.round(((e.clientY - rect.top) / rect.height) * CANVAS_H)
  };
}

/** 十六进制颜色转 RGBA 数组 */
function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b, 255];
}

/** 迭代式 Flood Fill 油漆桶算法（避免递归爆栈） */
function floodFill(x0: number, y0: number, fillHex: string): void {
  const ctx = getCtx();
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
  const data = img.data;

  const sx = Math.max(0, Math.min(CANVAS_W - 1, x0));
  const sy = Math.max(0, Math.min(CANVAS_H - 1, y0));
  const startIdx = (sy * CANVAS_W + sx) * 4;
  const targetR = data[startIdx];
  const targetG = data[startIdx + 1];
  const targetB = data[startIdx + 2];
  const [fillR, fillG, fillB, fillA] = hexToRgba(fillHex);

  if (
    Math.abs(targetR - fillR) < 5 &&
    Math.abs(targetG - fillG) < 5 &&
    Math.abs(targetB - fillB) < 5
  ) {
    return;
  }

  const tolerance = 32;
  const matchesTarget = (idx: number) =>
    Math.abs(data[idx] - targetR) <= tolerance &&
    Math.abs(data[idx + 1] - targetG) <= tolerance &&
    Math.abs(data[idx + 2] - targetB) <= tolerance;

  const visited = new Uint8Array(CANVAS_W * CANVAS_H);
  const stack: number[] = [sx, sy];

  while (stack.length > 0) {
    const y = stack.pop()!;
    const x = stack.pop()!;
    if (x < 0 || x >= CANVAS_W || y < 0 || y >= CANVAS_H) continue;
    const p = y * CANVAS_W + x;
    if (visited[p]) continue;
    const idx = p * 4;
    if (!matchesTarget(idx)) continue;

    visited[p] = 1;
    data[idx] = fillR;
    data[idx + 1] = fillG;
    data[idx + 2] = fillB;
    data[idx + 3] = fillA;

    stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
  }

  ctx.putImageData(img, 0, 0);
}

function onPointerDown(e: PointerEvent): void {
  const ctx = getCtx();
  if (!ctx || e.button !== 0) return;

  const { x, y } = getCanvasCoords(e);
  pushUndoSnapshot();

  if (tool.value === 'bucket') {
    floodFill(x, y, color.value);
    return;
  }

  isDrawing.value = true;
  startX = x;
  startY = y;
  (e.target as HTMLElement).setPointerCapture(e.pointerId);

  if (tool.value === 'line' || tool.value === 'rect') {
    snapshotBeforeShape = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
    return;
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = tool.value === 'eraser' ? '#ffffff' : color.value;
  ctx.lineWidth = tool.value === 'eraser' ? brushSize.value * 2.5 : brushSize.value;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 0.1, y);
  ctx.stroke();
}

function onPointerMove(e: PointerEvent): void {
  if (!isDrawing.value) return;
  const ctx = getCtx();
  if (!ctx) return;

  const { x, y } = getCanvasCoords(e);

  if (tool.value === 'brush' || tool.value === 'eraser') {
    ctx.lineTo(x, y);
    ctx.stroke();
  } else if ((tool.value === 'line' || tool.value === 'rect') && snapshotBeforeShape) {
    ctx.putImageData(snapshotBeforeShape, 0, 0);
    ctx.strokeStyle = color.value;
    ctx.lineWidth = brushSize.value;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (tool.value === 'line') {
      ctx.moveTo(startX, startY);
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      ctx.strokeRect(startX, startY, x - startX, y - startY);
    }
  }
}

function onPointerUp(): void {
  isDrawing.value = false;
  snapshotBeforeShape = null;
}

/** 导出 WebP (0.8 质量) 并上传至后端涂鸦画廊 */
async function uploadPainting(): Promise<void> {
  const canvas = canvasRef.value;
  if (!canvas) return;
  uploading.value = true;
  feedback.value = '';
  feedbackErr.value = '';

  const author = authorName.value.trim() || '匿名画手';
  const title = paintingTitle.value.trim() || '无题涂鸦';
  localStorage.setItem('xp-paint-author', author);

  try {
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('导出画布失败'));
        },
        'image/webp',
        0.8
      );
    });

    await api.uploadPainting(blob, author, title, CANVAS_W, CANVAS_H);
    playBalloonPop();
    showPostModal.value = false;
    paintingTitle.value = '';
    feedback.value = '作品已成功贴到访客涂鸦画廊！';
    activeTab.value = 'gallery';
    await loadGallery();
  } catch (err) {
    feedbackErr.value = err instanceof Error ? err.message : '上传涂鸦失败';
    playError();
  } finally {
    uploading.value = false;
  }
}

async function loadGallery(): Promise<void> {
  loadingGallery.value = true;
  try {
    const res = await api.getPaintings();
    paintings.value = res.items;
  } catch {
    // 忽略短暂错误
  } finally {
    loadingGallery.value = false;
  }
}

async function deletePainting(id: number): Promise<void> {
  if (!window.confirm('确定删除这幅涂鸦吗？')) return;
  try {
    await api.deletePainting(id);
    paintings.value = paintings.value.filter((p) => p.id !== id);
    if (previewPainting.value?.id === id) previewPainting.value = null;
  } catch (err) {
    feedbackErr.value = err instanceof Error ? err.message : '删除失败';
  }
}

function switchTab(tab: 'draw' | 'gallery'): void {
  activeTab.value = tab;
  if (tab === 'gallery') {
    void loadGallery();
  }
}

onMounted(() => {
  const ctx = getCtx();
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
  void loadGallery();
});
</script>

<template>
  <div class="paint-root">
    <!-- 顶部标签切换 -->
    <div class="paint-tabs">
      <button type="button" :class="{ active: activeTab === 'draw' }" @click="switchTab('draw')">
        🎨 画图板
      </button>
      <button type="button" :class="{ active: activeTab === 'gallery' }" @click="switchTab('gallery')">
        🖼 访客涂鸦画廊 ({{ paintings.length }})
      </button>
      <div v-if="activeTab === 'draw'" class="paint-top-actions">
        <button type="button" :disabled="undoStack.length === 0" @click="undo">
          撤销 ({{ undoStack.length }})
        </button>
        <button type="button" @click="clearCanvas">清空</button>
        <button type="button" class="post-wall-btn" @click="feedbackErr = ''; showPostModal = true">
          贴到留言墙
        </button>
      </div>
    </div>

    <!-- 画图工作台 -->
    <div v-show="activeTab === 'draw'" class="paint-workspace">
      <!-- 左侧工具栏 -->
      <aside class="paint-tools">
        <button type="button" :class="{ active: tool === 'brush' }" title="画笔" @click="tool = 'brush'">🖌</button>
        <button type="button" :class="{ active: tool === 'line' }" title="直线" @click="tool = 'line'">╱</button>
        <button type="button" :class="{ active: tool === 'rect' }" title="矩形" @click="tool = 'rect'">▭</button>
        <button type="button" :class="{ active: tool === 'bucket' }" title="油漆桶填充" @click="tool = 'bucket'">🪣</button>
        <button type="button" :class="{ active: tool === 'eraser' }" title="橡皮擦" @click="tool = 'eraser'">🧽</button>

        <div class="brush-sizes">
          <button
            v-for="s in [2, 4, 8, 14]"
            :key="s"
            type="button"
            class="size-btn"
            :class="{ active: brushSize === s }"
            :title="`粗细 ${s}px`"
            @click="brushSize = s"
          >
            <span class="size-dot" :style="{ width: `${s}px`, height: `${s}px` }" />
          </button>
        </div>
      </aside>

      <!-- 中间画布区 -->
      <div class="paint-canvas-wrap">
        <canvas
          ref="canvasRef"
          :width="CANVAS_W"
          :height="CANVAS_H"
          class="paint-canvas"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
        />
      </div>
    </div>

    <!-- 底部经典 28 色色板 -->
    <div v-show="activeTab === 'draw'" class="paint-palette-bar">
      <div class="current-color-box" :style="{ backgroundColor: color }" :title="`当前颜色 ${color}`" />
      <div class="palette-grid">
        <button
          v-for="c in PALETTE"
          :key="c"
          type="button"
          class="color-swatch"
          :class="{ active: color === c }"
          :style="{ backgroundColor: c }"
          @click="color = c"
        />
      </div>
      <input v-model="color" type="color" title="自定义取色" class="custom-color-input" />
    </div>

    <!-- 访客涂鸦画廊 -->
    <div v-show="activeTab === 'gallery'" class="gallery-wrap">
      <div v-if="feedback" class="gallery-ok">{{ feedback }}</div>
      <div v-if="loadingGallery" class="gallery-empty">正在加载画廊...</div>
      <div v-else-if="paintings.length === 0" class="gallery-empty">
        画廊还是空的，快去「画图板」留下你的第一幅大作吧！
      </div>
      <div v-else class="gallery-grid">
        <article v-for="p in paintings" :key="p.id" class="gallery-card">
          <img
            :src="p.image_url"
            :alt="p.title"
            loading="lazy"
            class="gallery-thumb"
            @click="previewPainting = p"
          />
          <div class="gallery-meta">
            <div class="gallery-title">{{ p.title }}</div>
            <div class="gallery-sub">
              <span>{{ p.author }} · {{ p.created_at.slice(0, 10) }}</span>
              <button
                v-if="authStore.authenticated"
                type="button"
                class="gallery-del"
                @click="deletePainting(p.id)"
              >
                删除
              </button>
            </div>
          </div>
        </article>
      </div>
    </div>

    <!-- 上传涂鸦弹窗 -->
    <div v-if="showPostModal" class="paint-modal-backdrop" @click.self="showPostModal = false">
      <div class="xp-window-shell paint-modal">
        <div class="xp-titlebar" style="cursor: default">
          <span class="xp-titlebar-text">贴到留言墙（WebP 上传）</span>
          <button type="button" class="xp-ctrl-btn close" @click="showPostModal = false">×</button>
        </div>
        <div class="paint-modal-body">
          <div class="field-row-stacked">
            <label>你的署名：</label>
            <input v-model="authorName" type="text" maxlength="24" placeholder="匿名画手" />
          </div>
          <div class="field-row-stacked">
            <label>作品标题：</label>
            <input v-model="paintingTitle" type="text" maxlength="40" placeholder="给这幅画起个名字" />
          </div>
          <div v-if="feedbackErr" class="paint-err">{{ feedbackErr }}</div>
          <div class="paint-modal-actions">
            <button type="button" :disabled="uploading" @click="uploadPainting">
              {{ uploading ? '上传中...' : '确认贴墙' }}
            </button>
            <button type="button" @click="showPostModal = false">取消</button>
          </div>
        </div>
      </div>
    </div>

    <!-- 画作大图预览 -->
    <div v-if="previewPainting" class="paint-modal-backdrop" @click="previewPainting = null">
      <div class="preview-box" @click.stop>
        <img :src="previewPainting.image_url" :alt="previewPainting.title" />
        <div class="preview-caption">
          <strong>{{ previewPainting.title }}</strong> — {{ previewPainting.author }}
          <button type="button" @click="previewPainting = null">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.paint-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #ece9d8;
  position: relative;
}

.paint-tabs {
  padding: 5px 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  border-bottom: 1px solid #c5c2b8;
}

.paint-tabs button.active {
  background: #c8dcf9;
  font-weight: 700;
}

.paint-top-actions {
  margin-left: auto;
  display: flex;
  gap: 5px;
}

.post-wall-btn {
  font-weight: 700;
  color: #0b4fa3;
}

.paint-workspace {
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
  background: #808080;
}

.paint-tools {
  width: 52px;
  flex-shrink: 0;
  padding: 6px 4px;
  background: #ece9d8;
  border-right: 1px solid #7f7f7f;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.paint-tools button {
  width: 36px;
  height: 30px;
  min-width: 0;
  padding: 0;
  font-size: 16px;
}

.paint-tools button.active {
  background: #ffffff;
  border: 2px inset #7f7f7f;
}

.brush-sizes {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid #aca899;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.size-btn {
  display: flex !important;
  align-items: center;
  justify-content: center;
}

.size-dot {
  display: inline-block;
  border-radius: 50%;
  background: #111;
}

.paint-canvas-wrap {
  flex: 1;
  min-width: 0;
  overflow: auto;
  padding: 12px;
  display: flex;
  align-items: flex-start;
  justify-content: center;
}

.paint-canvas {
  background: #fff;
  box-shadow: 2px 2px 8px rgba(0, 0, 0, 0.35);
  cursor: crosshair;
  touch-action: none;
  max-width: 100%;
  height: auto;
}

.paint-palette-bar {
  padding: 6px 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  border-top: 1px solid #999;
  background: #ece9d8;
}

.current-color-box {
  width: 30px;
  height: 30px;
  border: 2px inset #888;
  flex-shrink: 0;
}

.palette-grid {
  display: grid;
  grid-template-columns: repeat(14, 18px);
  gap: 2px;
}

.color-swatch {
  width: 18px;
  height: 15px;
  min-width: 0;
  padding: 0;
  border: 1px inset #777;
  box-shadow: none;
  cursor: pointer;
}

.color-swatch.active {
  outline: 2px solid #0054e3;
  z-index: 2;
}

.custom-color-input {
  width: 34px;
  height: 28px;
  padding: 0;
  border: 1px solid #777;
  cursor: pointer;
}

.gallery-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
  background: #f8fafc;
}

.gallery-ok {
  margin-bottom: 10px;
  padding: 7px 10px;
  background: #dcfce7;
  color: #166534;
  border: 1px solid #86efac;
  border-radius: 4px;
}

.gallery-empty {
  padding: 36px;
  text-align: center;
  color: #64748b;
}

.gallery-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
}

.gallery-card {
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  background: #fff;
  overflow: hidden;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

.gallery-thumb {
  width: 100%;
  aspect-ratio: 540 / 340;
  object-fit: cover;
  display: block;
  cursor: zoom-in;
  background: #fff;
  border-bottom: 1px solid #e2e8f0;
}

.gallery-meta {
  padding: 6px 8px;
}

.gallery-title {
  font-weight: 700;
  font-size: 12px;
  color: #0f172a;
}

.gallery-sub {
  margin-top: 2px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  color: #64748b;
}

.gallery-del {
  min-width: 0;
  padding: 1px 5px;
  font-size: 11px;
  color: #b91c1c;
}

.paint-modal-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  z-index: 30;
}

.paint-modal {
  position: relative;
  width: 300px;
  min-height: 0;
}

.paint-modal-body {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.paint-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.paint-err {
  color: #b91c1c;
  font-size: 12px;
}

.preview-box {
  background: #fff;
  padding: 8px;
  border-radius: 4px;
  max-width: 92%;
  max-height: 92%;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.preview-box img {
  max-width: 100%;
  max-height: 360px;
  object-fit: contain;
}

.preview-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
}

@media (max-width: 767px) {
  .palette-grid {
    grid-template-columns: repeat(7, 20px);
  }
}
</style>
