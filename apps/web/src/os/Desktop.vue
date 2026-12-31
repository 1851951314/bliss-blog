<!--
  XP 桌面主容器（Desktop.vue）
  整合：
   - 本地自包含 Bliss 蓝天草地 SVG 壁纸
   - 桌面网格图标排版（桌面端双击打开，移动端单击打开）
   - 桌面空白处右键菜单（刷新、排序、管理员“新建文章”、切换瑞星小狮子）
   - 异步懒加载窗口层（XPWindow + 动态软件组件）
   - 桌面悬浮滚动歌词层（点击穿透）
   - 瑞星小狮子挂件
   - 底部任务栏与管理员登录弹窗
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import blissWallpaper from '@/assets/bliss.jpg';
import XpIcon from '@/components/XpIcon.vue';
import { useAuthStore } from '@/stores/authStore';
import { useMsnStore } from '@/stores/msnStore';
import { useThemeStore } from '@/stores/themeStore';
import DesktopLyrics from '@/software/TTPlayer/DesktopLyrics.vue';
import RisingLion from '@/widgets/RisingLion.vue';
import { appRegistry, appRegistryMap, type AppId } from './appRegistry';
import BootWelcome from './BootWelcome.vue';
import BsodOverlay from './BsodOverlay.vue';
import LoginDialog from './LoginDialog.vue';
import ScreensaverOverlay from './ScreensaverOverlay.vue';
import ShutdownModal from './ShutdownModal.vue';
import Taskbar from './Taskbar.vue';
import XPWindow from './XPWindow.vue';
import { useWindowStore } from './windowStore';

const windowStore = useWindowStore();
const authStore = useAuthStore();
const msnStore = useMsnStore();
const themeStore = useThemeStore();

const contextMenu = ref<{ x: number; y: number } | null>(null);
const refreshing = ref(false);

const desktopIcons = computed(() => {
  const list = appRegistry.filter((a) => a.showOnDesktop);
  if (windowStore.desktopSortMode === 'name') {
    return [...list].sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'));
  }
  return list;
});

function onIconClick(appId: AppId): void {
  windowStore.selectedIconId = appId;
  // 移动端单击直接打开软件，提升触屏体验
  if (windowStore.isMobile) {
    windowStore.openApp(appId);
  }
}

function onIconDblClick(appId: AppId): void {
  if (!windowStore.isMobile) {
    windowStore.openApp(appId);
  }
}

function onDesktopMouseDown(e: MouseEvent): void {
  if (!(e.target as HTMLElement).closest('.xp-desktop-icon')) {
    windowStore.selectedIconId = null;
  }
  if (!(e.target as HTMLElement).closest('.xp-context-menu')) {
    contextMenu.value = null;
  }
}

function onDesktopContextMenu(e: MouseEvent): void {
  const target = e.target as HTMLElement;
  if (target.closest('.xp-window-shell') || target.closest('.xp-taskbar') || target.closest('.rising-lion-root')) {
    return;
  }
  e.preventDefault();
  const menuW = 180;
  const menuH = 160;
  contextMenu.value = {
    x: Math.min(e.clientX, window.innerWidth - menuW),
    y: Math.min(e.clientY, window.innerHeight - menuH - 40)
  };
}

function doRefresh(): void {
  contextMenu.value = null;
  refreshing.value = true;
  windowStore.triggerDesktopRefresh();
  window.setTimeout(() => {
    refreshing.value = false;
  }, 160);
}

function toggleSort(mode: 'default' | 'name'): void {
  windowStore.desktopSortMode = mode;
  contextMenu.value = null;
}

function createNewPost(): void {
  contextMenu.value = null;
  windowStore.openApp('writer', {
    title: '写字板 - 新建文章',
    forceNew: true,
    props: { isNew: true, initialEdit: true }
  });
}

function toggleLion(): void {
  windowStore.showLion = !windowStore.showLion;
  contextMenu.value = null;
}

function openDisplayProps(): void {
  contextMenu.value = null;
  windowStore.openApp('display');
}

// === 空闲自动启动屏保计时器 ===
let idleTimer: number | null = null;
function resetIdleTimer(): void {
  if (idleTimer) {
    window.clearTimeout(idleTimer);
    idleTimer = null;
  }
  if (themeStore.idleMinutes > 0 && !themeStore.screensaverActive && !themeStore.powerOffScreen && !themeStore.booting) {
    idleTimer = window.setTimeout(() => {
      themeStore.startScreensaver();
    }, themeStore.idleMinutes * 60 * 1000);
  }
}

function onResize(): void {
  windowStore.updateViewport();
}

onMounted(() => {
  windowStore.updateViewport();
  window.addEventListener('resize', onResize);
  window.addEventListener('mousemove', resetIdleTimer, { passive: true });
  window.addEventListener('keydown', resetIdleTimer, { passive: true });
  window.addEventListener('mousedown', resetIdleTimer, { passive: true });
  resetIdleTimer();
  // 向 MSN Store 注册焦点检测函数，避免窗口聚焦时重复弹气泡
  msnStore.registerFocusChecker(() => windowStore.isAppFocused('msn'));
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize);
  window.removeEventListener('mousemove', resetIdleTimer);
  window.removeEventListener('keydown', resetIdleTimer);
  window.removeEventListener('mousedown', resetIdleTimer);
  if (idleTimer) window.clearTimeout(idleTimer);
});
</script>

<template>
  <main
    class="xp-desktop"
    :class="{ 'shutting-down': themeStore.shutdownOpen }"
    :style="{ backgroundImage: `url(${blissWallpaper})` }"
    @mousedown="onDesktopMouseDown"
    @contextmenu="onDesktopContextMenu"
  >
    <!-- 桌面图标网格 -->
    <div class="xp-desktop-icons" :class="{ refreshing }">
      <button
        v-for="item in desktopIcons"
        :key="item.appId"
        type="button"
        class="xp-desktop-icon"
        :class="{ selected: windowStore.selectedIconId === item.appId }"
        @click="onIconClick(item.appId)"
        @dblclick="onIconDblClick(item.appId)"
      >
        <XpIcon :name="item.icon" :size="36" />
        <span class="xp-desktop-icon-label">{{ item.title }}</span>
      </button>
    </div>

    <!-- 窗口进程渲染层（所有业务软件通过 defineAsyncComponent 懒加载） -->
    <XPWindow
      v-for="win in windowStore.windows"
      :key="win.instanceId"
      :win="win"
      :is-active="windowStore.activeWindow?.instanceId === win.instanceId"
    >
      <component
        :is="appRegistryMap[win.appId].component"
        :window-id="win.instanceId"
        v-bind="win.props"
      />
    </XPWindow>

    <!-- 桌面悬浮滚动歌词条（点击穿透） -->
    <DesktopLyrics />

    <!-- 瑞星小狮子桌面挂件 -->
    <RisingLion v-if="windowStore.showLion && !windowStore.isMobile" />

    <!-- 桌面右键菜单 -->
    <div
      v-if="contextMenu"
      class="xp-context-menu"
      :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }"
    >
      <button type="button" class="xp-context-item" @click="doRefresh">
        <span>刷新桌面(E)</span>
      </button>
      <div class="xp-context-sep" />
      <button type="button" class="xp-context-item" @click="toggleSort('default')">
        <span>按默认顺序排列</span>
        <span v-if="windowStore.desktopSortMode === 'default'">●</span>
      </button>
      <button type="button" class="xp-context-item" @click="toggleSort('name')">
        <span>按名称排列图标</span>
        <span v-if="windowStore.desktopSortMode === 'name'">●</span>
      </button>
      <div class="xp-context-sep" />
      <button v-if="authStore.authenticated" type="button" class="xp-context-item" @click="createNewPost">
        <span><strong>新建文章...</strong></span>
      </button>
      <button v-else type="button" class="xp-context-item" @click="contextMenu = null; authStore.openLoginDialog()">
        <span>站长登录...</span>
      </button>
      <button type="button" class="xp-context-item" @click="toggleLion">
        <span>{{ windowStore.showLion ? '送小狮子回窝(隐藏)' : '召回瑞星小狮子' }}</span>
      </button>
      <div class="xp-context-sep" />
      <button type="button" class="xp-context-item" @click="openDisplayProps">
        <span>属性(R)...</span>
      </button>
    </div>

    <!-- 任务栏 -->
    <Taskbar />

    <!-- 管理员登录弹窗 -->
    <LoginDialog />
  </main>

  <!-- 以下系统覆盖层置于 .xp-desktop 之外，确保关机桌面变灰度时弹窗保持鲜艳彩色 -->
  <ShutdownModal />
  <ScreensaverOverlay v-if="themeStore.screensaverActive" />
  <BootWelcome v-if="themeStore.booting" />
  <BsodOverlay v-if="themeStore.bsodActive" />
</template>

<style scoped>
.xp-desktop-icons.refreshing {
  opacity: 0.25;
  transition: opacity 0.12s ease;
}
</style>
