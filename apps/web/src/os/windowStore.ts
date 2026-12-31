/**
 * Pinia 窗口管理器（XP Web OS 核心进程表）
 * 职责：
 *  - 统一维护打开窗口实例：{ instanceId, appId, title, icon, x, y, width, height, zIndex, minimized, maximized, props }
 *  - 单例应用（千千静听、扫雷、MSN、画图、我的电脑、回收站、IE6、我的文档）重复打开时直接唤醒并置顶
 *  - 多例应用（写字板）支持同时打开多篇不同文章，按 +24px 错位排列；同一 slug 重复打开直接置顶
 *  - 监听视口宽度变化，低于 768px 自动进入移动端全屏降级模式
 */
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { appRegistryMap, type AppId } from './appRegistry';

export interface WindowInstance {
  instanceId: string;
  appId: AppId;
  title: string;
  icon: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
  props: Record<string, unknown>;
}

export interface OpenAppOptions {
  title?: string;
  props?: Record<string, unknown>;
  /** 仅针对多例应用生效：强制新开窗口不去重 */
  forceNew?: boolean;
}

const TASKBAR_HEIGHT = 34;
const MOBILE_BREAKPOINT = 768;

export const useWindowStore = defineStore('window', () => {
  const windows = ref<WindowInstance[]>([]);
  const activeInstanceId = ref<string | null>(null);
  const selectedIconId = ref<string | null>(null);
  const isMobile = ref(typeof window !== 'undefined' ? window.innerWidth < MOBILE_BREAKPOINT : false);
  const showLion = ref(true);
  const desktopSortMode = ref<'default' | 'name'>('default');
  /** 桌面刷新闪烁动画触发器 */
  const desktopRefreshTick = ref(0);

  let zCounter = 100;
  let idCounter = 0;

  /** 当前处于最顶层且未最小化的焦点窗口 */
  const activeWindow = computed<WindowInstance | null>(() => {
    const visible = windows.value.filter((w) => !w.minimized);
    if (visible.length === 0) return null;
    if (activeInstanceId.value) {
      const matched = visible.find((w) => w.instanceId === activeInstanceId.value);
      if (matched) return matched;
    }
    return visible.reduce((top, cur) => (cur.zIndex > top.zIndex ? cur : top), visible[0]);
  });

  function updateViewport(): void {
    if (typeof window !== 'undefined') {
      isMobile.value = window.innerWidth < MOBILE_BREAKPOINT;
    }
  }

  /** 将指定窗口置于最顶层并取消最小化 */
  function focusWindow(instanceId: string): void {
    const win = windows.value.find((w) => w.instanceId === instanceId);
    if (!win) return;
    win.minimized = false;
    zCounter += 1;
    win.zIndex = zCounter;
    activeInstanceId.value = win.instanceId;
  }

  /** 限制坐标不超出可视桌面范围 */
  function clampBounds(x: number, y: number, width: number, height: number) {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const maxH = Math.max(240, vh - TASKBAR_HEIGHT);
    const safeW = Math.min(width, Math.max(320, vw - 16));
    const safeH = Math.min(height, Math.max(220, maxH - 16));
    const safeX = Math.max(0, Math.min(x, vw - Math.min(safeW, 120)));
    const safeY = Math.max(0, Math.min(y, maxH - 40));
    return { x: safeX, y: safeY, width: safeW, height: safeH };
  }

  /**
   * 打开应用窗口
   * - 单例：已存在直接唤醒置顶
   * - 多例（写字板）：相同 slug 直接唤醒，否则按 +24px 错位排列
   */
  function openApp(appId: AppId, options: OpenAppOptions = {}): WindowInstance {
    const meta = appRegistryMap[appId];
    if (!meta) {
      throw new Error(`未注册的应用: ${appId}`);
    }

    const props = options.props || {};

    // 单例应用直接唤醒并置顶
    if (meta.singleton) {
      const existing = windows.value.find((w) => w.appId === appId);
      if (existing) {
        if (options.title) existing.title = options.title;
        if (Object.keys(props).length > 0) {
          existing.props = { ...existing.props, ...props };
        }
        focusWindow(existing.instanceId);
        return existing;
      }
    } else if (!options.forceNew && props.slug) {
      // 写字板多例去重：同一篇文章仅保留一个阅读窗口
      const existingBySlug = windows.value.find(
        (w) => w.appId === appId && w.props.slug === props.slug
      );
      if (existingBySlug) {
        if (options.title) existingBySlug.title = options.title;
        focusWindow(existingBySlug.instanceId);
        return existingBySlug;
      }
    }

    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const sameAppCount = windows.value.filter((w) => w.appId === appId).length;
    const totalCount = windows.value.length;

    // 多例应用按 +24px 错位；常规应用带轻微居中偏移避免完全重叠
    let rawX: number;
    let rawY: number;
    if (!meta.singleton && sameAppCount > 0) {
      const last = [...windows.value].reverse().find((w) => w.appId === appId)!;
      rawX = last.x + 24;
      rawY = last.y + 24;
      // 如果错位超出屏幕右下角则回绕到左上安全区
      if (rawX > vw - 220 || rawY > vh - TASKBAR_HEIGHT - 160) {
        rawX = 96;
        rawY = 36;
      }
    } else {
      const offset = (totalCount % 6) * 24;
      rawX = Math.max(24, Math.round((vw - meta.defaultWidth) / 2) + offset - 36);
      rawY = Math.max(20, Math.round((vh - TASKBAR_HEIGHT - meta.defaultHeight) / 2) + offset - 20);
    }

    const bounds = clampBounds(rawX, rawY, meta.defaultWidth, meta.defaultHeight);
    idCounter += 1;
    zCounter += 1;

    const win: WindowInstance = {
      instanceId: `${appId}-${idCounter}-${Date.now().toString(36)}`,
      appId,
      title: options.title || meta.title,
      icon: meta.icon,
      ...bounds,
      zIndex: zCounter,
      minimized: false,
      maximized: false,
      props
    };

    windows.value.push(win);
    activeInstanceId.value = win.instanceId;
    return win;
  }

  /** 最小化窗口 */
  function minimizeWindow(instanceId: string): void {
    const win = windows.value.find((w) => w.instanceId === instanceId);
    if (!win) return;
    win.minimized = true;
    if (activeInstanceId.value === instanceId) {
      const next = activeWindow.value;
      activeInstanceId.value = next ? next.instanceId : null;
    }
  }

  /** 任务栏点击切换逻辑：已激活则最小化，否则还原并置顶 */
  function toggleTaskbarWindow(instanceId: string): void {
    const win = windows.value.find((w) => w.instanceId === instanceId);
    if (!win) return;
    if (!win.minimized && activeInstanceId.value === instanceId) {
      minimizeWindow(instanceId);
    } else {
      focusWindow(instanceId);
    }
  }

  /** 切换最大化 / 还原 */
  function toggleMaximize(instanceId: string): void {
    const win = windows.value.find((w) => w.instanceId === instanceId);
    if (!win) return;
    focusWindow(instanceId);
    win.maximized = !win.maximized;
  }

  /** 关闭窗口 */
  function closeWindow(instanceId: string): void {
    const idx = windows.value.findIndex((w) => w.instanceId === instanceId);
    if (idx === -1) return;
    windows.value.splice(idx, 1);
    if (activeInstanceId.value === instanceId) {
      const next = activeWindow.value;
      activeInstanceId.value = next ? next.instanceId : null;
    }
  }

  /** 更新窗口坐标与尺寸 */
  function updateWindowBounds(
    instanceId: string,
    bounds: Partial<Pick<WindowInstance, 'x' | 'y' | 'width' | 'height'>>
  ): void {
    const win = windows.value.find((w) => w.instanceId === instanceId);
    if (!win) return;
    if (bounds.x !== undefined) win.x = bounds.x;
    if (bounds.y !== undefined) win.y = bounds.y;
    if (bounds.width !== undefined) win.width = bounds.width;
    if (bounds.height !== undefined) win.height = bounds.height;
  }

  /** 动态更新窗口标题（例如写字板加载完成文章标题后） */
  function updateWindowTitle(instanceId: string, title: string): void {
    const win = windows.value.find((w) => w.instanceId === instanceId);
    if (win) win.title = title;
  }

  /** 动态合并更新窗口 props（例如新建文章保存后回填 slug） */
  function updateWindowProps(instanceId: string, patch: Record<string, unknown>): void {
    const win = windows.value.find((w) => w.instanceId === instanceId);
    if (win) win.props = { ...win.props, ...patch };
  }

  /** 判断某应用当前是否处于打开且聚焦（未最小化）状态 */
  function isAppFocused(appId: AppId): boolean {
    const top = activeWindow.value;
    return Boolean(top && top.appId === appId && !top.minimized);
  }

  function triggerDesktopRefresh(): void {
    desktopRefreshTick.value += 1;
  }

  return {
    windows,
    activeInstanceId,
    activeWindow,
    selectedIconId,
    isMobile,
    showLion,
    desktopSortMode,
    desktopRefreshTick,
    updateViewport,
    openApp,
    focusWindow,
    minimizeWindow,
    toggleTaskbarWindow,
    toggleMaximize,
    closeWindow,
    updateWindowBounds,
    updateWindowTitle,
    updateWindowProps,
    isAppFocused,
    triggerDesktopRefresh
  };
});
