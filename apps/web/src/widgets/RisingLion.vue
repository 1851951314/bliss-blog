<!--
  瑞星小狮子（卡卡）原版桌面挂件（RisingLion.vue）
  使用真实原版瑞星卡卡 APNG 透明动图（本地自包含，来自 Rising-KaKa 归档）：
   - 待机：sleeping.png（原版趴睡打呼噜动画）
   - 拖拽：dragging.png（原版被鼠标拎起悬空动画，支持整个桌面自由拖拽与位置记忆）
   - 点击互动：active.png（原版起身互动动画）+ 复古对话气泡调用 /api/posts/random 推荐随机文章
   - 右键“送它回窝（隐藏）”：先播放 bye.png 挥手再见动画再隐藏，并支持“回到右下角”一键复位
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import activeLionImg from '@/assets/lion/active.png';
import byeLionImg from '@/assets/lion/bye.png';
import draggingLionImg from '@/assets/lion/dragging.png';
import eatLionImg from '@/assets/lion/eat.png';
import scanningLionImg from '@/assets/lion/scanning.png';
import sleepingLionImg from '@/assets/lion/sleeping.png';
import { useWindowStore } from '@/os/windowStore';
import { api, type PostItem } from '@/utils/api';
import { playBalloonPop } from '@/utils/sound';

type LionMood = 'sleeping' | 'active' | 'dragging' | 'scanning' | 'eating' | 'bye';

const LION_SIZE = 112;
const TASKBAR_HEIGHT = 34;
const DRAG_THRESHOLD_PX = 5;
/** dragging.png 拎起动画的抓取锚点（狮子头顶/举手正上方） */
const DRAG_ANCHOR_X = 56;
const DRAG_ANCHOR_Y = 18;
const POS_STORAGE_KEY = 'xp-blog-lion-pos';

const windowStore = useWindowStore();

const mood = ref<LionMood>('sleeping');
const isDragging = ref(false);
const showBubble = ref(false);
const bubbleText = ref('');
const recommendedPost = ref<PostItem | null>(null);
const menuVisible = ref(false);

const posX = ref(0);
const posY = ref(0);

let bubbleTimer: number | null = null;
let moodTimer: number | null = null;
let hideTimer: number | null = null;
let dragCleanup: (() => void) | null = null;
/** 刚刚完成过拖拽，用于阻止松手后紧随的 click 误触发推荐气泡 */
let suppressNextClick = false;

const FUNNY_LINES = [
  '阿嚏！今天写代码记得多保存，别忘了喝水～',
  '卡卡正在帮你守着 CPU 呢，非常凉快！',
  '偷偷告诉你，扫雷高级第一名还没人刷新哦。',
  '试试把你电脑里的 MP3 拖到千千静听里，零流量播放！',
  '阿嚏！要不要去画图板画一幅作品贴到留言墙？'
];

const currentSrc = computed(() => {
  if (mood.value === 'dragging') return draggingLionImg;
  if (mood.value === 'scanning') return scanningLionImg;
  if (mood.value === 'eating') return eatLionImg;
  if (mood.value === 'active') return activeLionImg;
  if (mood.value === 'bye') return byeLionImg;
  return sleepingLionImg;
});

/** 根据当前坐标决定气泡与右键菜单展开方向，防止被屏幕边缘裁切 */
const openBelow = computed(() => posY.value < 160);
const alignLeft = computed(() => posX.value < 150);

const rootStyle = computed(() => ({
  left: `${posX.value}px`,
  top: `${posY.value}px`
}));

/** 将坐标限制在桌面可视区域（任务栏上方）内 */
function clampPosition(x: number, y: number): { x: number; y: number } {
  const maxX = Math.max(0, window.innerWidth - LION_SIZE);
  const maxY = Math.max(0, window.innerHeight - TASKBAR_HEIGHT - LION_SIZE);
  return {
    x: Math.max(0, Math.min(Math.round(x), maxX)),
    y: Math.max(0, Math.min(Math.round(y), maxY))
  };
}

/** 计算默认右下角坐标 */
function getDefaultPosition(): { x: number; y: number } {
  return clampPosition(
    window.innerWidth - LION_SIZE - 14,
    window.innerHeight - TASKBAR_HEIGHT - LION_SIZE + 2
  );
}

/** 持久化小狮子位置到本地存储 */
function savePosition(): void {
  try {
    localStorage.setItem(POS_STORAGE_KEY, JSON.stringify({ x: posX.value, y: posY.value }));
  } catch {
    // 忽略隐私模式下 localStorage 限制
  }
}

/** 初始化坐标（优先读取记忆位置并做边界钳位） */
function loadInitialPosition(): void {
  try {
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { x?: number; y?: number };
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        const clamped = clampPosition(parsed.x, parsed.y);
        posX.value = clamped.x;
        posY.value = clamped.y;
        return;
      }
    }
  } catch {
    // 忽略损坏的本地缓存
  }
  const def = getDefaultPosition();
  posX.value = def.x;
  posY.value = def.y;
}

/** 一键复位到桌面右下角 */
function resetToCorner(): void {
  menuVisible.value = false;
  const def = getDefaultPosition();
  posX.value = def.x;
  posY.value = def.y;
  savePosition();
}

function stopDragListeners(): void {
  if (dragCleanup) {
    dragCleanup();
    dragCleanup = null;
  }
}

/** Pointer 拖拽处理（兼容鼠标与触控板/触屏），移动超过阈值才切换至拖拽态 */
function onPointerDown(e: PointerEvent): void {
  if (e.button !== 0 || mood.value === 'bye') return;
  stopDragListeners();

  const startClientX = e.clientX;
  const startClientY = e.clientY;
  let moved = false;

  const onMove = (ev: PointerEvent) => {
    const dx = ev.clientX - startClientX;
    const dy = ev.clientY - startClientY;

    if (!moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      moved = true;
      isDragging.value = true;
      menuVisible.value = false;
      showBubble.value = false;
      if (moodTimer) window.clearTimeout(moodTimer);
      mood.value = 'dragging';
    }

    if (moved) {
      // 鼠标始终锚定在狮子正上方拎起点，与原版 dragging.png 悬空动画严丝合缝
      const next = clampPosition(ev.clientX - DRAG_ANCHOR_X, ev.clientY - DRAG_ANCHOR_Y);
      posX.value = next.x;
      posY.value = next.y;
    }
  };

  const onEnd = () => {
    stopDragListeners();
    if (moved) {
      isDragging.value = false;
      mood.value = 'sleeping';
      savePosition();
      suppressNextClick = true;
      window.setTimeout(() => {
        suppressNextClick = false;
      }, 60);
    }
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onEnd);
  window.addEventListener('pointercancel', onEnd);
  dragCleanup = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onEnd);
    window.removeEventListener('pointercancel', onEnd);
  };
}

function clearTimers(): void {
  stopDragListeners();
  if (bubbleTimer) window.clearTimeout(bubbleTimer);
  if (moodTimer) window.clearTimeout(moodTimer);
  if (hideTimer) window.clearTimeout(hideTimer);
}

async function triggerInteract(): Promise<void> {
  if (suppressNextClick || isDragging.value || mood.value === 'bye') return;
  menuVisible.value = false;
  mood.value = 'active';
  playBalloonPop();

  if (moodTimer) window.clearTimeout(moodTimer);
  moodTimer = window.setTimeout(() => {
    if (mood.value === 'active') mood.value = 'sleeping';
  }, 2600);

  // 70% 概率推荐真实随机文章，30% 概率展示趣味台词
  try {
    if (Math.random() < 0.7) {
      const res = await api.getRandomPost();
      if (res.item) {
        recommendedPost.value = res.item;
        bubbleText.value = '阿嚏！我嗅到一篇值得重温的文章：';
        openBubble();
        return;
      }
    }
  } catch {
    // 网络失败时平滑回退到趣味台词
  }

  recommendedPost.value = null;
  bubbleText.value = FUNNY_LINES[Math.floor(Math.random() * FUNNY_LINES.length)];
  openBubble();
}

function openBubble(): void {
  showBubble.value = true;
  if (bubbleTimer) window.clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(() => {
    showBubble.value = false;
  }, 9000);
}

function openRecommendedPost(): void {
  if (!recommendedPost.value) return;
  windowStore.openApp('writer', {
    title: `写字板 - ${recommendedPost.value.title}`,
    props: { slug: recommendedPost.value.slug }
  });
  showBubble.value = false;
}

function onContextMenu(e: MouseEvent): void {
  e.preventDefault();
  menuVisible.value = true;
}

function sendToDen(): void {
  menuVisible.value = false;
  showBubble.value = false;
  mood.value = 'bye';
  if (hideTimer) window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    windowStore.showLion = false;
    mood.value = 'sleeping';
  }, 1350);
}

/** 趣味动作 1：全盘查杀博客（播放原版放大镜扫描 APNG） */
function startVirusScan(): void {
  menuVisible.value = false;
  recommendedPost.value = null;
  mood.value = 'scanning';
  playBalloonPop();
  bubbleText.value = '🔍 正在全盘查杀 XP Web OS……\n扫描结果：0 个木马，但发现了 100% 怀旧情怀！';
  openBubble();
  if (moodTimer) window.clearTimeout(moodTimer);
  moodTimer = window.setTimeout(() => {
    if (mood.value === 'scanning') mood.value = 'sleeping';
  }, 3800);
}

/** 趣味动作 2：喂它吃虫子（播放原版 Eatwm APNG） */
function feedBug(): void {
  menuVisible.value = false;
  recommendedPost.value = null;
  mood.value = 'eating';
  playBalloonPop();
  bubbleText.value = '😋 嘎嘣脆，鸡肉味！谢谢投喂，小狮子精力满满～';
  openBubble();
  if (moodTimer) window.clearTimeout(moodTimer);
  moodTimer = window.setTimeout(() => {
    if (mood.value === 'eating') mood.value = 'sleeping';
  }, 3600);
}

function onWindowResize(): void {
  const clamped = clampPosition(posX.value, posY.value);
  posX.value = clamped.x;
  posY.value = clamped.y;
}

onMounted(() => {
  loadInitialPosition();
  window.addEventListener('resize', onWindowResize);
  // 预加载全部原版 APNG，确保拖拽、杀毒、喂食与告别切换瞬间响应无闪烁
  for (const src of [
    sleepingLionImg,
    activeLionImg,
    draggingLionImg,
    scanningLionImg,
    eatLionImg,
    byeLionImg
  ]) {
    const pre = new Image();
    pre.src = src;
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', onWindowResize);
  clearTimers();
});
</script>

<template>
  <div
    class="rising-lion-root"
    :style="rootStyle"
    @contextmenu="onContextMenu"
    @mouseleave="menuVisible = false"
  >
    <!-- 对话气泡（靠近顶部自动向下展开，靠近左侧自动左对齐） -->
    <div
      v-if="showBubble"
      class="lion-bubble"
      :class="{ below: openBelow, 'align-left': alignLeft }"
    >
      <div class="lion-bubble-head">
        <strong>瑞星小狮子 · 卡卡</strong>
        <button type="button" class="lion-bubble-close" @click.stop="showBubble = false">×</button>
      </div>
      <p class="lion-bubble-msg">{{ bubbleText }}</p>
      <button
        v-if="recommendedPost"
        type="button"
        class="lion-bubble-link"
        @click.stop="openRecommendedPost"
      >
        📖 《{{ recommendedPost.title }}》
      </button>
    </div>

    <!-- 右键菜单 -->
    <div
      v-if="menuVisible"
      class="xp-context-menu lion-menu"
      :class="{ below: openBelow, 'align-left': alignLeft }"
    >
      <button type="button" class="xp-context-item" @click="triggerInteract">
        <span>唤醒并推荐文章</span>
      </button>
      <button type="button" class="xp-context-item" @click="startVirusScan">
        <span>🔍 全盘查杀博客</span>
      </button>
      <button type="button" class="xp-context-item" @click="feedBug">
        <span>🐛 喂它吃虫子</span>
      </button>
      <button type="button" class="xp-context-item" @click="resetToCorner">
        <span>回到右下角</span>
      </button>
      <div class="xp-context-sep" />
      <button type="button" class="xp-context-item" @click="sendToDen">
        <span>送它回窝 (隐藏)</span>
      </button>
    </div>

    <!-- 原版瑞星小狮子 APNG 透明动图（使用 div 彻底避免 xp.css 全局 button 边框/白底污染） -->
    <div
      role="button"
      tabindex="0"
      class="lion-btn"
      :class="{ dragging: isDragging }"
      title="拖我到任意位置，点我推荐文章（右键更多选项）"
      @pointerdown="onPointerDown"
      @click="triggerInteract"
      @keydown.enter.prevent="triggerInteract"
    >
      <img
        :src="currentSrc"
        alt="瑞星小狮子"
        draggable="false"
        class="lion-apng"
      />
    </div>
  </div>
</template>

<style scoped>
.rising-lion-root {
  position: fixed;
  width: 112px;
  height: 112px;
  z-index: 8600;
  pointer-events: auto;
  user-select: none;
}

.lion-btn {
  width: 112px;
  height: 112px;
  padding: 0;
  margin: 0;
  border: none;
  outline: none;
  background: transparent;
  box-shadow: none;
  cursor: grab;
  touch-action: none;
  line-height: 0;
  -webkit-tap-highlight-color: transparent;
}

.lion-btn:hover,
.lion-btn:active,
.lion-btn:focus,
.lion-btn:focus-visible {
  background: transparent;
  border: none;
  outline: none;
  box-shadow: none;
}

.lion-btn.dragging {
  cursor: grabbing;
}

.lion-btn:hover {
  filter: drop-shadow(0 0 4px rgba(255, 255, 255, 0.55));
}

.lion-apng {
  width: 112px;
  height: 112px;
  object-fit: contain;
  display: block;
  user-select: none;
  pointer-events: none;
}

.lion-menu {
  position: absolute;
  right: 8px;
  bottom: 108px;
  left: auto;
  top: auto;
  min-width: 148px;
  z-index: 4;
}

.lion-menu.below {
  bottom: auto;
  top: 108px;
}

.lion-menu.align-left {
  right: auto;
  left: 8px;
}

.lion-bubble {
  position: absolute;
  right: 10px;
  bottom: 100px;
  width: 242px;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid #444;
  background: #ffffe1;
  box-shadow: 2px 3px 10px rgba(0, 0, 0, 0.28);
  font-size: 12px;
  color: #222;
  z-index: 3;
}

.lion-bubble.below {
  bottom: auto;
  top: 108px;
}

.lion-bubble.align-left {
  right: auto;
  left: 10px;
}

.lion-bubble-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.lion-bubble-close {
  border: 1px solid #aca899;
  background: #f5f4ea;
  min-width: 0;
  width: 16px;
  height: 16px;
  padding: 0;
  line-height: 1;
  cursor: pointer;
}

.lion-bubble-msg {
  margin: 0 0 6px;
  line-height: 1.45;
}

.lion-bubble-link {
  width: 100%;
  padding: 5px 8px;
  text-align: left;
  border: 1px solid #91b5e6;
  border-radius: 4px;
  background: #eaf3ff;
  color: #0b4fa3;
  font-weight: 600;
  cursor: pointer;
}

.lion-bubble-link:hover {
  background: #d8ebff;
}
</style>
