<!--
  XP 通用窗口外壳组件（XPWindow.vue）
  特性：
   - 还原 XP Luna 蓝渐变标题栏、立体边框、最小化/最大化(还原)/关闭按钮
   - 桌面端支持标题栏拖拽与边缘缩放（严格限制不拖出可视区域）
   - 移动端（< 768px）自动禁用拖拽和自由缩放，激活窗口强制全屏铺满
-->
<script setup lang="ts">
import { computed, onBeforeUnmount } from 'vue';
import XpIcon from '@/components/XpIcon.vue';
import { useWindowStore, type WindowInstance } from './windowStore';

const props = defineProps<{
  win: WindowInstance;
  isActive: boolean;
}>();

const windowStore = useWindowStore();

const TASKBAR_HEIGHT = 34;
const MIN_W = 280;
const MIN_H = 220;

const windowStyle = computed(() => {
  if (windowStore.isMobile || props.win.maximized) {
    return {
      left: '0px',
      top: '0px',
      width: '100vw',
      height: `calc(100dvh - ${TASKBAR_HEIGHT}px)`,
      zIndex: props.win.zIndex
    };
  }
  return {
    left: `${props.win.x}px`,
    top: `${props.win.y}px`,
    width: `${props.win.width}px`,
    height: `${props.win.height}px`,
    zIndex: props.win.zIndex
  };
});

let dragCleanup: (() => void) | null = null;

function stopInteraction(): void {
  if (dragCleanup) {
    dragCleanup();
    dragCleanup = null;
  }
}

/** 标题栏拖拽移动窗口 */
function onTitleMouseDown(e: MouseEvent): void {
  if (windowStore.isMobile || props.win.maximized) return;
  if ((e.target as HTMLElement).closest('.xp-titlebar-controls')) return;
  if (e.button !== 0) return;

  e.preventDefault();
  windowStore.focusWindow(props.win.instanceId);

  const startX = e.clientX;
  const startY = e.clientY;
  const origX = props.win.x;
  const origY = props.win.y;

  const onMove = (ev: MouseEvent) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const maxY = vh - TASKBAR_HEIGHT - 32;
    const nextX = Math.max(-props.win.width + 100, Math.min(origX + (ev.clientX - startX), vw - 100));
    const nextY = Math.max(0, Math.min(origY + (ev.clientY - startY), maxY));
    windowStore.updateWindowBounds(props.win.instanceId, { x: nextX, y: nextY });
  };

  const onUp = () => stopInteraction();

  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  dragCleanup = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
  };
}

/** 边缘与角落自由缩放 */
function onResizeStart(dir: 'e' | 'w' | 's' | 'se' | 'sw', e: MouseEvent): void {
  if (windowStore.isMobile || props.win.maximized || e.button !== 0) return;
  e.preventDefault();
  e.stopPropagation();
  windowStore.focusWindow(props.win.instanceId);

  const startX = e.clientX;
  const startY = e.clientY;
  const origX = props.win.x;
  const origY = props.win.y;
  const origW = props.win.width;
  const origH = props.win.height;

  const onMove = (ev: MouseEvent) => {
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    const maxH = window.innerHeight - TASKBAR_HEIGHT - origY;

    let nextX = origX;
    let nextW = origW;
    let nextH = origH;

    if (dir.includes('e')) {
      nextW = Math.max(MIN_W, Math.min(origW + dx, window.innerWidth - origX));
    }
    if (dir.includes('w')) {
      const clampedW = Math.max(MIN_W, origW - dx);
      nextX = origX + (origW - clampedW);
      if (nextX < 0) {
        nextX = 0;
        nextW = origX + origW;
      } else {
        nextW = clampedW;
      }
    }
    if (dir.includes('s')) {
      nextH = Math.max(MIN_H, Math.min(origH + dy, maxH));
    }

    windowStore.updateWindowBounds(props.win.instanceId, {
      x: nextX,
      y: origY,
      width: nextW,
      height: nextH
    });
  };

  const onUp = () => stopInteraction();

  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  dragCleanup = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
  };
}

function onTitleDblClick(e: MouseEvent): void {
  if (windowStore.isMobile) return;
  if ((e.target as HTMLElement).closest('.xp-titlebar-controls')) return;
  windowStore.toggleMaximize(props.win.instanceId);
}

onBeforeUnmount(stopInteraction);
</script>

<template>
  <section
    v-show="!win.minimized"
    class="xp-window-shell"
    :class="{
      inactive: !isActive,
      maximized: win.maximized || windowStore.isMobile
    }"
    :style="windowStyle"
    @mousedown="windowStore.focusWindow(win.instanceId)"
  >
    <!-- XP Luna 蓝色标题栏 -->
    <header
      class="xp-titlebar"
      @mousedown="onTitleMouseDown"
      @dblclick="onTitleDblClick"
    >
      <div class="xp-titlebar-left">
        <XpIcon :name="win.icon" :size="16" />
        <span class="xp-titlebar-text">{{ win.title }}</span>
      </div>
      <div class="xp-titlebar-controls">
        <button
          type="button"
          class="xp-ctrl-btn"
          title="最小化"
          aria-label="最小化"
          @click.stop="windowStore.minimizeWindow(win.instanceId)"
        >
          _
        </button>
        <button
          v-if="!windowStore.isMobile"
          type="button"
          class="xp-ctrl-btn"
          :title="win.maximized ? '还原' : '最大化'"
          :aria-label="win.maximized ? '还原' : '最大化'"
          @click.stop="windowStore.toggleMaximize(win.instanceId)"
        >
          {{ win.maximized ? '❐' : '□' }}
        </button>
        <button
          type="button"
          class="xp-ctrl-btn close"
          title="关闭"
          aria-label="关闭"
          @click.stop="windowStore.closeWindow(win.instanceId)"
        >
          ×
        </button>
      </div>
    </header>

    <!-- 业务软件内容区 -->
    <div class="xp-window-body">
      <slot />
    </div>

    <!-- 桌面端缩放热区 -->
    <template v-if="!windowStore.isMobile && !win.maximized">
      <div class="xp-resize-handle xp-resize-e" @mousedown="onResizeStart('e', $event)" />
      <div class="xp-resize-handle xp-resize-w" @mousedown="onResizeStart('w', $event)" />
      <div class="xp-resize-handle xp-resize-s" @mousedown="onResizeStart('s', $event)" />
      <div class="xp-resize-handle xp-resize-se" @mousedown="onResizeStart('se', $event)" />
      <div class="xp-resize-handle xp-resize-sw" @mousedown="onResizeStart('sw', $event)" />
    </template>
  </section>
</template>
