/**
 * XP Web OS 外观主题、屏保、开机欢迎屏、关机弹窗与蓝屏彩蛋状态 Store
 * 纯前端状态（持久化至 localStorage），零服务器性能开销。
 */
import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { playXpShutdown, playXpStartup } from '@/utils/sound';

export type XpTheme = 'luna-blue' | 'luna-olive' | 'luna-silver';
export type ScreensaverType = 'starfield' | 'mystify' | 'logo';

const THEME_KEY = 'xp-blog-theme';
const SAVER_KEY = 'xp-blog-screensaver';
const IDLE_KEY = 'xp-blog-idle-min';
const BOOT_SESSION_KEY = 'xp-blog-boot-seen';

export const useThemeStore = defineStore('theme', () => {
  const savedTheme = (typeof window !== 'undefined' ? localStorage.getItem(THEME_KEY) : null) as XpTheme | null;
  const theme = ref<XpTheme>(
    savedTheme === 'luna-olive' || savedTheme === 'luna-silver' ? savedTheme : 'luna-blue'
  );

  const savedSaver = (typeof window !== 'undefined' ? localStorage.getItem(SAVER_KEY) : null) as ScreensaverType | null;
  const screensaver = ref<ScreensaverType>(
    savedSaver === 'mystify' || savedSaver === 'logo' ? savedSaver : 'starfield'
  );

  const savedIdle = Number(typeof window !== 'undefined' ? localStorage.getItem(IDLE_KEY) || '0' : '0');
  const idleMinutes = ref<0 | 1 | 3 | 5>(
    savedIdle === 1 || savedIdle === 3 || savedIdle === 5 ? savedIdle : 0
  );

  const screensaverActive = ref(false);
  const shutdownOpen = ref(false);
  const powerOffScreen = ref(false);
  const booting = ref(false);
  const bsodActive = ref(false);

  /** 将当前主题同步到根元素 data-xp-theme 属性 */
  function applyThemeToDom(t: XpTheme): void {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.xpTheme = t;
    }
  }

  function setTheme(next: XpTheme): void {
    theme.value = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // 忽略隐私模式限制
    }
    applyThemeToDom(next);
  }

  function setScreensaver(next: ScreensaverType): void {
    screensaver.value = next;
    try {
      localStorage.setItem(SAVER_KEY, next);
    } catch {
      // 忽略隐私模式限制
    }
  }

  function setIdleMinutes(mins: 0 | 1 | 3 | 5): void {
    idleMinutes.value = mins;
    try {
      localStorage.setItem(IDLE_KEY, String(mins));
    } catch {
      // 忽略隐私模式限制
    }
  }

  function startScreensaver(): void {
    if (powerOffScreen.value || bsodActive.value) return;
    shutdownOpen.value = false;
    screensaverActive.value = true;
  }

  function stopScreensaver(): void {
    screensaverActive.value = false;
  }

  /** 首次进入 `/` 桌面时播放一次开机 Welcome 画面 */
  function maybeBootOnVisit(): void {
    if (typeof window === 'undefined') return;
    if (sessionStorage.getItem(BOOT_SESSION_KEY) === '1') return;
    sessionStorage.setItem(BOOT_SESSION_KEY, '1');
    booting.value = true;
  }

  function finishBoot(playSound = false): void {
    booting.value = false;
    if (playSound) playXpStartup();
  }

  function openShutdown(): void {
    screensaverActive.value = false;
    shutdownOpen.value = true;
  }

  function cancelShutdown(): void {
    shutdownOpen.value = false;
  }

  function confirmPowerOff(): void {
    shutdownOpen.value = false;
    playXpShutdown();
    powerOffScreen.value = true;
  }

  function triggerReboot(): void {
    shutdownOpen.value = false;
    powerOffScreen.value = false;
    bsodActive.value = false;
    booting.value = true;
  }

  function triggerBsod(): void {
    shutdownOpen.value = false;
    screensaverActive.value = false;
    bsodActive.value = true;
  }

  function dismissBsod(): void {
    bsodActive.value = false;
  }

  watch(theme, applyThemeToDom, { immediate: true });

  return {
    theme,
    screensaver,
    idleMinutes,
    screensaverActive,
    shutdownOpen,
    powerOffScreen,
    booting,
    bsodActive,
    setTheme,
    setScreensaver,
    setIdleMinutes,
    startScreensaver,
    stopScreensaver,
    maybeBootOnVisit,
    finishBoot,
    openShutdown,
    cancelShutdown,
    confirmPowerOff,
    triggerReboot,
    triggerBsod,
    dismissBsod
  };
});
